import { Types } from 'mongoose';
import { ESTADOS_INCIDENCIA, TIPOS_DELITO } from '../models/incidencia.js';
import { leerFecha, leerFechaFin } from './fechas.js';

export class FiltroInvalido extends Error {}

const escaparRegex = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Filtros comunes del listado, los reportes y el dashboard
export const construirFiltro = (query: Record<string, any>): Record<string, any> => {
  const { tipoDelito, estado, sector, comisaria, desde, hasta, busqueda } = query;
  const filtro: Record<string, any> = {};

  if (tipoDelito) {
    if (!TIPOS_DELITO.includes(tipoDelito)) throw new FiltroInvalido('El tipo de incidencia no es válido');
    filtro.tipoDelito = tipoDelito;
  }

  if (estado) {
    if (!ESTADOS_INCIDENCIA.includes(estado)) throw new FiltroInvalido('El estado no es válido');
    filtro.estado = estado;
  }

  for (const [campo, valor] of Object.entries({ sector, comisaria })) {
    if (!valor) continue;
    if (!Types.ObjectId.isValid(valor)) throw new FiltroInvalido(`El valor de "${campo}" no es válido`);
    filtro[campo] = new Types.ObjectId(String(valor));
  }

  if (desde || hasta) {
    const inicio = desde ? leerFecha(desde) : null;
    const fin = hasta ? leerFechaFin(hasta) : null;
    if ((desde && !inicio) || (hasta && !fin)) throw new FiltroInvalido('El rango de fechas no es válido');
    if (inicio && fin && inicio > fin) throw new FiltroInvalido('La fecha inicial no puede ser posterior a la final');
    filtro.fechaHora = { ...(inicio && { $gte: inicio }), ...(fin && { $lte: fin }) };
  }

  if (busqueda) {
    const patron = { $regex: escaparRegex(String(busqueda)), $options: 'i' };
    filtro.$or = [{ codigo: patron }, { titulo: patron }, { descripcion: patron }];
  }

  return filtro;
};
