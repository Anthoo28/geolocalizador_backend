import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { dentroDelCercado } from '../helpers/cobertura.js';
import { leerFecha } from '../helpers/fechas.js';
import { construirFiltro, FiltroInvalido } from '../helpers/filtro-incidencias.js';
import { responderError } from '../helpers/responder-error.js';
import Incidencia, { ESTADOS_EDITABLES, siguienteEstado, type IEvidencia } from '../models/incidencia.js';
import Usuario from '../models/usuario.js';
import { abrirEvidencia, eliminarEvidencias, guardarEvidencias, MAXIMO_ARCHIVOS } from '../services/evidencias.js';

const TOLERANCIA_RELOJ_MS = 60 * 1000;
const MENSAJE_DUPLICADA =
  'Ya existe una incidencia del mismo tipo, en la misma fecha, hora y ubicación';

const MENSAJE_NO_EDITABLE = 'La incidencia ya fue atendida o cerrada: sus datos no se pueden modificar';

const esClaveDuplicada = (error: any, campo: string): boolean =>
  error?.code === 11000 && !!error.keyPattern?.[campo];

const MAXIMO_INTENTOS_CODIGO = 50;

// INC-2026-00009 -> INC-2026-00010
const codigoSiguiente = (codigo: string): string => {
  const corte = codigo.lastIndexOf('-') + 1;
  return codigo.slice(0, corte) + String(Number(codigo.slice(corte)) + 1).padStart(5, '0');
};

// Código correlativo por año (ej: INC-2026-00001)
const generarCodigoIncidencia = async (): Promise<string> => {
  const prefijo = `INC-${new Date().getFullYear()}-`;
  const ultima = await Incidencia.findOne({ codigo: { $regex: `^${prefijo}\\d{5}$` } })
    .sort({ codigo: -1 })
    .select('codigo')
    .lean();
  return codigoSiguiente(ultima?.codigo ?? `${prefijo}00000`);
};

// Devuelve el mensaje de error, o null si la fecha es válida
const errorDeFecha = (fecha: Date | null): string | null => {
  if (!fecha) return 'La fecha y hora del incidente no son válidas';
  if (fecha.getTime() > Date.now() + TOLERANCIA_RELOJ_MS) return 'La fecha y hora no pueden ser futuras';
  return null;
};

const leerCoordenada = (valor: unknown): number =>
  valor === '' || valor === null || valor === undefined ? NaN : Number(Number(valor).toFixed(6));

const errorDeUbicacion = (lat: number, lng: number): string | null => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 'Debes seleccionar la ubicación en el mapa';
  if (!dentroDelCercado(lat, lng)) return 'La ubicación debe estar dentro del Cercado de Ica';
  return null;
};

// Las incidencias solo se asignan a operadores activos
const RESPONSABLE = { rol: 'OPERADOR', estado: true } as const;

const DETALLE = [
  { path: 'sector' },
  { path: 'comisaria' },
  { path: 'registradoPor', select: 'nombre apellido email' },
  { path: 'asignadoA', select: 'nombre apellido email' },
  { path: 'historialEstados.usuario', select: 'nombre apellido' },
];

