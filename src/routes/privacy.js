import { Router } from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import * as store from '../lib/store.js';
import { validate, rightsSchema } from '../lib/validate.js';
import { hashIp } from '../lib/auth.js';
import { sendMail } from '../lib/mail.js';

const r = Router();

r.post('/rights', rateLimit({ windowMs: 60 * 60e3, limit: 5, message: { error: 'Demasiadas solicitudes. Intenta más tarde.' } }), validate(rightsSchema), (req, res) => {
  const v = req.valid;
  const ticket = `DER-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  store.mutate((d) => {
    d.rights.unshift({ ticket, name: v.name, email: v.email, type: v.type, detail: v.detail, status: 'recibida', createdAt: new Date().toISOString(), ip: hashIp(req.ip), consentVersion: 'privacidad-v1' });
  });
  sendMail({ to: process.env.MAIL_ADMIN, subject: `Solicitud de derechos ${ticket}`, html: `<p>${v.type} · ${v.email}</p>` });
  res.status(201).json({ ticket });
});

export default r;
