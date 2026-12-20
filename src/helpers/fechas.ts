// Perú usa UTC-5 todo el año. Se fija aquí porque el servidor puede estar en otra zona horaria.
export const ZONA_PERU = '-05:00';

const MS_DIA = 24 * 60 * 60 * 1000;
const MS_DESFASE = 5 * 60 * 60 * 1000;

// Acepta ISO con zona; si llega sin zona ("2026-12-20T10:30") se interpreta como hora de Perú
export const leerFecha = (valor: unknown): Date | null => {
  if (typeof valor !== 'string' || !valor) return null;
  const conZona = /(Z|[+-]\d{2}:?\d{2})$/i.test(valor.slice(10));
  const texto = valor.length === 10 ? `${valor}T00:00:00` : valor;
  const fecha = new Date(conZona ? texto : `${texto}${ZONA_PERU}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

// Último instante del día si solo se indica la fecha, para que "hasta" incluya ese día completo
export const leerFechaFin = (valor: unknown): Date | null => {
  const fecha = leerFecha(valor);
  if (!fecha || (valor as string).length !== 10) return fecha;
  return new Date(fecha.getTime() + MS_DIA - 1);
};

export const inicioDelDia = (diasAtras = 0): Date => {
  const local = Date.now() - MS_DESFASE;
  return new Date(Math.floor(local / MS_DIA) * MS_DIA + MS_DESFASE - diasAtras * MS_DIA);
};

// Fecha de calendario en Perú: "2026-12-20"
export const diaPeru = (fecha: Date): string => new Date(fecha.getTime() - MS_DESFASE).toISOString().slice(0, 10);