// 1. Registrar una nueva incidencia (JSON o multipart con evidencias)
export const crearIncidencia = async (req: Request, res: Response): Promise<void> => {
  let evidencias: IEvidencia[] = [];
  try {
    const datos = req.body ?? {};
    const { titulo, tipoDelito, descripcion, prioridad } = datos;
    const estado = 'REGISTRADA'; // Toda incidencia empieza en este estado

    if (!String(titulo ?? '').trim() || !tipoDelito || !String(descripcion ?? '').trim() || !datos.fechaHora) {
      res.status(400).json({ mensaje: 'El tipo, el título, la descripción y la fecha y hora son obligatorios' });
      return;
    }

    if (datos.estado && datos.estado !== estado) {
      res.status(400).json({ mensaje: 'Una incidencia nueva solo puede tener el estado Registrada' });
      return;
    }

    const fechaHora = leerFecha(datos.fechaHora);
    const latitud = leerCoordenada(datos.latitud);
    const longitud = leerCoordenada(datos.longitud);
    const invalido = errorDeFecha(fechaHora) ?? errorDeUbicacion(latitud, longitud);
    if (invalido) {
      res.status(400).json({ mensaje: invalido });
      return;
    }

    const usuarioId = new Types.ObjectId(req.usuario!.id);
    const incidencia = new Incidencia({
      titulo,
      tipoDelito,
      descripcion,
      prioridad,
      estado,
      fechaHora: fechaHora!,
      direccion: datos.direccion,
      referencia: datos.referencia,
      sector: datos.sector || null,
      comisaria: datos.comisaria || null,
      registradoPor: usuarioId,
      historialEstados: [
        { estado, fecha: new Date(), usuario: usuarioId, comentario: 'Incidencia registrada en el sistema' },
      ],
      ubicacion: { type: 'Point', coordinates: [longitud, latitud] },
      codigo: await generarCodigoIncidencia(),
    });

    // Se valida todo antes de subir archivos, para no dejar datos a medias
    await incidencia.validate();
    const minuto = new Date(Math.floor(fechaHora!.getTime() / 60000) * 60000);
    const duplicada = await Incidencia.exists({
      tipoDelito,
      fechaHora: { $gte: minuto, $lt: new Date(minuto.getTime() + 60000) },
      'ubicacion.coordinates': [longitud, latitud],
    });
    if (duplicada) {
      res.status(409).json({ mensaje: MENSAJE_DUPLICADA });
      return;
    }

    evidencias = await guardarEvidencias((req.files as Express.Multer.File[] | undefined) ?? []);
    incidencia.set('evidencias', evidencias);

    // Varios registros simultáneos pueden obtener el mismo correlativo: cada uno prueba el siguiente
    for (let intento = 1; ; intento++) {
      try {
        await incidencia.save();
        break;
      } catch (error) {
        if (!esClaveDuplicada(error, 'codigo') || intento === MAXIMO_INTENTOS_CODIGO) throw error;
        incidencia.codigo = codigoSiguiente(incidencia.codigo);
      }
    }

    res.status(201).json({ mensaje: 'Incidencia registrada correctamente', data: incidencia });
  } catch (error) {
    await eliminarEvidencias(evidencias);
    if (esClaveDuplicada(error, 'huella')) {
      res.status(409).json({ mensaje: MENSAJE_DUPLICADA });
      return;
    }
    responderError(res, error, 'Error al registrar la incidencia');
  }
};

// 2. Listado con filtros y búsqueda (consulta, mapa y reportes)
export const obtenerIncidencias = async (req: Request, res: Response): Promise<void> => {
  try {
    const incidencias = await Incidencia.find(construirFiltro(req.query))
      .populate('sector', 'nombre')
      .populate('comisaria', 'nombre')
      .populate('registradoPor', 'nombre apellido email')
      .populate('asignadoA', 'nombre apellido email')
      .sort({ fechaHora: -1 });

    res.json({ total: incidencias.length, data: incidencias });
  } catch (error) {
    if (error instanceof FiltroInvalido) {
      res.status(400).json({ mensaje: error.message });
      return;
    }
    responderError(res, error, 'Error al obtener las incidencias');
  }
};

// 3. Detalle de una incidencia, con su historial
export const obtenerIncidenciaPorId = async (req: Request, res: Response): Promise<void> => {
  try {
    const incidencia = await Incidencia.findById(req.params.id).populate(DETALLE);

    if (!incidencia) {
      res.status(404).json({ mensaje: 'Incidencia no encontrada' });
      return;
    }

    res.json({ data: incidencia });
  } catch (error) {
    responderError(res, error, 'Error al obtener el detalle de la incidencia');
  }
};

// 4. Buscar incidencias cercanas por coordenada y radio
export const obtenerCercanas = async (req: Request, res: Response): Promise<void> => {
  try {
    const { lat, lng, radioMetros = 3000 } = req.query;

    if (![lat, lng, radioMetros].every((v) => v !== '' && Number.isFinite(Number(v)))) {
      res.status(400).json({ mensaje: 'Coordenadas lat y lng requeridas' });
      return;
    }

    const cercanas = await Incidencia.find({
      ubicacion: {
        $near: {
          $geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
          $maxDistance: Number(radioMetros),
        },
      },
    })
      .populate('sector', 'nombre')
      .populate('comisaria', 'nombre');

    res.json({ total: cercanas.length, radioMetros: Number(radioMetros), data: cercanas });
  } catch (error) {
    responderError(res, error, 'Error al buscar incidencias cercanas');
  }
};

