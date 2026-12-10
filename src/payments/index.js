// Integración con pasarelas de pago chilenas. Cada adaptador crea el pago y verifica el resultado
// consultando a la pasarela desde el servidor (nunca se confía en parámetros del navegador).
import crypto from 'node:crypto';

const PUBLIC = () => (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3560}`).replace(/\/$/, '');
const demoOn = () => process.env.PAYMENTS_DEMO === '1';

// ───────── Webpay Plus (Transbank REST v1.2) ─────────
const WEBPAY_INT = { host: 'https://webpay3gint.transbank.cl', code: '597055555532', key: '579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C' };
function webpayCfg() {
  if (process.env.WEBPAY_ENV === 'production') {
    if (!process.env.WEBPAY_COMMERCE_CODE || !process.env.WEBPAY_API_KEY) return null;
    return { host: 'https://webpay3g.transbank.cl', code: process.env.WEBPAY_COMMERCE_CODE, key: process.env.WEBPAY_API_KEY };
  }
  return { ...WEBPAY_INT, code: process.env.WEBPAY_COMMERCE_CODE || WEBPAY_INT.code, key: process.env.WEBPAY_API_KEY || WEBPAY_INT.key };
}
async function webpayReq(method, path, body) {
  const c = webpayCfg();
  const r = await fetch(`${c.host}/rswebpaytransaction/api/webpay/v1.2/transactions${path}`, {
    method,
    headers: { 'Tbk-Api-Key-Id': c.code, 'Tbk-Api-Key-Secret': c.key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Webpay ${r.status}: ${data.error_message || 'error'}`);
  return data;
}

// ───────── Flow ─────────
function flowCfg() {
  if (!process.env.FLOW_API_KEY || !process.env.FLOW_SECRET_KEY) return null;
  return { base: process.env.FLOW_ENV === 'production' ? 'https://www.flow.cl/api' : 'https://sandbox.flow.cl/api', key: process.env.FLOW_API_KEY, secret: process.env.FLOW_SECRET_KEY };
}
function flowSign(params, secret) {
  const str = Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('');
  return crypto.createHmac('sha256', secret).update(str).digest('hex');
}
async function flowReq(method, path, params) {
  const c = flowCfg();
  const p = { apiKey: c.key, ...params };
  p.s = flowSign(p, c.secret);
  const qs = new URLSearchParams(p).toString();
  const r = method === 'GET'
    ? await fetch(`${c.base}${path}?${qs}`)
    : await fetch(`${c.base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Flow ${r.status}: ${data.message || 'error'}`);
  return data;
}

