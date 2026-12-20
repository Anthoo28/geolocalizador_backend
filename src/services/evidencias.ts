import mongoose, { Types } from 'mongoose';
import type { IEvidencia } from '../models/incidencia.js';

// Las evidencias se guardan en MongoDB (GridFS): el disco de Render se borra en cada despliegue
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'evidencias' });

export const MAXIMO_ARCHIVOS = 5;

const FIRMAS: { tipo: string; coincide: (b: Buffer) => boolean }[] = [
  { tipo: 'image/jpeg', coincide: (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  { tipo: 'image/png', coincide: (b) => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  { tipo: 'image/webp', coincide: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { tipo: 'application/pdf', coincide: (b) => b.toString('latin1', 0, 5) === '%PDF-' },
];

// Se revisa el contenido real: la extensión y el tipo declarado se pueden falsear
export const detectarTipo = (contenido: Buffer): string | null =>
  FIRMAS.find((f) => f.coincide(contenido))?.tipo ?? null;

export const guardarEvidencias = async (archivos: Express.Multer.File[]): Promise<IEvidencia[]> => {
  const guardadas: IEvidencia[] = [];
  try {
    for (const archivo of archivos) {
      const nombre = Buffer.from(archivo.originalname, 'latin1').toString('utf8');
      const tipo = detectarTipo(archivo.buffer)!;
      const flujo = bucket().openUploadStream(nombre, { metadata: { tipo } });
      await new Promise<void>((resolve, reject) => {
        flujo.once('finish', () => resolve());
        flujo.once('error', reject);
        flujo.end(archivo.buffer);
      });
      guardadas.push({ archivo: flujo.id as Types.ObjectId, nombre, tipo, tamano: archivo.size });
    }
    return guardadas;
  } catch (error) {
    await eliminarEvidencias(guardadas);
    throw error;
  }
};

export const eliminarEvidencias = async (evidencias: IEvidencia[]): Promise<void> => {
  await Promise.allSettled(evidencias.map((e) => bucket().delete(e.archivo)));
};

export const abrirEvidencia = (id: Types.ObjectId) => bucket().openDownloadStream(id);
