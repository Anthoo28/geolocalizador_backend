import { Schema, model } from 'mongoose';
import { PERMISOS_CONFIGURABLES, type PermisoConfigurable } from '../config/permisos.js';
import { ROLES, type Rol } from './usuario.js';

export interface IRol {
  nombre: Rol;
  permisos: PermisoConfigurable[];
}

const RolSchema = new Schema<IRol>(
  {
    nombre: { type: String, required: true, unique: true, enum: ROLES },
    permisos: [{ type: String, enum: PERMISOS_CONFIGURABLES }],
  },
  { timestamps: true }
);

export default model<IRol>('Rol', RolSchema, 'roles');
