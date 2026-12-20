import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { obtenerClaveJWT } from '../config/jwt.js';
import Usuario from '../models/usuario.js';

interface IPayload {
  id: string;
  rol: string;
  iat: number;
  exp: number;
}

export const validarJWT = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const token = req.header('Authorization')?.replace('Bearer ', '') || req.header('x-token');

  if (!token) {
    res.status(401).json({ mensaje: 'Acceso denegado. No se proporcionó un token válido.' });
    return;
  }

  let payload: IPayload;
  try {
    payload = jwt.verify(token, obtenerClaveJWT()) as IPayload;
  } catch (error) {
    res.status(401).json({ mensaje: 'Token no válido o expirado' });
    return;
  }

  try {
    // Se consulta la BD para que una baja o un cambio de rol se apliquen al instante,
    // sin esperar a que expire el token
    const usuario = await Usuario.findById(payload.id).select('rol estado sesionesDesde');
    if (!usuario || !usuario.estado) {
      res.status(401).json({ mensaje: 'El usuario no existe o fue dado de baja' });
      return;
    }

    // Al cambiar la contraseña se cierran las sesiones abiertas con la anterior
    if (usuario.sesionesDesde && payload.iat * 1000 < usuario.sesionesDesde.getTime()) {
      res.status(401).json({ mensaje: 'La contraseña cambió. Inicia sesión nuevamente' });
      return;
    }

    req.usuario = { id: usuario.id, rol: usuario.rol };
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al verificar la sesión' });
    return;
  }

  next();
};