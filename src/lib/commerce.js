// Cálculo autoritativo de precios, descuentos y despacho (el servidor nunca confía en precios del cliente).
import { RM } from './chile.js';
import { designKey, designLabel } from './custom.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function priceCart(db, items) {
  const merged = new Map();
  const customs = new Map();
  for (const it of items) {
    if (it.custom) { const k = designKey(it.custom); const c = customs.get(k); customs.set(k, { design: it.custom, qty: (c?.qty || 0) + it.qty }); }
    else merged.set(it.id, (merged.get(it.id) || 0) + it.qty);
  }
  const lines = [];
  const cs = db.settings.custom;
  for (const [k, c] of customs) {
    if (!cs?.enabled) throw new HttpError(400, 'Los jockeys personalizados no están disponibles por ahora.');
    lines.push({ id: k, slug: null, name: cs.label || 'Jockey personalizado', color: designLabel(c.design), image: null, custom: c.design, price: cs.price, qty: c.qty, total: cs.price * c.qty, leadTime: cs.leadTime });
  }
  for (const [id, qty] of merged) {
    const p = db.products.find((x) => x.id === id && x.active);
    if (!p) throw new HttpError(400, 'Uno de los productos ya no está disponible.');
    if (qty > p.stock) throw new HttpError(409, `Solo quedan ${p.stock} unidades de ${p.name}.`);
    lines.push({ id: p.id, slug: p.slug, name: p.name, color: p.color, image: p.images[0], price: p.price, qty, total: p.price * qty });
  }
  if (!lines.length) throw new HttpError(400, 'Tu bolsa está vacía.');
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const units = lines.reduce((s, l) => s + l.qty, 0);
  const promo = db.settings.promo;
  const discount = promo?.enabled && units >= promo.minQty ? Math.round((subtotal * promo.percent) / 100) : 0;
  return { lines, subtotal, units, discount, merchandise: subtotal - discount };
}

export function shippingOptions(db, { region, comuna }, merchandise) {
  const s = db.settings.shipping;
  const free = s.freeThreshold > 0 && merchandise >= s.freeThreshold;
  const opts = [];
  if (region === RM && s.rm.enabled && comuna && s.rm.comunas[comuna] != null) {
    opts.push({ id: 'rm', label: s.rm.label, eta: s.rm.eta, cost: free ? 0 : s.rm.comunas[comuna] });
  }
  if (s.courier.enabled && region && s.courier.regions[region] != null) {
    opts.push({ id: 'courier', label: s.courier.label, eta: s.courier.eta, cost: free ? 0 : s.courier.regions[region], carriers: s.courier.carriers });
  }
  if (s.pickup.enabled) {
    opts.push({ id: 'pickup', label: s.pickup.label, eta: s.pickup.hours, cost: 0, address: s.pickup.address });
  }
  return { options: opts, free, freeThreshold: s.freeThreshold, missingForFree: Math.max(0, s.freeThreshold - merchandise) };
}

export const STATUS = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pago confirmado',
  preparando: 'En preparación',
  despachado: 'Despachado',
  listo_retiro: 'Listo para retiro',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export function publicOrder(o) {
  return {
    code: o.code, createdAt: o.createdAt, status: o.status, statusLabel: STATUS[o.status],
    items: o.items, subtotal: o.subtotal, discount: o.discount, shippingCost: o.shipping.cost, total: o.total,
    shipping: { method: o.shipping.method, label: o.shipping.label, region: o.shipping.region, comuna: o.shipping.comuna, address: o.shipping.address, carrier: o.shipping.carrier || null, tracking: o.shipping.tracking || null, eta: o.shipping.eta },
    payment: { method: o.payment.method, status: o.payment.status },
    customer: { name: o.customer.name, email: o.customer.email },
    events: o.events.map((e) => ({ at: e.at, status: e.status, label: STATUS[e.status], note: e.note || '' })),
  };
}