// ───────── Mercado Pago (Checkout Pro) ─────────
const mpToken = () => process.env.MP_ACCESS_TOKEN || null;
async function mpReq(method, path, body) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${mpToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${data.message || 'error'}`);
  return data;
}

/** Estado de cada pasarela según credenciales (se muestra en el panel). */
export function gatewayStatus() {
  return {
    webpay: { configured: !!webpayCfg(), mode: process.env.WEBPAY_ENV === 'production' ? 'producción' : 'integración (pruebas Transbank)' },
    flow: { configured: !!flowCfg(), mode: flowCfg() ? (process.env.FLOW_ENV === 'production' ? 'producción' : 'sandbox') : 'sin credenciales' },
    mercadopago: { configured: !!mpToken(), mode: mpToken() ? (mpToken().startsWith('TEST-') ? 'pruebas' : 'producción') : 'sin credenciales' },
    transfer: { configured: true, mode: 'manual' },
    demo: demoOn(),
  };
}

/**
 * Inicia el pago. Devuelve qué debe hacer el navegador:
 *  { type: 'redirect', url } · { type: 'post', url, fields } · { type: 'transfer' } · { type: 'demo', url }
 */
export async function startPayment(order, accessToken) {
  const base = PUBLIC();
  const back = (extra = '') => `${base}/api/payments/${order.payment.method}/return?code=${order.code}${extra}`;
  const demo = () => ({ type: 'demo', url: `/pago-demo/${order.code}?t=${accessToken}` });

  switch (order.payment.method) {
    case 'transfer':
      return { type: 'transfer' };

    case 'webpay': {
      if (!webpayCfg()) { if (demoOn()) return demo(); throw new Error('Webpay no está configurado.'); }
      const buy_order = `${order.code}-${Date.now().toString(36)}`.slice(0, 26);
      const r = await webpayReq('POST', '', { buy_order, session_id: order.code, amount: order.total, return_url: back() });
      return { type: 'post', url: r.url, fields: { token_ws: r.token }, ref: r.token };
    }

    case 'flow': {
      if (!flowCfg()) { if (demoOn()) return demo(); throw new Error('Flow no está configurado.'); }
      const r = await flowReq('POST', '/payment/create', {
        commerceOrder: `${order.code}-${Date.now().toString(36)}`, subject: `Pedido ${order.code} · Moon Safari`, currency: 'CLP',
        amount: order.total, email: order.customer.email,
        urlConfirmation: `${base}/api/payments/flow/confirm`, urlReturn: back(),
        optional: JSON.stringify({ code: order.code }),
      });
      return { type: 'redirect', url: `${r.url}?token=${r.token}`, ref: r.token };
    }

    case 'mercadopago': {
      if (!mpToken()) { if (demoOn()) return demo(); throw new Error('Mercado Pago no está configurado.'); }
      const isLocal = /localhost|127\.0\.0\.1/.test(base);
      const pref = await mpReq('POST', '/checkout/preferences', {
        items: order.items.map((i) => ({ id: i.id, title: `${i.name} · ${i.color}`, quantity: i.qty, unit_price: i.price, currency_id: 'CLP' }))
          .concat(order.discount ? [{ id: 'dcto', title: 'Descuento', quantity: 1, unit_price: -order.discount, currency_id: 'CLP' }] : [])
          .concat(order.shipping.cost ? [{ id: 'envio', title: order.shipping.label, quantity: 1, unit_price: order.shipping.cost, currency_id: 'CLP' }] : []),
        payer: { name: order.customer.name, email: order.customer.email },
        external_reference: order.code,
        back_urls: { success: back(), pending: back(), failure: back() },
        ...(isLocal ? {} : { auto_return: 'approved', notification_url: `${base}/api/payments/mercadopago/webhook` }),
        statement_descriptor: 'MOON SAFARI',
      });
      const url = mpToken().startsWith('TEST-') ? pref.sandbox_init_point : pref.init_point;
      return { type: 'redirect', url, ref: pref.id };
    }
    default:
      throw new Error('Medio de pago no válido.');
  }
}

/** Consulta a la pasarela y devuelve { code, approved, ref, detail } o null. */
export async function verifyWebpay(token) {
  const r = await webpayReq('PUT', `/${token}`);
  return { code: r.session_id, approved: r.response_code === 0 && r.status === 'AUTHORIZED', ref: `${r.buy_order} · aut. ${r.authorization_code || '-'}`, detail: r.status, amount: Number(r.amount) };
}
export async function verifyFlow(token) {
  const r = await flowReq('GET', '/payment/getStatus', { token });
  let code = null;
  try { code = JSON.parse(r.optional || '{}').code; } catch { /* sin datos opcionales */ }
  if (!code && r.commerceOrder) code = String(r.commerceOrder).split('-')[0];
  // Flow: 1 pendiente, 2 pagada, 3 rechazada, 4 anulada
  return { code, approved: Number(r.status) === 2, pending: Number(r.status) === 1, ref: `flowOrder ${r.flowOrder}`, detail: String(r.status), amount: Number(r.amount) };
}
export async function verifyMercadoPago({ paymentId, code }) {
  let p = null;
  if (paymentId) p = await mpReq('GET', `/v1/payments/${encodeURIComponent(paymentId)}`);
  else if (code) {
    const s = await mpReq('GET', `/v1/payments/search?external_reference=${encodeURIComponent(code)}&sort=date_created&criteria=desc`);
    p = s.results?.[0] || null;
  }
  if (!p) return null;
  return { code: p.external_reference, approved: p.status === 'approved', pending: ['pending', 'in_process'].includes(p.status), ref: `pago ${p.id}`, detail: p.status, amount: Number(p.transaction_amount) };
}
