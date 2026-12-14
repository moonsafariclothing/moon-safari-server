// Datos iniciales. `node src/seed.js --force` reinicia la base.
import 'dotenv/config';
import crypto from 'node:crypto';
import * as store from './lib/store.js';
import { hashPassword } from './lib/auth.js';
import { COURIER_INICIAL, COMUNAS_RM_INICIAL } from './lib/chile.js';

const PRECIO = 35000;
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
      P('the-romantic', 'The Romantic', 'Ama sin miedo.', 'Beige arena', '#d8c3a0',
        ['romantic-studio', 'romantic-1', 'romantic-3', 'romantic-2', 'romantic-4', 'romantic-5'],
        'Porque hasta las almas más salvajes tienen un lado romántico. El conejo negro con una rosa roja representa la sensibilidad, la pasión y la valentía de expresar lo que sentimos. Su acabado tipo gamuza, color beige arena y bordado en relieve crean una combinación de elegancia y personalidad. Ama sin miedo.',
        { featured: true, cutout: '/img/romantic-cutout.webp', lens: '/img/romantic-3.webp', macro: '/img/romantic-macro.webp', macroHd: '/img/romantic-macro-hd.webp' }),
      P('the-outlaw', 'The Street', 'Nunca sigas a la multitud.', 'Negro', '#111111',
        ['outlaw-studio', 'outlaw-1', 'outlaw-2', 'outlaw-3', 'outlaw-4', 'outlaw-5'],
        'Nacido para destacar, nunca para encajar. Su conejo con bandana azul representa la rebeldía, la independencia y la libertad de vivir bajo tus propias reglas. El acabado negro tipo gamuza y su bordado en relieve crean una identidad urbana y desafiante. Nunca sigas a la multitud.',
        { featured: true, cutout: '/img/outlaw-cutout.webp', lens: '/img/outlaw-4.webp' }),
      P('the-king', 'The Urban', 'Domina tu territorio.', 'Café', '#4a2e22',
        ['king-studio'], 'Para quienes convierten la ciudad en su territorio. Representa la seguridad, la independencia y la libertad de expresarse sin pedir permiso. Una combinación de streetwear, elegancia y personalidad, con un bordado que marca la diferencia. Domina tu territorio.', { cutout: '/img/king-cutout.webp' }),
      P('the-cool', 'The Cool', 'No necesitas llamar la atención cuando tienes actitud.', 'Café', '#4a2e22',
        ['cool-studio', 'cool-2'], 'La verdadera actitud no se fuerza, simplemente se lleva. The Cool representa la confianza, la autenticidad y la libertad de ser uno mismo sin necesidad de impresionar a nadie. Su exclusivo diseño bordado y su estilo sofisticado combinan elegancia urbana con una personalidad relajada y desafiante. Creado para quienes destacan sin intentarlo y hacen de su autenticidad su mejor atributo.', { cutout: '/img/cool-cutout.webp', lens: '/img/cool-2.webp' }),
      P('the-muse', 'The Queen', 'No naciste para encajar. Naciste para reinar.', 'Negro', '#111111',
        ['muse-studio'], 'Una verdadera reina no necesita demostrar su poder. The Queen representa la elegancia, la seguridad, la independencia y la fuerza femenina. Su exclusivo diseño bordado combina sofisticación y carácter, creado para mujeres que conocen su valor, confían en sus instintos y no necesitan la aprobación de nadie para brillar.', { cutout: '/img/muse-cutout.webp' }),
      P('the-undercover', 'The Illuminati', 'Mira más allá de lo evidente.', 'Beige arena', '#d8c3a0',
        ['undercover-1'], 'No todo lo que existe puede verse a simple vista. The Illuminati representa el misterio, la intuición y el poder del conocimiento. Su conejo dentro de un triángulo, bordado en tonos negros y grises con un ojo ámbar, contrasta con su acabado beige arena. Mira más allá de lo evidente.', { cutout: '/img/undercover-cutout.webp' }),
      P('the-wanderer', 'The Wild', 'Nacido para ser libre.', 'Verde oliva', '#5b5a35',
        ['wanderer-1'], 'Todos llevamos un instinto indomable en nuestro interior. The Wild representa la conexión con la naturaleza, la aventura y la necesidad de sentirse libre. Su color verde oliva, acabado tipo gamuza y bordado en tonos verdes, grises y negros reflejan su espíritu natural. Nacido para ser libre.', { cutout: '/img/wanderer-cutout.webp' }),
      P('the-back', 'The Back', 'No sigas a la multitud. Sigue tus instintos.', 'Negro', '#111111',
        [], 'Para quienes no necesitan seguir a nadie para encontrar su propio camino. The Back representa la independencia, la autenticidad y la libertad de vivir bajo tus propias reglas. Su exclusivo diseño bordado combina elegancia y actitud, reflejando el espíritu de quienes se atreven a ser diferentes.', {}),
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
      custom: { enabled: true, price: 50000, leadTime: '10 a 15 días hábiles', label: 'Jockey personalizado' },
      promo: { enabled: false, minQty: 2, percent: 10, label: 'Lleva 2 o más y obtén 10% de descuento' },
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
