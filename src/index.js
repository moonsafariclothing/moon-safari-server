import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV = path.resolve(__dirname, '../../.env');
if (!fs.existsSync(ENV) && fs.existsSync(ENV + '.example')) fs.copyFileSync(ENV + '.example', ENV);
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import * as store from './lib/store.js';
import { seedData, INACTIVOS } from './seed.js';
import { housekeeping } from './lib/orders.js';
import shop from './routes/shop.js';
import payments from './routes/payments.js';
import admin, { UPLOADS } from './routes/admin.js';
import privacy from './routes/privacy.js';

if (!store.exists()) { await store.replace(seedData()); console.log('[base] creada con datos iniciales'); }
store.load();
// Migración suave: agrega a productos existentes los recursos visuales nuevos (3D, macro) sin tocar precios ni stock.
store.mutate((d) => {
  const base = seedData().products;
  for (const p of d.products) {
    const s = base.find((x) => x.slug === p.slug);
    for (const k of ['cutout', 'macro', 'macroHd', 'focus', 'macroFocus', 'lens']) if (p[k] == null && s?.[k]) p[k] = s[k]; else if (p[k] === undefined) p[k] = null;
    for (const k of ['spin', 'hd']) if (p[k] === undefined) p[k] = s?.[k] ?? [];
    if (s && /\/img\/(romantic-p|outlaw-p|king-1|muse-1|cool-1)\.webp/.test(p.images.join())) p.images = s.images;
  }
  if (!d.settings.looks) d.settings.looks = seedData().settings.looks;
  if (!d.settings.custom) d.settings.custom = seedData().settings.custom;
  // Migración precios + deshabilitar WebPay y MercadoPago
  for (const p of d.products) p.price = 35000;
  if (d.settings.custom) { d.settings.custom.price = 42000; d.settings.custom.leadTime = '10 días hábiles'; }
  if (d.settings.shipping?.courier) d.settings.shipping.courier.eta = '10 días hábiles';
  if (d.settings.shipping?.rm) d.settings.shipping.rm.eta = '10 días hábiles';   // el despacho es de 10 días también en Santiago
  if (d.settings.shipping?.pickup) d.settings.shipping.pickup.enabled = false;
  // Detalles con bordado 3D (reemplaza todo el array ya que son textos fijos)
  const detalles3d = seedData().products[0]?.details;
  if (detalles3d) for (const p of d.products) p.details = detalles3d;
  if (d.settings.payments?.webpay) d.settings.payments.webpay.enabled = false;
  if (d.settings.payments?.mercadopago) d.settings.payments.mercadopago.enabled = false;
  if (d.settings.promo) d.settings.promo.enabled = false;
  // Migración nombres, descripciones y taglines
  for (const p of d.products) {
    const s = base.find((x) => x.slug === p.slug);
    if (s) { p.name = s.name; p.story = s.story; p.tagline = s.tagline; p.color = s.color; p.colorHex = s.colorHex; p.variantOf = s.variantOf || null; }
  }
  // Catálogo dic-2026: fotos de estudio nuevas en los jockeys existentes (una sola vez, conserva fotos subidas en el admin)
  d.migrations = d.migrations || {};
  if (!d.migrations.catalogo202612) {
    const viejas = ['/img/undercover-1.webp'];
    for (const slug of ['the-romantic', 'the-muse', 'the-undercover', 'the-wanderer', 'the-back']) {
      const p = d.products.find((x) => x.slug === slug), s = base.find((x) => x.slug === slug);
      if (!p || !s) continue;
      p.images = [...s.images, ...p.images.filter((i) => !s.images.includes(i) && !viejas.includes(i))];
      if (slug === 'the-undercover') p.cutout = null;   // el recorte antiguo era otro diseño (gorro)
    }
    d.migrations.catalogo202612 = true;
  }
  // Catálogo fondo negro (dic-2026): solo se muestran los jockeys con fotos de estudio sobre fondo negro (img/negro).
  // Reemplaza fotos, recortes y 3D de esos jockeys y desactiva (sin borrar) los que no tienen foto con fondo negro.
  if (!d.migrations.fondoNegro202612) {
    for (const s of base) {
      const p = d.products.find((x) => x.slug === s.slug);
      if (!p) continue;
      if (INACTIVOS.includes(s.slug)) { p.active = false; continue; }
      p.images = s.images; p.active = true; p.variantOf = s.variantOf || null;
      for (const k of ['cutout', 'lens', 'macro', 'macroHd', 'focus', 'macroFocus']) p[k] = null;
      p.spin = []; p.hd = [];
      if (s.model3d !== undefined) p.model3d = s.model3d;
    }
    d.migrations.fondoNegro202612 = true;
  }
  // Fotos de modelos para the-romantic (banner star en home)
  if (!d.migrations.modelPhotos202612) {
    const r = d.products.find((p) => p.slug === 'the-romantic');
    if (r) {
      const model = ['/img/romantic-1.webp', '/img/romantic-2.webp', '/img/romantic-3.webp', '/img/romantic-4.webp', '/img/romantic-5.webp'];
      const existing = new Set(r.images);
      const toAdd = model.filter((x) => !existing.has(x));
      if (toAdd.length) r.images = [...r.images, ...toAdd];
    }
    d.migrations.modelPhotos202612 = true;
  }
  // Agrega los jockeys y variantes de color que falten (The Back, The Lucky, The Undercover y colores nuevos)
  for (const s of base) if (!d.products.find((p) => p.slug === s.slug)) d.products.push(s);
  // Anuncio: solo despacho, sin envío gratis
  d.settings.announcement = 'Despacho a todo Chile';
});

