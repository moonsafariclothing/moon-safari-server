// Datos iniciales. `node src/seed.js --force` reinicia la base.
import 'dotenv/config';
import crypto from 'node:crypto';
import * as store from './lib/store.js';
import { hashPassword } from './lib/auth.js';
import { COURIER_INICIAL, COMUNAS_RM_INICIAL } from './lib/chile.js';

const PRECIO = 35000;
const DETALLES = [
  'Bordado 3D de alta densidad, se eleva del tejido',
  'Acabado suave y aterciopelado al tacto',
  'Visera curva con costuras paralelas',
  'Cierre trasero ajustable con hebilla metálica',
  'Talla única ajustable',
];

const P = (slug, name, tagline, color, colorHex, images, story, extra = {}) => ({
  id: crypto.randomUUID(), slug, name, tagline, color, colorHex, price: PRECIO, compareAt: null,
  stock: 12, active: true, featured: false, cutout: null, spin: [], macro: null, macroHd: null, hd: [], focus: null, macroFocus: null, lens: null, images: images.map((i) => `/img/${i}.webp`),
  story, details: DETALLES, createdAt: new Date().toISOString(), ...extra,
});


const FOCUS = {};   // las fotos nuevas usan el encuadre por defecto de la lupa
const withFocus = (list) => list.map((p) => ({ ...p, ...(FOCUS[p.slug] || {}) }));

// Variantes de color de cada diseño (fotos de estudio con fondo negro, img/negro).
// [slug, diseño base, color, hex, fotos, 3D {color, motif} o null]
const VARIANTES = [
  ['the-illuminati-negro', 'the-undercover', 'Negro', '#111111', ['illuminati-negro-1', 'illuminati-negro-2'], null],
  ['the-undercover-oliva', 'the-undercover-negro', 'Verde oliva', '#5b5a35', ['urban-oliva-1'], { color: '#4f5235', motif: 'gorro' }],
  // The Street (conejo con bandana) es su propio personaje, no una variante de The Urban
  ['the-outlaw-oliva', 'the-undercover-negro', 'Verde oliva', '#5f5a3e', ['urban-bandana-oliva-1', 'urban-bandana-oliva-2', 'urban-bandana-oliva-3', 'urban-bandana-oliva-4'], { color: '#4f5235', motif: 'bandana' }, true,
    { variantOf: null, name: 'The Street', tagline: 'Nacido para destacar, no para encajar.', story: 'Inspirado en la cultura urbana, la rebeldía y la libertad de expresión. Su conejo con bandana representa a quienes no siguen tendencias, sino que crean su propio estilo. Una combinación de carácter, personalidad y actitud callejera.' }],
  ['the-back-mostaza', 'the-back', 'Mostaza', '#c8872e', ['back-mostaza-1'], null],
  ['the-back-rosa', 'the-back', 'Rosa', '#e3a09c', ['back-rosa-1', 'back-rosa-2', 'back-rosa-3'], null],
  ['the-wild-negro', 'the-wanderer', 'Negro', '#111111', ['wild-negro-1'], null],
  // Ya no se muestran (sin foto con fondo negro): quedan en la base, inactivos
  ['the-romantic-mostaza', 'the-romantic', 'Mostaza', '#c8872e', [], null, false],
  ['the-romantic-crema', 'the-romantic', 'Crema', '#e6d8bd', [], null, false],
  ['the-illuminati-crema', 'the-undercover', 'Crema', '#e6d8bd', [], null, false],
  ['the-urban-negro', 'the-king', 'Negro', '#111111', [], null, false],
  ['the-urban-rosa', 'the-king', 'Rosa', '#e3a09c', [], null, false],
  ['the-cool-mostaza', 'the-cool', 'Mostaza', '#c8872e', [], null, false],
];

// Solo se muestran los jockeys con fotos de fondo negro (carpeta "img nuevas")
export const INACTIVOS = ['the-outlaw', ...VARIANTES.filter((v) => v[6] === false).map((v) => v[0])];

function variantes(base) {
  return VARIANTES.map(([slug, of, color, colorHex, imgs, model3d, active = true, extra = {}]) => {
    const b = base.find((p) => p.slug === of);
    return {
      ...b, id: crypto.randomUUID(), slug, variantOf: of, color, colorHex, featured: false, active,
      images: imgs.map((i) => `/img/negro/${i}.webp`), cutout: null, lens: null, macro: null, macroHd: null, spin: [], hd: [],
      model3d: model3d || false, createdAt: new Date().toISOString(), ...extra,
    };
  });
}

const conVariantes = (list) => list.concat(variantes(list));

