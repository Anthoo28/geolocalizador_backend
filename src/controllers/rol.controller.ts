import { Request, Response } from 'express';
import { PERMISOS_CONFIGURABLES, REQUIEREN_CONSULTAR, type PermisoConfigurable } from '../config/permisos.js';
import { responderError } from '../helpers/responder-error.js';
import RolModel from '../models/rol.js';
import { ROLES, type Rol } from '../models/usuario.js';
import { obtenerPermisos } from '../services/permisos.js';

export const obtenerRoles = async (_req: Request, res: Response): Promise<void> => {
  const data = await Promise.all(
    ROLES.map(async (nombre) => ({ nombre, permisos: await obtenerPermisos(nombre) }))
  );
  res.json({ data });
};

export const actualizarPermisos = async (req: Request, res: Response): Promise<void> => {
  try {
    const nombre = req.params.nombre as Rol;
    const permisos: unknown = req.body?.permisos;

    if (!ROLES.includes(nombre)) {
      res.status(404).json({ mensaje: 'El rol no existe' });
      return;
    }

    if (!Array.isArray(permisos) || permisos.some((p) => !PERMISOS_CONFIGURABLES.includes(p))) {
      res.status(400).json({ mensaje: 'La lista de permisos no es válida' });
      return;
    }

    const unicos = [...new Set(permisos)] as PermisoConfigurable[];
    if (!unicos.includes('incidencias.consultar') && unicos.some((p) => REQUIEREN_CONSULTAR.includes(p))) {
      res.status(400).json({
        mensaje: 'Para registrar, editar, cambiar estados o generar reportes, el rol debe poder consultar incidencias',
      });
      return;
    }

    await RolModel.updateOne({ nombre }, { $set: { permisos: unicos } }, { upsert: true, runValidators: true });
    res.json({ mensaje: 'Permisos actualizados correctamente', data: { nombre, permisos: await obtenerPermisos(nombre) } });
  } catch (error) {
    responderError(res, error, 'Error al actualizar los permisos');
  }
};
