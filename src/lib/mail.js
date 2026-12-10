import nodemailer from 'nodemailer';

let transport = null;
if (process.env.SMTP_HOST) {
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clp = (n) => '$' + Math.round(n).toLocaleString('es-CL');

function layout(title, body) {
  return `<div style="background:#f5f5f7;padding:32px 12px;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1d1d1f">
  <div style="max-width:560px;margin:auto;background:#fff;border-radius:18px;overflow:hidden">
    <div style="background:#000;color:#fff;text-align:center;padding:28px;letter-spacing:.5em;font-family:Georgia,serif;font-size:20px">MOON SAFARI</div>
    <div style="padding:32px"><h1 style="font-size:24px;margin:0 0 16px">${esc(title)}</h1>${body}</div>
    <div style="padding:20px 32px;color:#86868b;font-size:12px;border-top:1px solid #eee">Stay Wild. Love Deeply.</div>
  </div></div>`;
}

export function orderEmail(order, url, intro) {
  const rows = order.items.map((i) => `<tr><td style="padding:6px 0">${esc(i.name)} · ${esc(i.color)} × ${i.qty}</td><td align="right">${clp(i.total)}</td></tr>`).join('');
  return layout(`Pedido ${order.code}`, `<p>${esc(intro)}</p>
    <table width="100%" style="font-size:14px;border-collapse:collapse">${rows}
    ${order.discount ? `<tr><td>Descuento</td><td align="right">−${clp(order.discount)}</td></tr>` : ''}
    <tr><td>${esc(order.shipping.label)}</td><td align="right">${order.shipping.cost ? clp(order.shipping.cost) : 'Gratis'}</td></tr>
    <tr><td style="padding-top:10px;font-weight:600">Total</td><td align="right" style="font-weight:600">${clp(order.total)}</td></tr></table>
    ${order.shipping.tracking ? `<p>Seguimiento ${esc(order.shipping.carrier || '')}: <b>${esc(order.shipping.tracking)}</b></p>` : ''}
    <p style="margin-top:24px"><a href="${esc(url)}" style="background:#000;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">Ver mi pedido</a></p>`);
}

export async function sendMail({ to, subject, html }) {
  if (!to) return;
  if (!transport) { console.log(`[correo · sin SMTP] Para: ${to} · ${subject}`); return; }
  try {
    await transport.sendMail({ from: process.env.MAIL_FROM || 'Moon Safari <no-reply@moonsafari.cl>', to, subject, html });
  } catch (e) { console.error('[correo] error', e.message); }
}
