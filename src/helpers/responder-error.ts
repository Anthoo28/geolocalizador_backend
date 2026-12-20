import { Response } from 'express';
import mongoose from 'mongoose';

// Datos inválidos del cliente -> 400; cualquier otro fallo -> 500 sin exponer detalles internos
export const responderError = (res: Response, error: unknown, mensaje: string): void => {
  if (error instanceof mongoose.Error.ValidationError) {
    const detalle = Object.values(error.errors).map((e) => e.message).join('. ');
    res.status(400).json({ mensaje: `${mensaje}: ${detalle}` });
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    res.status(400).json({ mensaje: `${mensaje}: el valor de "${error.path}" no es válido` });
    return;
  }

  console.error(mensaje, error);
  res.status(500).json({ mensaje });
};
