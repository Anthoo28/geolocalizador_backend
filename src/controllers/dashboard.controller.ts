import { Request, Response } from 'express';
import { diaPeru, inicioDelDia, ZONA_PERU } from '../helpers/fechas.js';
import { construirFiltro, FiltroInvalido } from '../helpers/filtro-incidencias.js';
import { responderError } from '../helpers/responder-error.js';
import Incidencia from '../models/incidencia.js';

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const obtenerMetricasDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const filtro = construirFiltro(req.query);

    // La serie semanal siempre muestra los últimos 7 días; respeta los demás filtros
    const { fechaHora: _rango, ...filtroSinFecha } = filtro;
    const hoy = inicioDelDia();

    const [porEstado, porTipo, porSector, porDia, totalHoy] = await Promise.all([
      Incidencia.aggregate([{ $match: filtro }, { $group: { _id: '$estado', total: { $sum: 1 } } }]),
      Incidencia.aggregate([
        { $match: filtro },
        { $group: { _id: '$tipoDelito', total: { $sum: 1 } } },
        { $sort: { total: -1, _id: 1 } },
      ]),
      Incidencia.aggregate([
        { $match: filtro },
        { $group: { _id: '$sector', total: { $sum: 1 } } },
        { $sort: { total: -1, _id: 1 } },
        { $lookup: { from: 'sectors', localField: '_id', foreignField: '_id', as: 'infoSector' } },
      ]),
      Incidencia.aggregate([
        { $match: { ...filtroSinFecha, fechaHora: { $gte: inicioDelDia(6), $lt: inicioDelDia(-1) } } },
        {
          $group: {
            _id: { $dateToString: { date: '$fechaHora', format: '%Y-%m-%d', timezone: ZONA_PERU } },
            registradas: { $sum: 1 },
            atendidas: { $sum: { $cond: [{ $eq: ['$estado', 'ATENDIDA'] }, 1, 0] } },
          },
        },
      ]),
      Incidencia.countDocuments({ ...filtroSinFecha, fechaHora: { $gte: hoy, $lt: inicioDelDia(-1) } }),
    ]);

    const totalDe = (estado: string): number => porEstado.find((e) => e._id === estado)?.total ?? 0;
    const dias = Array.from({ length: 7 }, (_, i) => diaPeru(inicioDelDia(6 - i)));
    const delDia = (dia: string) => porDia.find((d) => d._id === dia);

    res.json({
      kpis: {
        registradas: totalDe('REGISTRADA'),
        enAtencion: totalDe('EN_ATENCION'),
        atendidas: totalDe('ATENDIDA'),
        cerradas: totalDe('CERRADA'),
        totalHoy,
      },
      graficos: {
        porTipo,
        porSector,
        ultimos7Dias: {
          labels: dias.map((d) => DIAS_SEMANA[new Date(`${d}T00:00:00Z`).getUTCDay()]),
          registradas: dias.map((d) => delDia(d)?.registradas ?? 0),
          atendidas: dias.map((d) => delDia(d)?.atendidas ?? 0),
        },
      },
    });
  } catch (error) {
    if (error instanceof FiltroInvalido) {
      res.status(400).json({ mensaje: error.message });
      return;
    }
    responderError(res, error, 'Error al cargar métricas');
  }
};