// 5. Cambiar el estado de la incidencia (y registrar la entrada en el historial)
export const cambiarEstado = async (req: Request, res: Response): Promise<void> => {
  try {
    const { estado, comentario } = req.body ?? {};

    if (!estado) {
      res.status(400).json({ mensaje: 'El nuevo estado es obligatorio' });
      return;
    }

    const actual = await Incidencia.findById(req.params.id).select('estado');

    if (!actual) {
      res.status(404).json({ mensaje: 'Incidencia no encontrada' });
      return;
    }

    if (siguienteEstado(actual.estado) !== estado) {
      res.status(400).json({
        mensaje: 'Cambio de estado no permitido. El orden es: Registrada, En atención, Atendida y Cerrada',
      });
      return;
    }

    // Exigir el estado leído evita registrar dos veces el mismo cambio
    const incidencia = await Incidencia.findOneAndUpdate(
      { _id: actual._id, estado: actual.estado },
      {
        $set: { estado },
        $push: {
          historialEstados: {
            estado,
            fecha: new Date(),
            usuario: new Types.ObjectId(req.usuario!.id),
            comentario: String(comentario ?? '').trim(),
          },
        },
      },
      { returnDocument: 'after' }
    ).populate(DETALLE);

    if (!incidencia) {
      res.status(409).json({ mensaje: 'Otro usuario acaba de cambiar el estado. Vuelve a abrir la incidencia' });
      return;
    }

    res.json({ mensaje: 'Estado actualizado correctamente', data: incidencia });
  } catch (error) {
    responderError(res, error, 'Error al actualizar el estado');
  }
};

// 6. Editar una incidencia existente.
// El código, el autor, las evidencias y el historial no se alteran; el estado tiene su propia ruta y permiso.
const CAMPOS_EDITABLES = [
  'titulo',
  'tipoDelito',
  'descripcion',
  'prioridad',
  'direccion',
  'referencia',
  'sector',
  'comisaria',
] as const;

export const actualizarIncidencia = async (req: Request, res: Response): Promise<void> => {
  try {
    const datos = req.body ?? {};
    const incidencia = await Incidencia.findById(req.params.id);

    if (!incidencia) {
      res.status(404).json({ mensaje: 'Incidencia no encontrada' });
      return;
    }

    if (!ESTADOS_EDITABLES.includes(incidencia.estado)) {
      res.status(409).json({ mensaje: MENSAJE_NO_EDITABLE });
      return;
    }

    for (const campo of CAMPOS_EDITABLES) {
      if (datos[campo] !== undefined) incidencia.set(campo, datos[campo]);
    }

    if (datos.asignadoA !== undefined) {
      const asignado = datos.asignadoA || null;
      // Si el responsable no cambia se respeta, aunque luego se le haya dado de baja
      if (asignado && String(asignado) !== String(incidencia.asignadoA)) {
        if (!(await Usuario.exists({ _id: asignado, ...RESPONSABLE }))) {
          res.status(400).json({ mensaje: 'El responsable debe ser un operador activo' });
          return;
        }
      }
      incidencia.set('asignadoA', asignado);
    }

    if (datos.fechaHora !== undefined) {
      const fecha = leerFecha(datos.fechaHora);
      if (fecha?.getTime() !== incidencia.fechaHora.getTime()) {
        const invalida = errorDeFecha(fecha);
        if (invalida) {
          res.status(400).json({ mensaje: invalida });
          return;
        }
        incidencia.fechaHora = fecha!;
      }
    }

    if (datos.latitud !== undefined || datos.longitud !== undefined) {
      const latitud = leerCoordenada(datos.latitud);
      const longitud = leerCoordenada(datos.longitud);
      const invalida = errorDeUbicacion(latitud, longitud);
      if (invalida) {
        res.status(400).json({ mensaje: invalida });
        return;
      }
      incidencia.ubicacion = { type: 'Point', coordinates: [longitud, latitud] };
    }

    await incidencia.save();
    await incidencia.populate(DETALLE);

    res.json({ mensaje: 'Incidencia actualizada correctamente', data: incidencia });
  } catch (error) {
    if (esClaveDuplicada(error, 'huella')) {
      res.status(409).json({ mensaje: MENSAJE_DUPLICADA });
      return;
    }
    responderError(res, error, 'Error al actualizar la incidencia');
  }
};

