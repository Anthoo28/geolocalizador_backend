import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { detectarTipo } from '../services/evidencias.js';

const MAXIMO_ARCHIVOS = 5;
const MAXIMO_MB = 5;

const recibir = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAXIMO_MB * 1024 * 1024, files: MAXIMO_ARCHIVOS },
}).array('evidencias', MAXIMO_ARCHIVOS);

export const recibirEvidencias = (req: Request, res: Response, next: NextFunction): void => {
  recibir(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      const mensaje =
        error.code === 'LIMIT_FILE_SIZE'
          ? `Cada evidencia puede pesar como máximo ${MAXIMO_MB} MB`
          : `Se permiten como máximo ${MAXIMO_ARCHIVOS} evidencias`;
      res.status(400).json({ mensaje });
      return;
    }
    if (error) return next(error);

    const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (archivos.some((a) => !detectarTipo(a.buffer))) {
      res.status(400).json({ mensaje: 'Las evidencias deben ser imágenes (JPG, PNG, WEBP) o PDF' });
      return;
    }
    next();
  });
};
