import { Schema, model } from 'mongoose';

export const ROLES = ['ADMINISTRADOR', 'OPERADOR'] as const;
export type Rol = typeof ROLES[number];

const UsuarioSchema = new Schema({
  nombre: { type: String, required: true },
  apellido: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  rol: { 
    type: String, 
    enum: ROLES, 
    default: 'OPERADOR' 
  },
  estado: { type: Boolean, default: true },
  sesionesDesde: { type: Date } // Las sesiones anteriores a esta fecha dejan de ser válidas
}, { timestamps: true });

export default model('Usuario', UsuarioSchema);