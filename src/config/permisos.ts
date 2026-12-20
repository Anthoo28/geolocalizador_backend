import type { Rol } from '../models/usuario.js';

// Permisos que el administrador puede activar o desactivar por rol (RF-14)
export const PERMISOS_CONFIGURABLES = [
  'incidencias.consultar',
  'incidencias.registrar',
  'incidencias.editar',
  'incidencias.estado',
  'dashboard.ver',
  'reportes.generar',
] as const;

// Exclusivo del administrador: no se puede quitar ni ceder, para no perder el control del sistema
export const PERMISO_ADMINISTRAR = 'usuarios.gestionar';

export type PermisoConfigurable = typeof PERMISOS_CONFIGURABLES[number];
export type Permiso = PermisoConfigurable | typeof PERMISO_ADMINISTRAR;

// Valores iniciales según los actores definidos en los requerimientos RF-01 a RF-14
export const PERMISOS_INICIALES: Record<Rol, PermisoConfigurable[]> = {
  ADMINISTRADOR: ['incidencias.consultar', 'dashboard.ver', 'reportes.generar'],
  OPERADOR: [...PERMISOS_CONFIGURABLES],
};

// Estas funciones trabajan sobre el listado de incidencias, así que no sirven sin poder consultarlas
export const REQUIEREN_CONSULTAR: PermisoConfigurable[] = [
  'incidencias.registrar',
  'incidencias.editar',
  'incidencias.estado',
  'reportes.generar',
];
