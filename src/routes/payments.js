// Retornos y notificaciones de las pasarelas. Estas rutas no exigen el header anti-CSRF
// porque las invoca la pasarela o el navegador al volver; el resultado siempre se verifica
// consultando directamente a la pasarela.
import { Router } from 'express';
import { findOrder, checkToken, markPaid, markFailed } from '../lib/orders.js';
import { verifyWebpay, verifyFlow, verifyMercadoPago, gatewayStatus } from '../payments/index.js';

const r = Router();
const backTo = (res, code, flag = '') => {
  const o = findOrder(code);
  if (!o) return res.redirect('/');
  res.redirect(`/pedido/${o.code}?t=${o.token}${flag ? `&pago=${flag}` : ''}`);
};

// Webpay: vuelve por GET o POST con token_ws (pago procesado) o TBK_TOKEN (abortado).
async function webpayReturn(req, res) {
  const p = { ...req.query, ...req.body };
  const code = String(p.code || '');
  try {
    if (p.token_ws && !p.TBK_TOKEN) {
      const v = await verifyWebpay(String(p.token_ws));
      const target = v.code || code;
      if (v.approved) { markPaid(target, { ref: v.ref, amount: v.amount, method: 'webpay' }); return backTo(res, target, 'ok'); }
      markFailed(target, `Webpay ${v.detail}`); return backTo(res, target, 'rechazado');
    }
    markFailed(code, 'Pago anulado en Webpay');
    return backTo(res, code, 'anulado');
  } catch (e) {
    console.error('[webpay]', e.message);
    return backTo(res, code, 'error');
  }
}
r.get('/webpay/return', webpayReturn);
r.post('/webpay/return', webpayReturn);

// Flow: confirmación servidor a servidor + retorno del navegador (ambos con token).
r.post('/flow/confirm', async (req, res) => {
  try {
    const v = await verifyFlow(String(req.body.token || ''));
    if (v.approved) markPaid(v.code, { ref: v.ref, amount: v.amount, method: 'flow' });
    else if (!v.pending) markFailed(v.code, `Flow estado ${v.detail}`);
  } catch (e) { console.error('[flow]', e.message); }
  res.status(200).send('OK');
});
async function flowReturn(req, res) {
  const token = String(req.body?.token || req.query.token || '');
  const code = String(req.query.code || '');
  try {
    const v = await verifyFlow(token);
    if (v.approved) { markPaid(v.code || code, { ref: v.ref, amount: v.amount, method: 'flow' }); return backTo(res, v.code || code, 'ok'); }
    if (v.pending) return backTo(res, v.code || code, 'pendiente');
    markFailed(v.code || code, `Flow estado ${v.detail}`); return backTo(res, v.code || code, 'rechazado');
  } catch (e) { console.error('[flow]', e.message); return backTo(res, code, 'error'); }
}
r.get('/flow/return', flowReturn);
r.post('/flow/return', flowReturn);

// Mercado Pago: retorno del navegador + webhook.
r.get('/mercadopago/return', async (req, res) => {
  const code = String(req.query.code || '');
  try {
    const v = await verifyMercadoPago({ paymentId: req.query.payment_id || req.query.collection_id, code });
    if (v?.approved) { markPaid(v.code || code, { ref: v.ref, amount: v.amount, method: 'mercadopago' }); return backTo(res, code, 'ok'); }
    if (v && !v.pending) markFailed(code, `Mercado Pago ${v.detail}`);
    return backTo(res, code, v?.pending ? 'pendiente' : 'rechazado');
  } catch (e) { console.error('[mercadopago]', e.message); return backTo(res, code, 'error'); }
});
r.post('/mercadopago/webhook', async (req, res) => {
  res.status(200).send('OK');
  const type = req.query.type || req.query.topic || req.body?.type;
  const id = req.query['data.id'] || req.query.id || req.body?.data?.id;
  if (type !== 'payment' || !id) return;
  try {
    const v = await verifyMercadoPago({ paymentId: id });
    if (v?.approved) markPaid(v.code, { ref: v.ref, amount: v.amount, method: 'mercadopago' });
  } catch (e) { console.error('[mercadopago webhook]', e.message); }
});

// Simulador (solo con PAYMENTS_DEMO=1 y pasarela sin credenciales).
r.post('/demo/:code', (req, res) => {
  if (!gatewayStatus().demo) return res.status(403).json({ error: 'Modo demostración desactivado.' });
  if (req.get('X-Requested-With') !== 'XMLHttpRequest') return res.status(403).json({ error: 'Solicitud no permitida.' });
  const o = findOrder(req.params.code);
  if (!checkToken(o, req.body?.t)) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (o.payment.method === 'transfer' || gatewayStatus()[o.payment.method]?.configured) return res.status(403).json({ error: 'Este pedido usa una pasarela real.' });
  if (req.body.approve === true) markPaid(o.code, { ref: 'SIMULADO', amount: o.total, method: `${o.payment.method} (simulado)` });
  else markFailed(o.code, 'Simulación rechazada');
  res.json({ ok: true });
});

export default r;
