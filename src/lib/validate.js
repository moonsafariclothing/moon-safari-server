import { z } from 'zod';
import { designSchema } from './custom.js';

export const validate = (schema, src = 'body') => (req, res, next) => {
  const r = schema.safeParse(req[src]);
  if (!r.success) {
    const i = r.error.issues[0];
    return res.status(400).json({ error: i?.message || 'Datos inválidos', field: i?.path?.join('.') });
  }
  req.valid = r.data;
  next();
};

const txt = (max, msg) => z.string({ error: msg }).trim().min(1, { error: msg }).max(max);
const opt = (max) => z.string().trim().max(max).optional().default('');

export const orderSchema = z.object({
  customer: z.object({
    name: txt(80, 'Ingresa tu nombre y apellido.'),
    email: z.string().trim().toLowerCase().email({ error: 'Ingresa un correo válido.' }).max(120),
    phone: z.string().trim().regex(/^[+\d\s()-]{8,20}$/, { error: 'Ingresa un teléfono válido.' }),
    rut: opt(15),
  }),
  shipping: z.object({
    method: z.enum(['rm', 'courier', 'pickup'], { error: 'Elige un método de entrega.' }),
    region: opt(80),
    comuna: opt(60),
    address: opt(160),
    notes: opt(200),
  }),
  items: z.array(z.union([z.object({ id: z.string().max(60), qty: z.number().int().min(1).max(20) }), z.object({ custom: designSchema, qty: z.number().int().min(1).max(20) })])).min(1).max(30),
  payment: z.enum(['webpay', 'mercadopago', 'flow', 'transfer'], { error: 'Elige un medio de pago.' }),
  consent: z.literal(true, { error: 'Debes aceptar los términos y la política de privacidad.' }),
  marketing: z.boolean().optional().default(false),
  website: z.string().max(0, { error: 'Solicitud rechazada.' }).optional().default(''), // trampa anti-spam
});

export const quoteSchema = z.object({
  items: z.array(z.union([z.object({ id: z.string().max(60), qty: z.number().int().min(1).max(20) }), z.object({ custom: designSchema, qty: z.number().int().min(1).max(20) })])).min(1).max(30),
  region: opt(80),
  comuna: opt(60),
});

export const rightsSchema = z.object({
  name: txt(80, 'Ingresa tu nombre.'),
  email: z.string().trim().toLowerCase().email({ error: 'Ingresa un correo válido.' }),
  type: z.enum(['acceso', 'rectificacion', 'supresion', 'oposicion', 'portabilidad', 'bloqueo'], { error: 'Elige el derecho.' }),
  detail: opt(1000),
  consent: z.literal(true, { error: 'Debes confirmar que eres el titular de los datos.' }),
  website: z.string().max(0).optional().default(''),
});

const int = (min = 0, max = 10_000_000) => z.number().int().min(min).max(max);

export const productSchema = z.object({
  name: txt(60, 'Nombre requerido.'),
  slug: z.string().trim().regex(/^[a-z0-9-]{2,60}$/, { error: 'Slug: minúsculas, números y guiones.' }),
  tagline: opt(120),
  color: txt(40, 'Color requerido.'),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: 'Color en formato #RRGGBB.' }),
  price: int(1),
  compareAt: int(0).nullable().optional().default(null),
  stock: int(0, 100000),
  active: z.boolean(),
  featured: z.boolean(),
  images: z.array(z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/)).min(1).max(12),
  story: opt(1200),
  details: z.array(z.string().trim().max(160)).max(12),
  cutout: z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/).nullable().optional().default(null),
  spin: z.array(z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/)).max(72).optional().default([]),
  macro: z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/).nullable().optional().default(null),
  macroHd: z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/).nullable().optional().default(null),
  focus: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0).max(1), h: z.number().min(0).max(1) }).nullable().optional().default(null),
  macroFocus: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0).max(1), h: z.number().min(0).max(1) }).nullable().optional().default(null),
  lens: z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/).nullable().optional().default(null),
  hd: z.array(z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/)).max(12).optional().default([]),
});

export const settingsSchema = z.object({
  store: z.object({ name: txt(60, 'Nombre requerido.'), slogan: opt(120), email: z.string().email().or(z.literal('')), whatsapp: z.string().regex(/^\d{0,15}$/, { error: 'WhatsApp solo números, ej: 56912345678.' }), instagram: opt(60) }),
  announcement: opt(160),
  looks: z.array(z.object({ image: z.string().regex(/^\/(img|uploads)\/[\w.-]+\.(webp|jpe?g|png)$/), slug: z.string().regex(/^[a-z0-9-]{2,60}$/), title: opt(40) })).max(8).optional().default([]),
  lowStockAt: int(0, 1000),
  custom: z.object({ enabled: z.boolean(), price: int(1), leadTime: opt(80), label: opt(60) }).optional(),
  promo: z.object({ enabled: z.boolean(), minQty: int(2, 20), percent: int(1, 90), label: opt(120) }),
  shipping: z.object({
    freeThreshold: int(0),
    rm: z.object({ enabled: z.boolean(), label: txt(60, 'Nombre requerido.'), eta: opt(60), comunas: z.record(z.string().max(60), int(0)) }),
    courier: z.object({ enabled: z.boolean(), label: txt(60, 'Nombre requerido.'), eta: opt(60), carriers: z.array(z.string().trim().max(40)).max(10), regions: z.record(z.string().max(80), int(0)) }),
    pickup: z.object({ enabled: z.boolean(), label: txt(60, 'Nombre requerido.'), address: opt(160), hours: opt(120) }),
  }),
  payments: z.object({
    webpay: z.object({ enabled: z.boolean() }),
    mercadopago: z.object({ enabled: z.boolean() }),
    flow: z.object({ enabled: z.boolean() }),
    transfer: z.object({ enabled: z.boolean(), bank: opt(60), type: opt(40), number: opt(40), rut: opt(20), holder: opt(80), email: opt(120) }),
  }),
});
