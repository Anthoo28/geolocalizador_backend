import { PERMISO_ADMINISTRAR, PERMISOS_INICIALES, type Permiso } from '../config/permisos.js';
import RolModel from '../models/rol.js';
import type { Rol } from '../models/usuario.js';

// Si el administrador aún no configuró el rol, se usan los permisos iniciales
export const obtenerPermisos = async (rol: Rol): Promise<Permiso[]> => {
  const configurado = await RolModel.findOne({ nombre: rol }).lean();
  const permisos: Permiso[] = [...(configurado?.permisos ?? PERMISOS_INICIALES[rol] ?? [])];
  if (rol === 'ADMINISTRADOR') permisos.push(PERMISO_ADMINISTRAR);
  return permisos;
};