// 7. Descargar una evidencia (requiere sesión, por eso no se sirve como archivo público)
export const obtenerEvidencia = async (req: Request, res: Response): Promise<void> => {
  try {
    const incidencia = await Incidencia.findOne({
      _id: req.params.id,
      'evidencias.archivo': req.params.archivo,
    }).select('evidencias');
    const evidencia = incidencia?.evidencias.find((e) => String(e.archivo) === req.params.archivo);

    if (!evidencia) {
      res.status(404).json({ mensaje: 'Evidencia no encontrada' });
      return;
    }

    res.setHeader('Content-Type', evidencia.tipo);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    abrirEvidencia(evidencia.archivo)
      .on('error', (error) => {
        console.error('Error al leer la evidencia', error);
        if (res.headersSent) res.destroy();
        else res.status(500).json({ mensaje: 'Error al leer la evidencia' });
      })
      .pipe(res);
  } catch (error) {
    responderError(res, error, 'Error al obtener la evidencia');
  }
};

// 8. Operadores a los que se puede asignar una incidencia
export const obtenerResponsables = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({ data: await Usuario.find(RESPONSABLE).select('nombre apellido').sort({ nombre: 1, apellido: 1 }) });
  } catch (error) {
    responderError(res, error, 'Error al obtener los responsables');
  }
};

// 9. Adjuntar evidencias a una incidencia ya registrada
export const agregarEvidencias = async (req: Request, res: Response): Promise<void> => {
  let nuevas: IEvidencia[] = [];
  try {
    const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!archivos.length) {
      res.status(400).json({ mensaje: 'No se adjuntó ningún archivo' });
      return;
    }

    const incidencia = await Incidencia.findById(req.params.id).select('estado');
    if (!incidencia) {
      res.status(404).json({ mensaje: 'Incidencia no encontrada' });
      return;
    }
    if (!ESTADOS_EDITABLES.includes(incidencia.estado)) {
      res.status(409).json({ mensaje: MENSAJE_NO_EDITABLE });
      return;
    }

    nuevas = await guardarEvidencias(archivos);

    // El máximo se comprueba en la misma operación, por si dos personas adjuntan a la vez
    const actualizada = await Incidencia.findOneAndUpdate(
      {
        _id: req.params.id,
        $expr: { $lte: [{ $size: { $ifNull: ['$evidencias', []] } }, MAXIMO_ARCHIVOS - nuevas.length] },
      },
      { $push: { evidencias: { $each: nuevas } } },
      { returnDocument: 'after' }
    );

    if (!actualizada) {
      await eliminarEvidencias(nuevas);
      res.status(400).json({ mensaje: `Cada incidencia admite como máximo ${MAXIMO_ARCHIVOS} evidencias` });
      return;
    }

    res.status(201).json({ mensaje: 'Evidencias agregadas correctamente', data: actualizada.evidencias });
  } catch (error) {
    await eliminarEvidencias(nuevas);
    responderError(res, error, 'Error al agregar las evidencias');
  }
};

// 10. Quitar una evidencia
export const quitarEvidencia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, archivo } = req.params;
    const incidencia = await Incidencia.findById(id).select('estado');
    if (incidencia && !ESTADOS_EDITABLES.includes(incidencia.estado)) {
      res.status(409).json({ mensaje: MENSAJE_NO_EDITABLE });
      return;
    }

    const anterior = await Incidencia.findOneAndUpdate(
      { _id: id, 'evidencias.archivo': archivo },
      { $pull: { evidencias: { archivo } } },
      { returnDocument: 'before' }
    );
    const evidencia = anterior?.evidencias.find((e) => String(e.archivo) === archivo);

    if (!evidencia) {
      res.status(404).json({ mensaje: 'Evidencia no encontrada' });
      return;
    }

    await eliminarEvidencias([evidencia]);
    res.json({ mensaje: 'Evidencia eliminada correctamente' });
  } catch (error) {
    responderError(res, error, 'Error al eliminar la evidencia');
  }
};
