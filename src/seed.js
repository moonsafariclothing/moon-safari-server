// Datos iniciales. `node src/seed.js --force` reinicia la base.
import 'dotenv/config';
import crypto from 'node:crypto';
import * as store from './lib/store.js';
import { hashPassword } from './lib/auth.js';
import { COURIER_INICIAL, COMUNAS_RM_INICIAL } from './lib/chile.js';

const PRECIO = 34990;
const DETALLES = [
  'Terminación tipo gamuza, suave y aterciopelada al tacto',
  'Bordado de alta densidad con relieve',
  'Visera curva con costuras paralelas',
  'Cierre trasero ajustable con hebilla metálica',
  'Talla única ajustable',
];

const P = (slug, name, tagline, color, colorHex, images, story, extra = {}) => ({
  id: crypto.randomUUID(), slug, name, tagline, color, colorHex, price: PRECIO, compareAt: null,
  stock: 12, active: true, featured: false, cutout: null, spin: [], macro: null, macroHd: null, hd: [], focus: null, macroFocus: null, lens: null, images: images.map((i) => `/img/${i}.webp`),
  story, details: DETALLES, createdAt: new Date().toISOString(), ...extra,
});


const FOCUS = {
  'the-romantic': { focus: { x: 0.508, y: 0.394, w: 0.279, h: 0.302 }, macroFocus: { x: 0.538, y: 0.342, w: 0.410, h: 0.626 } },
  'the-outlaw': { focus: { x: 0.535, y: 0.418, w: 0.273, h: 0.276 } },
  'the-king': { focus: { x: 0.528, y: 0.420, w: 0.293, h: 0.286 } },
  'the-cool': { focus: { x: 0.530, y: 0.419, w: 0.299, h: 0.283 } },
  'the-muse': { focus: { x: 0.560, y: 0.425, w: 0.312, h: 0.252 } },
  'the-undercover': { focus: { x: 0.530, y: 0.430, w: 0.320, h: 0.300 } },
  'the-wanderer': { focus: { x: 0.535, y: 0.420, w: 0.352, h: 0.280 } },
};
const withFocus = (list) => list.map((p) => ({ ...p, ...(FOCUS[p.slug] || {}) }));

