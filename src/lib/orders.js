import crypto from 'node:crypto';
import * as store from './store.js';
import { STATUS } from './commerce.js';
import { sendMail, orderEmail } from './mail.js';

const PUBLIC = () => (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3560}`).replace(/\/$/, '');
export const orderUrl = (o) => `${PUBLIC()}/pedido/${o.code}?t=${o.token}`;

export const findOrder = (code) => store.get().orders.find((o) => o.code === code);
export function checkToken(o, t) {
  if (!o || typeof t !== 'string' || t.length !== o.token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(t), Buffer.from(o.token));
}

export function addEvent(o, status, note = '') {
  o.status = status;
  o.events.push({ at: new Date().toISOString(), status, note });
}

function restock(d, o) {
  for (const it of o.items.filter((x) => !x.custom)) {
    const p = d.products.find((x) => x.id === it.id);
    if (p) p.stock += it.qty;
  }
}

/** Marca un pedido como pagado tras verificar con la pasarela (idempotente). */
export function markPaid(code, { ref, amount, method }) {
  let changed = null;
  store.mutate((d) => {
    const o = d.orders.find((x) => x.code === code);
    if (!o || o.payment.status === 'aprobado') return;
    if (amount != null && amount !== o.total) {
      o.payment.status = 'revisar';
      o.events.push({ at: new Date().toISOString(), status: o.status, note: `Monto pagado (${amount}) no coincide con el total. Revisar.` });
      return;
    }
    if (o.status === 'cancelado') {
      // Pago llegó después de cancelar: se vuelve a reservar stock si existe.
      for (const it of o.items.filter((x) => !x.custom)) { const p = d.products.find((x) => x.id === it.id); if (p) p.stock = Math.max(0, p.stock - it.qty); }
    }
    o.payment.status = 'aprobado';
    o.payment.ref = ref || o.payment.ref;
    o.payment.paidAt = new Date().toISOString();
    addEvent(o, 'pagado', `Pago aprobado (${method || o.payment.method})`);
    changed = o;
  });
  if (changed) {
    sendMail({ to: changed.customer.email, subject: `Confirmamos tu pedido ${changed.code} · Moon Safari`, html: orderEmail(changed, orderUrl(changed), `Hola ${changed.customer.name.split(' ')[0]}, recibimos tu pago. Ya estamos preparando tu pedido.`) });
    sendMail({ to: process.env.MAIL_ADMIN, subject: `Nuevo pedido pagado ${changed.code}`, html: orderEmail(changed, `${PUBLIC()}/admin`, `Pedido pagado por ${changed.customer.name}.`) });
  }
  return changed;
}

export function markFailed(code, detail) {
  store.mutate((d) => {
    const o = d.orders.find((x) => x.code === code);
    if (!o || o.payment.status === 'aprobado') return;
    o.payment.status = 'rechazado';
    o.events.push({ at: new Date().toISOString(), status: o.status, note: `Pago no completado (${detail || 'rechazado'})` });
  });
}

export function changeStatus(code, status, { carrier, tracking, note } = {}, actor = 'admin') {
  let order = null;
  store.mutate((d) => {
    const o = d.orders.find((x) => x.code === code);
    if (!o) return;
    if (status === 'cancelado' && o.status !== 'cancelado') restock(d, o);
    if (o.status === 'cancelado' && status !== 'cancelado') {
      for (const it of o.items.filter((x) => !x.custom)) { const p = d.products.find((x) => x.id === it.id); if (p) p.stock = Math.max(0, p.stock - it.qty); }
    }
    if (carrier !== undefined) o.shipping.carrier = carrier;
    if (tracking !== undefined) o.shipping.tracking = tracking;
    if (status === 'pagado' && o.payment.status !== 'aprobado') { o.payment.status = 'aprobado'; o.payment.paidAt = new Date().toISOString(); o.payment.ref = o.payment.ref || 'Confirmado manualmente'; }
    addEvent(o, status, note || '');
    order = o;
  });
  if (order) {
    store.audit(actor, 'pedido.estado', `${code} → ${status}`);
    const msgs = {
      pagado: 'Confirmamos tu pago. Ya estamos preparando tu pedido.',
      preparando: 'Tu pedido está en preparación.',
      despachado: `Tu pedido va en camino${order.shipping.carrier ? ` con ${order.shipping.carrier}` : ''}.`,
      listo_retiro: 'Tu pedido está listo para retiro.',
      entregado: '¡Tu pedido fue entregado! Gracias por ser parte de Moon Safari.',
      cancelado: 'Tu pedido fue cancelado. Si tienes dudas, responde este correo.',
    };
    if (msgs[status]) sendMail({ to: order.customer.email, subject: `${STATUS[status]} · Pedido ${order.code}`, html: orderEmail(order, orderUrl(order), msgs[status]) });
  }
  return order;
}

/** Cancela pedidos impagos (libera stock) y anonimiza los antiguos (minimización de datos). */
export function housekeeping() {
  const now = Date.now();
  const PENDING_MS = 48 * 3600e3, ANON_MS = 30 * 24 * 3600e3;
  let n = 0;
  store.mutate((d) => {
    for (const o of d.orders) {
      const age = now - new Date(o.createdAt).getTime();
      if (o.status === 'pendiente_pago' && o.payment.status !== 'aprobado' && age > PENDING_MS) {
        restock(d, o); addEvent(o, 'cancelado', 'Cancelado automáticamente: pago no recibido en 48 h'); n++;
      }
      if (o.status === 'cancelado' && o.payment.status !== 'aprobado' && age > ANON_MS && !o.anonymized) {
        o.customer = { name: 'Anonimizado', email: '', phone: '', rut: '' };
        o.shipping.address = ''; o.shipping.notes = ''; o.anonymized = true;
      }
    }
  });
  if (n) console.log(`[mantención] ${n} pedidos impagos cancelados`);
}
