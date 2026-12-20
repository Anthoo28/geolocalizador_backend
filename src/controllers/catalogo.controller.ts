import { Request, Response } from 'express';
import { responderError } from '../helpers/responder-error.js';
import Comisaria from '../models/comisaria.js';
import Incidencia from '../models/incidencia.js';
import Sector from '../models/sector.js';

const leerNombre = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '');

// Compara sin distinguir mayúsculas ni tildes ("Sector Centro" = "sector centro")
const SIN_DISTINCION = { locale: 'es', strength: 1 } as const;

// --- SECTORES ---
export const obtenerSectores = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({ data: await Sector.find().sort({ nombre: 1 }) });
  } catch (error) {
    responderError(res, error, 'Error al obtener sectores');
  }
};

export const guardarSector = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const nombre = leerNombre(req.body?.nombre);
    if (!nombre) {
      res.status(400).json({ mensaje: 'El nombre del sector es obligatorio' });
      return;
    }

    const repetido = await Sector.findOne({ nombre, ...(id && { _id: { $ne: id } }) }).collation(SIN_DISTINCION);
    if (repetido) {
      res.status(409).json({ mensaje: 'Ya existe un sector con ese nombre' });
      return;
    }

    const sector = id
      ? await Sector.findByIdAndUpdate(id, { $set: { nombre } }, { returnDocument: 'after', runValidators: true })
      : await Sector.create({ nombre });
    if (!sector) {
      res.status(404).json({ mensaje: 'Sector no encontrado' });
      return;
    }

    res.status(id ? 200 : 201).json({ mensaje: `Sector ${id ? 'actualizado' : 'creado'} correctamente`, data: sector });
  } catch (error) {
    responderError(res, error, 'Error al guardar el sector');
  }
};

export const eliminarSector = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const [conIncidencias, conComisarias] = await Promise.all([
      Incidencia.exists({ sector: id }),
      Comisaria.exists({ sector: id }),
    ]);
    if (conIncidencias || conComisarias) {
      res.status(409).json({
        mensaje: `No se puede eliminar: el sector tiene ${conIncidencias ? 'incidencias' : 'comisarías'} asociadas`,
      });
      return;
    }

    const eliminado = await Sector.findByIdAndDelete(id);
    if (!eliminado) {
      res.status(404).json({ mensaje: 'Sector no encontrado' });
      return;
    }
    res.json({ mensaje: 'Sector eliminado correctamente' });
  } catch (error) {
    responderError(res, error, 'Error al eliminar el sector');
  }
};

// --- COMISARÍAS ---
export const obtenerComisarias = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sectorId } = req.query;
    const comisarias = await Comisaria.find(sectorId ? { sector: String(sectorId) } : {})
      .populate('sector', 'nombre')
      .sort({ nombre: 1 });

    res.json({ data: comisarias });
  } catch (error) {
    responderError(res, error, 'Error al obtener comisarías');
  }
};

export const guardarComisaria = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const nombre = leerNombre(req.body?.nombre);
    const sector = req.body?.sector;
    if (!nombre || !sector) {
      res.status(400).json({ mensaje: 'El nombre y el sector de la comisaría son obligatorios' });
      return;
    }

    if (!(await Sector.exists({ _id: sector }))) {
      res.status(400).json({ mensaje: 'El sector seleccionado no existe' });
      return;
    }

    const repetida = await Comisaria.findOne({ nombre, ...(id && { _id: { $ne: id } }) }).collation(SIN_DISTINCION);
    if (repetida) {
      res.status(409).json({ mensaje: 'Ya existe una comisaría con ese nombre' });
      return;
    }

    const comisaria = id
      ? await Comisaria.findByIdAndUpdate(id, { $set: { nombre, sector } }, { returnDocument: 'after', runValidators: true })
      : await Comisaria.create({ nombre, sector });
    if (!comisaria) {
      res.status(404).json({ mensaje: 'Comisaría no encontrada' });
      return;
    }

    await comisaria.populate('sector', 'nombre');
    res.status(id ? 200 : 201).json({ mensaje: `Comisaría ${id ? 'actualizada' : 'creada'} correctamente`, data: comisaria });
  } catch (error) {
    responderError(res, error, 'Error al guardar la comisaría');
  }
};

export const eliminarComisaria = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    if (await Incidencia.exists({ comisaria: id })) {
      res.status(409).json({ mensaje: 'No se puede eliminar: la comisaría tiene incidencias asociadas' });
      return;
    }

    const eliminada = await Comisaria.findByIdAndDelete(id);
    if (!eliminada) {
      res.status(404).json({ mensaje: 'Comisaría no encontrada' });
      return;
    }
    res.json({ mensaje: 'Comisaría eliminada correctamente' });
  } catch (error) {
    responderError(res, error, 'Error al eliminar la comisaría');
  }
};