export function seedData() {
  return {
    version: 1,
    products: withFocus([
      P('the-romantic', 'The Romantic', 'Stay Wild. Love Deeply.', 'Beige arena', '#d8c3a0',
        ['romantic-studio', 'romantic-1', 'romantic-3', 'romantic-2', 'romantic-4', 'romantic-5'],
        'Hecho para quienes viven con pasión y aman sin miedo. El conejo negro es independencia, misterio y rebeldía. La rosa roja, el valor de sentir intensamente sin dejar de ser tú. El equilibrio exacto entre elegancia y actitud.',
        { featured: true, cutout: '/img/romantic-cutout.webp', lens: '/img/romantic-3.webp', macro: '/img/romantic-macro.webp', macroHd: '/img/romantic-macro-hd.webp' }),
      P('the-outlaw', 'The Outlaw', 'Nadie te dice quién ser.', 'Negro', '#111111',
        ['outlaw-studio', 'outlaw-1', 'outlaw-2', 'outlaw-3', 'outlaw-4', 'outlaw-5'],
        'Mirada firme, pañuelo arriba y cero explicaciones. The Outlaw es para quienes trazan su propio camino en la ciudad. Bordado en relieve con bandana azul sobre negro profundo.',
        { featured: true, cutout: '/img/outlaw-cutout.webp', lens: '/img/outlaw-4.webp' }),
      P('the-king', 'The King', 'La corona se lleva, no se pide.', 'Café', '#4a2e22',
        ['king-studio'], 'Una corona dorada bordada sobre un conejo de mirada serena. Para quienes no necesitan alzar la voz para mandar.', { cutout: '/img/king-cutout.webp' }),
      P('the-cool', 'The Cool', 'Siempre con luz propia.', 'Café', '#4a2e22',
        ['cool-studio', 'cool-2'], 'Lentes dorados, actitud relajada y la noche por delante. The Cool es el jockey de los que llegan tarde y se roban la atención.', { cutout: '/img/cool-cutout.webp', lens: '/img/cool-2.webp' }),
      P('the-muse', 'The Muse', 'Dulce, pero con carácter.', 'Negro', '#111111',
        ['muse-studio'], 'Un lazo rojo encendido sobre negro. Femenino, audaz y fácil de combinar con todo tu clóset.', { cutout: '/img/muse-cutout.webp' }),
      P('the-undercover', 'The Undercover', 'Discreto. Imposible de ignorar.', 'Café', '#4a2e22',
        ['undercover-1'], 'Gorro negro, mirada ámbar y aire de misterio. Para quienes se mueven en silencio y dejan huella.', { cutout: '/img/undercover-cutout.webp' }),
      P('the-wanderer', 'The Wanderer', 'El camino es el destino.', 'Verde oliva', '#5b5a35',
        ['wanderer-1'], 'Tono sobre tono en verde oliva, con un trébol bordado de la suerte. Para espíritus libres que siempre van por más.', { cutout: '/img/wanderer-cutout.webp' }),
    ]),
    orders: [],
    rights: [],
    audit: [],
    counters: { order: 1000 },
    admins: [{ user: 'admin', ...hashPassword(process.env.ADMIN_PASSWORD || 'MoonSafari2026!'), mustChange: true }],
    settings: {
      store: {
        name: 'Moon Safari',
        slogan: 'Stay Wild. Love Deeply.',
        email: 'ventas@moonsafari.cl',
        whatsapp: '',
        instagram: '',
      },
      looks: [
        { image: '/img/romantic-3.webp', slug: 'the-romantic', title: 'Campo dorado' },
        { image: '/img/outlaw-5.webp', slug: 'the-outlaw', title: 'Ciudad' },
        { image: '/img/romantic-4.webp', slug: 'the-romantic', title: 'Rancho' },
        { image: '/img/outlaw-4.webp', slug: 'the-outlaw', title: 'Street' },
        { image: '/img/cool-2.webp', slug: 'the-cool', title: 'Noche' },
        { image: '/img/romantic-2.webp', slug: 'the-romantic', title: 'Atardecer' },
        { image: '/img/outlaw-3.webp', slug: 'the-outlaw', title: 'Downtown' },
        { image: '/img/outlaw-2.webp', slug: 'the-outlaw', title: 'Close-up' },
      ],
      announcement: 'Envío gratis en compras sobre $50.000 · Despacho a todo Chile',
      lowStockAt: 5,
      custom: { enabled: true, price: 49990, leadTime: '10 a 15 días hábiles', label: 'Jockey personalizado' },
      promo: { enabled: true, minQty: 2, percent: 10, label: 'Lleva 2 o más y obtén 10% de descuento' },
      shipping: {
        freeThreshold: 50000,
        rm: { enabled: true, label: 'Envío Moon Safari (Santiago)', eta: '24 a 48 horas hábiles', comunas: COMUNAS_RM_INICIAL },
        courier: { enabled: true, label: 'Courier a domicilio', carriers: ['Starken', 'Chilexpress', 'Blue Express'], eta: '2 a 5 días hábiles', regions: COURIER_INICIAL },
        pickup: { enabled: true, label: 'Retiro en tienda', address: 'Dirección por confirmar, Santiago', hours: 'Lunes a viernes, 10:00 a 18:00' },
      },
      payments: {
        webpay: { enabled: false },
        mercadopago: { enabled: false },
        flow: { enabled: true },
        transfer: { enabled: true, bank: 'Banco por confirmar', type: 'Cuenta corriente', number: '000000000', rut: '00.000.000-0', holder: 'Moon Safari SpA', email: 'pagos@moonsafari.cl' },
      },
    },
  };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  if (store.exists() && !process.argv.includes('--force')) {
    console.log('La base ya existe. Usa --force para reiniciarla.');
  } else {
    await store.replace(seedData());
    console.log('Base inicial creada.');
  }
}
