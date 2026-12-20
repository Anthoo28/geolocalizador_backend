import { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const MINUTOS = 15;
const INTENTOS = 10;

// Solo cuenta los intentos fallidos, por combinación de correo y dirección IP
export const limitarLogin = rateLimit({
  windowMs: MINUTOS * 60 * 1000,
  limit: INTENTOS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) =>
    `${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: { mensaje: `Demasiados intentos fallidos. Espera ${MINUTOS} minutos e inténtalo nuevamente.` },
});
