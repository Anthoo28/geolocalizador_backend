import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import Usuario from '../models/usuario.js';
import { responderError } from '../helpers/responder-error.js';

const LONGITUD_MINIMA_PASSWORD = 8;
const MENSAJE_PASSWORD = `La contraseña debe tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres`;

const passwordValida = (password: unknown): password is string =>
  typeof password === 'string' && password.length >= LONGITUD_MINIMA_PASSWORD;

// 1. Listar todos los usuarios (con búsqueda opcional por nombre o email)
export const obtenerUsuarios = async (req: Request, res: Response): Promise<void> => {
  try {
    const { busqueda, rol, estado } = req.query;
    const filtro: Record<string, any> = {};

    if (rol) filtro.rol = rol;
    if (estado !== undefined) filtro.estado = estado === 'true';

    if (busqueda) {
      filtro.$or = [
        { nombre: { $regex: busqueda, $options: 'i' } },
        { apellido: { $regex: busqueda, $options: 'i' } },
        { email: { $regex: busqueda, $options: 'i' } },
      ];
    }

    const usuarios = await Usuario.find(filtro)
      .select('-password') // Excluye la contraseña de la respuesta
      .sort({ createdAt: -1 });

    res.json({ total: usuarios.length, data: usuarios });
  } catch (error) {
    responderError(res, error, 'Error al obtener usuarios');
  }
};

// 2. Obtener un usuario por ID
export const obtenerUsuarioPorId = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const usuario = await Usuario.findById(id).select('-password');

    if (!usuario) {
      res.status(404).json({ mensaje: 'Usuario no encontrado' });
      return;
    }

    res.json({ data: usuario });
  } catch (error) {
    responderError(res, error, 'Error al obtener el usuario');
  }
};

// 3. Crear un nuevo usuario (Operador o Administrador)
export const crearUsuario = async (req: Request, res: Response): Promise<void> => {
  try {
    const { nombre, apellido, email, password, rol = 'OPERADOR' } = req.body;

    if (!nombre || !apellido || !email || !password) {
      res.status(400).json({ mensaje: 'Todos los campos obligatorios deben ser completados' });
      return;
    }

    if (!passwordValida(password)) {
      res.status(400).json({ mensaje: MENSAJE_PASSWORD });
      return;
    }

    // Validar si el correo ya existe
    const existeEmail = await Usuario.findOne({ email });
    if (existeEmail) {
      res.status(400).json({ mensaje: 'El correo electrónico ya está registrado' });
      return;
    }

    // Hashear contraseña
    const salt = bcrypt.genSaltSync(10);
    const passwordHasheado = bcrypt.hashSync(password, salt);

    const nuevoUsuario = new Usuario({
      nombre,
      apellido,
      email,
      password: passwordHasheado,
      rol,
      estado: true,
    });

    await nuevoUsuario.save();

    const usuarioRespuesta = nuevoUsuario.toObject();
    delete (usuarioRespuesta as any).password;

    res.status(201).json({ mensaje: 'Usuario creado exitosamente', data: usuarioRespuesta });
  } catch (error) {
    responderError(res, error, 'Error al crear el usuario');
  }
};

// 4. Actualizar datos de un usuario
export const actualizarUsuario = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { nombre, apellido, email, password, rol } = req.body;

    // Evita que un administrador se quite el acceso a sí mismo
    if (id === req.usuario?.id && rol !== undefined && rol !== req.usuario?.rol) {
      res.status(400).json({ mensaje: 'No puedes cambiar tu propio rol' });
      return;
    }

    // El estado se cambia solo con PATCH /:id/estado
    const datosActualizar: Record<string, any> = {};
    if (nombre !== undefined) datosActualizar.nombre = nombre;
    if (apellido !== undefined) datosActualizar.apellido = apellido;
    if (rol !== undefined) datosActualizar.rol = rol;

    if (email !== undefined) {
      const existeEmail = await Usuario.findOne({ email, _id: { $ne: id } });
      if (existeEmail) {
        res.status(400).json({ mensaje: 'El correo electrónico ya está registrado' });
        return;
      }
      datosActualizar.email = email;
    }

    // Si se envía contraseña nueva, se hashea
    if (password) {
      if (!passwordValida(password)) {
        res.status(400).json({ mensaje: MENSAJE_PASSWORD });
        return;
      }
      datosActualizar.password = bcrypt.hashSync(password, 10);
    }

    const usuarioActualizado = await Usuario.findByIdAndUpdate(
      id,
      { $set: datosActualizar },
      { new: true, runValidators: true }
    ).select('-password');

    if (!usuarioActualizado) {
      res.status(404).json({ mensaje: 'Usuario no encontrado' });
      return;
    }

    res.json({ mensaje: 'Usuario actualizado correctamente', data: usuarioActualizado });
  } catch (error) {
    responderError(res, error, 'Error al actualizar el usuario');
  }
};

// 5. Cambiar el estado (Activar / Desactivar)
export const cambiarEstadoUsuario = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { estado } = req.body;

    if (typeof estado !== 'boolean') {
      res.status(400).json({ mensaje: 'El valor de estado debe ser un booleano (true/false)' });
      return;
    }

    if (id === req.usuario?.id && !estado) {
      res.status(400).json({ mensaje: 'No puedes darte de baja a ti mismo' });
      return;
    }

    const usuario = await Usuario.findByIdAndUpdate(
      id,
      { $set: { estado } },
      { new: true }
    ).select('-password');

    if (!usuario) {
      res.status(404).json({ mensaje: 'Usuario no encontrado' });
      return;
    }

    res.json({ mensaje: `Usuario ${estado ? 'activado' : 'desactivado'} correctamente`, data: usuario });
  } catch (error) {
    responderError(res, error, 'Error al cambiar estado del usuario');
  }
};