export function seedData() {
  return {
    version: 1,
    products: withFocus(conVariantes([
      P('the-romantic', 'The Romantic', 'Ama sin miedo.', 'Beige arena', '#d8c3a0',
        ['negro/romantic-beige-1', 'negro/romantic-beige-2', 'negro/romantic-beige-3', 'negro/romantic-beige-4', 'romantic-1', 'romantic-2', 'romantic-3', 'romantic-4', 'romantic-5'],
        'Porque hasta las almas más salvajes tienen un lado romántico. Representa la sensibilidad, la pasión y la valentía de expresar lo que sentimos. Un diseño para quienes encuentran belleza en lo inesperado y hacen de su autenticidad su mayor fortaleza.',
        { featured: true, model3d: { color: '#b8a88d', motif: 'rosa' } }),
      P('the-outlaw', 'The Street', 'Nacido para destacar, no para encajar.', 'Negro', '#111111',
        ['outlaw-studio', 'outlaw-1', 'outlaw-2', 'outlaw-3', 'outlaw-4', 'outlaw-5'],
        'Inspirado en la cultura urbana, la rebeldía y la libertad de expresión. Su conejo con bandana representa a quienes no siguen tendencias, sino que crean su propio estilo. Una combinación de carácter, personalidad y actitud callejera.',
        { cutout: '/img/outlaw-cutout.webp', lens: '/img/outlaw-4.webp', active: false }),
      P('the-king', 'The Queen', 'Conoce tu valor.', 'Rosa', '#e3a09c',
        ['negro/queen-rosa-1', 'negro/queen-rosa-2', 'negro/queen-rosa-3'],
        'Elegante, segura e independiente. The Queen representa a quienes conocen su verdadero valor y no necesitan una corona para demostrarlo. Una declaración de confianza, carácter y poder personal.',
        { model3d: { color: '#d99894', motif: 'corona' } }),
      P('the-cool', 'The Cool', 'El estilo no se fuerza, nace contigo.', 'Mostaza', '#c8872e',
        ['negro/cool-mostaza-1'], 'Representa la confianza de quienes no necesitan demostrar nada a nadie. Su conejo con lentes transmite seguridad, sofisticación y una actitud naturalmente relajada. Un diseño para quienes viven bajo sus propias reglas.',
        { model3d: { color: '#b97a2c', motif: 'lentes' } }),
      P('the-muse', 'The Classy', 'Elegancia con alma rebelde.', 'Negro', '#111111',
        ['negro/classy-negro-1', 'negro/classy-negro-2'],
        'Inspirado en el glamour clásico de los años 50, combina feminidad, sofisticación y una personalidad que desafía lo convencional. Su coneja con lazo rojo representa a quienes entienden que la verdadera elegancia comienza con la confianza en uno mismo.',
        { model3d: { color: '#2b2c2e', motif: 'lazo' } }),
      P('the-undercover', 'The Illuminati', 'Más allá de lo visible.', 'Beige arena', '#d8c3a0',
        ['negro/illuminati-beige-1', 'negro/illuminati-beige-2', 'negro/illuminati-beige-3', 'negro/illuminati-beige-4', 'negro/illuminati-beige-5'], 'Inspirado en el misterio, la intuición y la búsqueda del conocimiento. Representa a quienes cuestionan lo establecido, observan más allá de las apariencias y se atreven a descubrir lo desconocido.', { model3d: false }),
      P('the-wanderer', 'The Wild', 'Nacido para ser libre.', 'Verde oliva', '#5b5a35',
        ['negro/wild-oliva-1'], 'Una conexión con nuestros instintos, la naturaleza y el deseo de explorar sin límites. Creado para quienes prefieren las experiencias a las posesiones y nunca renuncian a su espíritu aventurero.', { model3d: false }),
      P('the-lucky', 'The Lucky', 'La suerte se construye.', 'Negro', '#111111',
        ['negro/lucky-negro-1', 'negro/lucky-negro-2', 'negro/lucky-negro-3', 'negro/lucky-negro-4'],
        'Para quienes saben que la suerte no se espera, se sale a buscar. The Lucky lleva al conejo con un trébol de cuatro hojas: un amuleto bordado en relieve sobre gamuza negra, para los que confían en su instinto y van por más. La suerte se construye.',
        { model3d: { color: '#2b2c2e', motif: 'trebol' } }),
      P('the-undercover-negro', 'The Urban', 'La ciudad es tu territorio.', 'Negro', '#111111',
        ['negro/urban-negro-1', 'negro/urban-negro-2', 'negro/urban-negro-3', 'negro/urban-negro-4'],
        'Representa a quienes encuentran inspiración en las calles, disfrutan de la independencia y convierten cada día en una nueva aventura. Una expresión de carácter urbano, autenticidad y libertad.',
        { model3d: { color: '#2b2c2e', motif: 'gorro' } }),
      P('the-back', 'The Back', 'Sigue tu propio camino.', 'Negro', '#111111',
        ['negro/back-negro-1', 'negro/back-negro-2'], 'No necesitas mirar atrás para saber quién eres. The Back representa la independencia, la determinación y la libertad de avanzar sin buscar la aprobación de los demás. Un diseño para quienes tienen claro que su destino les pertenece.', { model3d: false }),
    ])),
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
      announcement: 'Despacho a todo Chile',
      lowStockAt: 5,
      custom: { enabled: true, price: 42000, leadTime: '10 días hábiles', label: 'Jockey personalizado' },
      promo: { enabled: false, minQty: 2, percent: 10, label: 'Lleva 2 o más y obtén 10% de descuento' },
      shipping: {
        freeThreshold: 50000,
        rm: { enabled: true, label: 'Envío Moon Safari (Santiago)', eta: '24 a 48 horas hábiles', comunas: COMUNAS_RM_INICIAL },
        courier: { enabled: true, label: 'Courier a domicilio', carriers: ['Starken', 'Chilexpress', 'Blue Express'], eta: '10 días hábiles', regions: COURIER_INICIAL },
        pickup: { enabled: false, label: 'Retiro en tienda', address: 'Dirección por confirmar, Santiago', hours: 'Lunes a viernes, 10:00 a 18:00' },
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
