import type { Permiso } from '../config/permisos.js';
import type { Rol } from '../models/usuario.js';

declare global {
  namespace Express {
    interface Request {
      usuario?: {
        id: string;
        rol: Rol;
        permisos?: Permiso[]; // Lo completa requierePermiso
      };
    }
  }
}
