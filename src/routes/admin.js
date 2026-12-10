import { Router } from 'express';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import * as store from '../lib/store.js';
import { requireAdmin, createSession, destroySession, verifyPassword, hashPassword, isLocked, registerFail, clearFails } from '../lib/auth.js';
import { validate, productSchema, settingsSchema } from '../lib/validate.js';
import { STATUS, HttpError } from '../lib/commerce.js';
import { changeStatus } from '../lib/orders.js';
import { gatewayStatus } from '../payments/index.js';

const r = Router();
export const UPLOADS = path.join(store.DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const loginLimit = rateLimit({ windowMs: 15 * 60e3, limit: 15, message: { error: 'Demasiados intentos. Espera 15 minutos.' } });

r.post('/login', loginLimit, validate(z.object({ user: z.string().max(40), password: z.string().max(200) })), (req, res) => {
  if (isLocked(req.ip)) return res.status(429).json({ error: 'Acceso bloqueado temporalmente por intentos fallidos.' });
  const a = store.get().admins.find((x) => x.user === req.valid.user.trim().toLowerCase());
  if (!a || !verifyPassword(req.valid.password, a)) {
    registerFail(req.ip);
    store.audit(req.valid.user.slice(0, 40), 'login.fallido');
    return res.status(401).json({ error: 'Usuario o clave incorrectos.' });
  }
  clearFails(req.ip);
  createSession(res, a.user);
  store.audit(a.user, 'login');
  res.json({ user: a.user, mustChange: !!a.mustChange });
});

r.post('/logout', (req, res) => { destroySession(req, res); res.json({ ok: true }); });

r.use(requireAdmin);

r.get('/me', (req, res) => {
  const a = store.get().admins.find((x) => x.user === req.admin);
  res.json({ user: req.admin, mustChange: !!a?.mustChange });
});

r.post('/password', validate(z.object({ current: z.string().max(200), next: z.string().min(10, { error: 'La nueva clave debe tener al menos 10 caracteres.' }).max(200) })), (req, res) => {
  const a = store.get().admins.find((x) => x.user === req.admin);
  if (!verifyPassword(req.valid.current, a)) throw new HttpError(400, 'La clave actual no es correcta.');
  store.mutate(() => { Object.assign(a, hashPassword(req.valid.next)); a.mustChange = false; });
  store.audit(req.admin, 'clave.cambio');
  res.json({ ok: true });
});

r.get('/stats', (req, res) => {
  const d = store.get();
  const paid = d.orders.filter((o) => o.payment.status === 'aprobado' && o.status !== 'cancelado');
  const since = (days) => Date.now() - days * 864e5;
  const sum = (arr) => arr.reduce((s, o) => s + o.total, 0);
  const last30 = paid.filter((o) => new Date(o.createdAt) > since(30));
  const byDay = {};
  for (let i = 13; i >= 0; i--) byDay[new Date(since(i)).toISOString().slice(0, 10)] = 0;
  for (const o of paid) { const k = o.createdAt.slice(0, 10); if (k in byDay) byDay[k] += o.total; }
  const units = {};
  for (const o of paid) for (const i of o.items) units[i.name] = (units[i.name] || 0) + i.qty;
  res.json({
    revenue30: sum(last30), orders30: last30.length, avgTicket: last30.length ? Math.round(sum(last30) / last30.length) : 0,
    toShip: d.orders.filter((o) => ['pagado', 'preparando'].includes(o.status)).length,
    pendingPayment: d.orders.filter((o) => o.status === 'pendiente_pago').length,
    lowStock: d.products.filter((p) => p.active && p.stock <= d.settings.lowStockAt).map((p) => ({ name: p.name, stock: p.stock })),
    byDay: Object.entries(byDay).map(([day, total]) => ({ day, total })),
    top: Object.entries(units).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty })),
    gateways: gatewayStatus(),
  });
});

// ── Pedidos ──
r.get('/orders', (req, res) => {
  const { status = '', q = '' } = req.query;
  const s = String(q).toLowerCase();
  const list = store.get().orders.filter((o) => (!status || o.status === status) && (!s || [o.code, o.customer.name, o.customer.email].join(' ').toLowerCase().includes(s)));
  res.json({ statuses: STATUS, orders: list.slice(0, 500).map(({ token, consent, ...o }) => o) });
});

r.patch('/orders/:code', validate(z.object({
  status: z.enum(Object.keys(STATUS)),
  carrier: z.string().trim().max(40).optional(),
  tracking: z.string().trim().max(60).optional(),
  note: z.string().trim().max(200).optional(),
})), (req, res) => {
  const o = changeStatus(req.params.code, req.valid.status, req.valid, req.admin);
  if (!o) throw new HttpError(404, 'Pedido no encontrado');
  const { token, consent, ...rest } = o;
  res.json(rest);
});