const app = express();
const PORT = Number(process.env.PORT || 3560);
const LAN = process.env.LAN === '1';
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      formAction: ["'self'", 'https://webpay3gint.transbank.cl', 'https://webpay3g.transbank.cl'],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      ...(process.env.HTTPS === '1' ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: process.env.HTTPS === '1',
}));

// Solo IPs privadas en modo LAN.
if (LAN) {
  app.use((req, res, next) => {
    const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
    if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fe80:|fd)/.test(ip)) return next();
    res.status(403).end();
  });
}

const json1mb = express.json({ limit: '1mb' });
app.use((req, res, next) => (req.path === '/api/admin/upload' ? next() : json1mb(req, res, next)));
app.use('/api/payments', express.urlencoded({ extended: false, limit: '100kb' }));

app.use('/api', rateLimit({ windowMs: 60e3, limit: 300, standardHeaders: true, legacyHeaders: false }));

// Anti-CSRF: toda petición que modifica datos debe traer el header (excepto retornos de pasarelas).
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (/^\/payments\/(webpay|flow|mercadopago)\//.test(req.path)) return next();
  if (req.get('X-Requested-With') !== 'XMLHttpRequest') return res.status(403).json({ error: 'Solicitud no permitida.' });
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true, at: new Date().toISOString() }));
app.use('/api', shop);
app.use('/api', privacy);
app.use('/api/payments', payments);
app.use('/api/admin', admin);
app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Archivos subidos y frontend compilado.
app.use('/uploads', express.static(UPLOADS, { maxAge: '30d', immutable: true }));
const DIST = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {
    index: false,
    setHeaders: (res, p) => { if (/\/assets\//.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); },
  }));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

// Errores
app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El contenido es demasiado grande.' });
  const status = err.status && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Error interno. Intenta nuevamente.' : err.message });
});

housekeeping();
setInterval(housekeeping, 60 * 60e3).unref();

const HOST = (LAN || process.env.HTTPS === '1') ? '0.0.0.0' : '127.0.0.1';
const server = app.listen(PORT, HOST, () => {
  console.log(`\n  Moon Safari → http://localhost:${PORT}`);
  if (LAN) {
    import('node:os').then((os) => {
      for (const ifs of Object.values(os.networkInterfaces())) for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) console.log(`  En tu celular → http://${i.address}:${PORT}`);
    });
  }
  console.log('  Panel admin → /admin\n');
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  ✗ El puerto ${PORT} ya está ocupado por otro programa.`);
    console.error(`    Revisa cuál con:  lsof -i :${PORT}`);
    console.error('    O usa otro puerto: cambia PORT en el archivo .env\n');
  } else console.error(e);
  process.exit(1);
});
