import { Request, Response, NextFunction } from 'express';
import type { Permiso } from '../config/permisos.js';
import { obtenerPermisos } from '../services/permisos.js';

// Debe usarse después de validarJWT
export const requierePermiso = (permiso: Permiso) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.usuario) {
      res.status(500).json({ mensaje: 'Se requiere verificar el token primero' });
      return;
    }

    req.usuario.permisos = await obtenerPermisos(req.usuario.rol);

    if (!req.usuario.permisos.includes(permiso)) {
      res.status(403).json({ mensaje: 'Acceso denegado: tu rol no tiene permiso para esta acción' });
      return;
    }

    next();
  };