r.get('/orders.csv', (req, res) => {
  const rows = [['Pedido', 'Fecha', 'Estado', 'Pago', 'Cliente', 'Correo', 'Teléfono', 'Entrega', 'Región', 'Comuna', 'Dirección', 'Productos', 'Total']];
  for (const o of store.get().orders) rows.push([o.code, o.createdAt, STATUS[o.status], `${o.payment.method}/${o.payment.status}`, o.customer.name, o.customer.email, o.customer.phone, o.shipping.label, o.shipping.region, o.shipping.comuna, o.shipping.address, o.items.map((i) => `${i.qty}x ${i.name}${i.custom ? ` (${i.color})` : ''}`).join(' | '), o.total]);
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`).join(';')).join('\r\n');
  store.audit(req.admin, 'pedidos.exportar');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="pedidos-moon-safari.csv"');
  res.send('﻿' + csv);
});

// ── Productos ──
r.get('/products', (req, res) => res.json(store.get().products));

r.post('/products', validate(productSchema), (req, res) => {
  const d = store.get();
  if (d.products.some((p) => p.slug === req.valid.slug)) throw new HttpError(409, 'Ya existe un producto con ese slug.');
  const p = store.mutate((db) => { const n = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...req.valid }; db.products.push(n); return n; });
  store.audit(req.admin, 'producto.crear', p.name);
  res.status(201).json(p);
});

r.put('/products/:id', validate(productSchema), (req, res) => {
  const d = store.get();
  const p = d.products.find((x) => x.id === req.params.id);
  if (!p) throw new HttpError(404, 'Producto no encontrado');
  if (d.products.some((x) => x.slug === req.valid.slug && x.id !== p.id)) throw new HttpError(409, 'Ya existe un producto con ese slug.');
  store.mutate(() => Object.assign(p, req.valid));
  store.audit(req.admin, 'producto.editar', p.name);
  res.json(p);
});

r.delete('/products/:id', (req, res) => {
  store.mutate((db) => { db.products = db.products.filter((x) => x.id !== req.params.id); });
  store.audit(req.admin, 'producto.eliminar', req.params.id);
  res.json({ ok: true });
});

r.post('/products/price-all', validate(z.object({ price: z.number().int().min(1).max(10_000_000) })), (req, res) => {
  store.mutate((db) => db.products.forEach((p) => { p.price = req.valid.price; }));
  store.audit(req.admin, 'producto.precio_unico', String(req.valid.price));
  res.json({ ok: true });
});

// Subida de imagen (base64, máx. 6 MB)
r.post('/upload', express.json({ limit: '8mb' }), validate(z.object({ name: z.string().max(120), data: z.string().max(8_500_000) })), (req, res) => {
  const m = req.valid.data.match(/^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new HttpError(400, 'Formato no permitido (usa JPG, PNG o WEBP).');
  const buf = Buffer.from(m[2], 'base64');
  const sig = buf.subarray(0, 12).toString('hex');
  const okSig = (m[1] === 'jpeg' && sig.startsWith('ffd8ff')) || (m[1] === 'png' && sig.startsWith('89504e47')) || (m[1] === 'webp' && buf.subarray(8, 12).toString() === 'WEBP');
  if (!okSig || buf.length > 6 * 1024 * 1024) throw new HttpError(400, 'Archivo inválido o mayor a 6 MB.');
  const file = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  store.audit(req.admin, 'imagen.subir', file);
  res.status(201).json({ url: `/uploads/${file}` });
});

// ── Configuración ──
r.get('/settings', (req, res) => res.json({ settings: store.get().settings, gateways: gatewayStatus() }));
r.put('/settings', validate(settingsSchema), (req, res) => {
  store.mutate((db) => { db.settings = req.valid; });
  store.audit(req.admin, 'configuracion.editar');
  res.json(store.get().settings);
});

// ── Ley 21.719: solicitudes de derechos y auditoría ──
r.get('/rights', (req, res) => res.json(store.get().rights));
r.patch('/rights/:ticket', validate(z.object({ status: z.enum(['recibida', 'en_proceso', 'respondida']) })), (req, res) => {
  const t = store.get().rights.find((x) => x.ticket === req.params.ticket);
  if (!t) throw new HttpError(404, 'Solicitud no encontrada');
  store.mutate(() => { t.status = req.valid.status; t.updatedAt = new Date().toISOString(); });
  store.audit(req.admin, 'derechos.estado', `${t.ticket} → ${t.status}`);
  res.json(t);
});
r.get('/audit', (req, res) => res.json(store.get().audit.slice(0, 300)));

export default r;
