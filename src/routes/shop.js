import { Router } from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import * as store from '../lib/store.js';
import { validate, orderSchema, quoteSchema } from '../lib/validate.js';
import { priceCart, shippingOptions, publicOrder, HttpError, STATUS } from '../lib/commerce.js';
import { REGIONES, RM } from '../lib/chile.js';
import { findOrder, checkToken, orderUrl } from '../lib/orders.js';
import { startPayment, gatewayStatus } from '../payments/index.js';
import { hashIp } from '../lib/auth.js';
import { sendMail, orderEmail } from '../lib/mail.js';

const r = Router();
const orderLimit = rateLimit({ windowMs: 15 * 60e3, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiados intentos. Espera unos minutos.' } });

const publicProduct = (p, low) => ({
  id: p.id, slug: p.slug, name: p.name, tagline: p.tagline, color: p.color, colorHex: p.colorHex,
  price: p.price, compareAt: p.compareAt, images: p.images, story: p.story, details: p.details, featured: p.featured,
  cutout: p.cutout || null, spin: p.spin || [], macro: p.macro || null, macroHd: p.macroHd || null, hd: p.hd || [], focus: p.focus || null, macroFocus: p.macroFocus || null, lens: p.lens || null,
  variantOf: p.variantOf || null, ...(p.model3d !== undefined ? { model3d: p.model3d } : {}),
  soldOut: p.stock <= 0, lowStock: p.stock > 0 && p.stock <= low ? p.stock : null,
});

r.get('/config', (req, res) => {
  const s = store.get().settings;
  const gw = gatewayStatus();
  const payments = ['webpay', 'mercadopago', 'flow', 'transfer']
    .filter((k) => s.payments[k].enabled && (k === 'transfer' || gw[k].configured || gw.demo))
    .map((k) => ({ id: k, demo: k !== 'transfer' && !gw[k].configured }));
  res.json({
    store: s.store, announcement: s.announcement, promo: s.promo, looks: s.looks || [], custom: s.custom?.enabled ? s.custom : null,
    shipping: {
      freeThreshold: s.shipping.freeThreshold, regions: REGIONES, rm: RM,
      comunasRM: s.shipping.rm.enabled ? Object.keys(s.shipping.rm.comunas) : [],
      pickup: s.shipping.pickup.enabled ? { address: s.shipping.pickup.address, hours: s.shipping.pickup.hours } : null,
      carriers: s.shipping.courier.carriers,
    },
    payments,
  });
});

r.get('/products', (req, res) => {
  const d = store.get();
  res.json(d.products.filter((p) => p.active).map((p) => publicProduct(p, d.settings.lowStockAt)));
});

r.get('/products/:slug', (req, res) => {
  const d = store.get();
  const p = d.products.find((x) => x.slug === req.params.slug && x.active);
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json(publicProduct(p, d.settings.lowStockAt));
});

r.post('/quote', validate(quoteSchema), (req, res) => {
  const d = store.get();
  const cart = priceCart(d, req.valid.items);
  const ship = shippingOptions(d, req.valid, cart.merchandise);
  res.json({ ...cart, ...ship });
});

r.post('/orders', orderLimit, validate(orderSchema), async (req, res) => {
  const v = req.valid;
  const d = store.get();
  if (!d.settings.payments[v.payment]?.enabled) throw new HttpError(400, 'Ese medio de pago no está disponible.');
  const cart = priceCart(d, v.items);
  const ship = shippingOptions(d, v.shipping, cart.merchandise);
  const opt = ship.options.find((o) => o.id === v.shipping.method);
  if (!opt) throw new HttpError(400, 'El método de entrega no está disponible para esa dirección.');
  if (v.shipping.method !== 'pickup' && (!v.shipping.region || !v.shipping.comuna || v.shipping.address.length < 5)) {
    throw new HttpError(400, 'Completa región, comuna y dirección de entrega.');
  }

  const order = store.mutate((db) => {
    // Revalidar stock dentro de la mutación y reservar.
    const stocked = cart.lines.filter((l) => !l.custom);
    for (const l of stocked) {
      const p = db.products.find((x) => x.id === l.id);
      if (!p || p.stock < l.qty) throw new HttpError(409, `Sin stock suficiente de ${l.name}.`);
    }
    for (const l of stocked) db.products.find((x) => x.id === l.id).stock -= l.qty;
    db.counters.order += 1;
    const now = new Date().toISOString();
    const o = {
      code: `MS-${db.counters.order}`,
      token: crypto.randomBytes(24).toString('hex'),
      createdAt: now,
      status: 'pendiente_pago',
      customer: v.customer,
      shipping: {
        method: opt.id, label: opt.label, eta: opt.eta, cost: opt.cost,
        region: opt.id === 'pickup' ? '' : v.shipping.region, comuna: opt.id === 'pickup' ? '' : v.shipping.comuna,
        address: opt.id === 'pickup' ? opt.address : v.shipping.address, notes: v.shipping.notes,
        carrier: opt.id === 'rm' ? 'Moon Safari' : '', tracking: '',
      },
      items: cart.lines.map(({ id, name, color, image, price, qty, total, custom, leadTime }) => ({ id, name, color, image, price, qty, total, ...(custom ? { custom, leadTime } : {}) })),
      subtotal: cart.subtotal, discount: cart.discount, total: cart.merchandise + opt.cost,
      payment: { method: v.payment, status: 'pendiente', ref: '' },
      consent: { at: now, version: 'privacidad-v1', marketing: v.marketing, ip: hashIp(req.ip) },
      events: [{ at: now, status: 'pendiente_pago', note: 'Pedido creado' }],
    };
    db.orders.unshift(o);
    return o;
  });

  let action;
  try {
    action = await startPayment(order, order.token);
    if (action.ref) store.mutate(() => { order.payment.ref = action.ref; });
  } catch (e) {
    console.error('[pago]', e.message);
    action = { type: 'error', message: 'No pudimos conectar con la pasarela. Puedes reintentar el pago desde tu pedido.' };
  }
  if (order.payment.method === 'transfer') {
    sendMail({ to: order.customer.email, subject: `Pedido ${order.code} · datos para transferir`, html: orderEmail(order, orderUrl(order), 'Recibimos tu pedido. Para confirmarlo, realiza la transferencia con los datos que aparecen en tu pedido y envíanos el comprobante.') });
  }
  res.status(201).json({ code: order.code, token: order.token, total: order.total, action });
});

r.get('/orders/:code', (req, res) => {
  const o = findOrder(req.params.code);
  if (!checkToken(o, req.query.t)) return res.status(404).json({ error: 'Pedido no encontrado' });
  const out = publicOrder(o);
  if (o.payment.method === 'transfer' && o.payment.status !== 'aprobado') out.transfer = store.get().settings.payments.transfer;
  out.canPay = o.status === 'pendiente_pago' && o.payment.status !== 'aprobado' && o.payment.method !== 'transfer';
  res.json(out);
});

r.post('/orders/:code/pay', orderLimit, async (req, res) => {
  const o = findOrder(req.params.code);
  if (!checkToken(o, req.body?.t)) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (o.status !== 'pendiente_pago' || o.payment.status === 'aprobado') throw new HttpError(409, 'Este pedido ya no admite pagos.');
  const action = await startPayment(o, o.token).catch((e) => { console.error('[pago]', e.message); throw new HttpError(502, 'No pudimos conectar con la pasarela. Intenta nuevamente.'); });
  if (action.ref) store.mutate(() => { o.payment.ref = action.ref; });
  res.json({ action });
});

r.get('/track', rateLimit({ windowMs: 15 * 60e3, limit: 30 }), (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  const email = String(req.query.email || '').trim().toLowerCase();
  const o = findOrder(code);
  if (!o || !email || o.customer.email !== email) return res.status(404).json({ error: 'No encontramos un pedido con esos datos.' });
  const p = publicOrder(o);
  res.json({ code: p.code, createdAt: p.createdAt, status: p.status, statusLabel: STATUS[p.status], shipping: p.shipping, events: p.events, total: p.total });
});

export default r;
