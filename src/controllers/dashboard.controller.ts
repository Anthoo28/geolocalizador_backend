import { Request, Response } from 'express';
import Incidencia from '../models/incidencia.js';

export const obtenerMetricasDashboard = async (_req: Request, res: Response): Promise<void> => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    // Contadores para tarjetas
    const [registradas, enAtencion, atendidas, cerradas, totalHoy] = await Promise.all([
      Incidencia.countDocuments({ estado: 'REGISTRADA' }),
      Incidencia.countDocuments({ estado: 'EN_ATENCION' }),
      Incidencia.countDocuments({ estado: 'ATENDIDA' }),
      Incidencia.countDocuments({ estado: 'CERRADA' }),
      Incidencia.countDocuments({ fechaHora: { $gte: hoy } }),
    ]);

    // Agrupaciones para gráficos
    const porTipo = await Incidencia.aggregate([
      { $group: { _id: '$tipoDelito', total: { $sum: 1 } } }
    ]);

    const porSector = await Incidencia.aggregate([
      { $group: { _id: '$sector', total: { $sum: 1 } } },
      { $lookup: { from: 'sectors', localField: '_id', foreignField: '_id', as: 'infoSector' } }
    ]);

    // Cálculo para los últimos 7 días basado en 'fechaHora'
    const hace7Dias = new Date();
    hace7Dias.setDate(hace7Dias.getDate() - 6); // Incluye los últimos 7 días contando hoy
    hace7Dias.setHours(0, 0, 0, 0);

    const incidenciasUltimosDias = await Incidencia.find({
      fechaHora: { $gte: hace7Dias }
    });

    const labels: string[] = [];
    const registradasArr: number[] = [];
    const atendidasArr: number[] = [];
    const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    // Construir los arrays día por día de forma ordenada
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);

      const diaSiguiente = new Date(d);
      diaSiguiente.setDate(diaSiguiente.getDate() + 1);

      // Etiqueta del día (ej. 'Lun', 'Mar', etc.)
      labels.push(diasSemana[d.getDay()]);

      // Filtrar incidencias que cayeron en este día exacto
      const delDia = incidenciasUltimosDias.filter(inc => {
        const fechaInc = new Date(inc.fechaHora);
        return fechaInc >= d && fechaInc < diaSiguiente;
      });

      registradasArr.push(delDia.length);
      
      // Conteo de atendidas en el día
      const atendidasDia = delDia.filter(inc => inc.estado === 'ATENDIDA').length;
      atendidasArr.push(atendidasDia);
    }

    const ultimos7Dias = {
      labels,
      registradas: registradasArr,
      atendidas: atendidasArr
    };

    res.json({
      kpis: { registradas, enAtencion, atendidas, cerradas, totalHoy },
      graficos: { porTipo, porSector, ultimos7Dias }
    });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al cargar métricas', error });
  }
};