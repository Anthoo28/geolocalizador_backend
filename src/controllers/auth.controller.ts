import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { obtenerClaveJWT } from '../config/jwt.js';
import { responderError } from '../helpers/responder-error.js';
import Usuario from '../models/usuario.js';
import { obtenerPermisos } from '../services/permisos.js';

const datosDeSesion = async (usuario: InstanceType<typeof Usuario>) => ({
  id: usuario._id,
  nombre: usuario.nombre,
  apellido: usuario.apellido,
  email: usuario.email,
  rol: usuario.rol,
  permisos: await obtenerPermisos(usuario.rol),
});

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      res.status(400).json({ mensaje: 'El correo y la contraseña son obligatorios' });
      return;
    }

    // 1. Verificar si el usuario existe
    const usuario = await Usuario.findOne({ email });
    if (!usuario) {
      res.status(400).json({ mensaje: 'Usuario o contraseña incorrectos' });
      return;
    }

    // 2. Verificar si el usuario está activo
    if (!usuario.estado) {
      res.status(403).json({ mensaje: 'El usuario se encuentra inactivo' });
      return;
    }

    // 3. Validar la contraseña
    const passwordValido = bcrypt.compareSync(password, usuario.password);
    if (!passwordValido) {
      res.status(400).json({ mensaje: 'Usuario o contraseña incorrectos' });
      return;
    }

    // 4. Generar el JWT
    const token = jwt.sign(
      { id: usuario._id, rol: usuario.rol },
      obtenerClaveJWT(),
      { expiresIn: '8h' }
    );

    res.json({
      mensaje: 'Inicio de sesión exitoso',
      usuario: await datosDeSesion(usuario),
      token,
    });
  } catch (error) {
    responderError(res, error, 'Error al iniciar sesión');
  }
};

// Datos y permisos vigentes del usuario con sesión iniciada
export const obtenerPerfil = async (req: Request, res: Response): Promise<void> => {
  const usuario = await Usuario.findById(req.usuario!.id);
  if (!usuario) {
    res.status(404).json({ mensaje: 'Usuario no encontrado' });
    return;
  }
  res.json({ data: await datosDeSesion(usuario) });
};
