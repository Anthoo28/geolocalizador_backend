import { Schema, model, Document, Types } from 'mongoose';

export const TIPOS_DELITO = [
  'ROBO',
  'ASALTO',
  'HURTO',
  'ACCIDENTE_TRANSITO',
  'VIOLENCIA_FAMILIAR',
  'DISTURBIO',
  'EMERGENCIA_MEDICA',
  'OTRO'
] as const;

export const ESTADOS_INCIDENCIA = [
  'REGISTRADA',
  'EN_ATENCION',
  'ATENDIDA',
  'CERRADA'
] as const;

export const PRIORIDADES = ['BAJA', 'MEDIA', 'ALTA'] as const;

export type TipoDelito = typeof TIPOS_DELITO[number];
export type EstadoIncidencia = typeof ESTADOS_INCIDENCIA[number];
export type Prioridad = typeof PRIORIDADES[number];

// Los estados avanzan en este orden, sin saltos ni retrocesos
export const siguienteEstado = (estado: EstadoIncidencia): EstadoIncidencia | undefined =>
  ESTADOS_INCIDENCIA[ESTADOS_INCIDENCIA.indexOf(estado) + 1];

// Una vez atendida o cerrada, los datos de la incidencia ya no se modifican
export const ESTADOS_EDITABLES: EstadoIncidencia[] = ['REGISTRADA', 'EN_ATENCION'];

export interface IHistorialEstado {
  estado: EstadoIncidencia;
  fecha: Date;
  usuario?: Types.ObjectId;
  comentario?: string;
}

export interface IEvidencia {
  archivo: Types.ObjectId; // Id en GridFS
  nombre: string;
  tipo: string;
  tamano: number;
}

export interface IIncidencia extends Document {
  codigo: string;
  titulo: string;
  tipoDelito: TipoDelito;
  descripcion: string;
  prioridad: Prioridad;
  estado: EstadoIncidencia;
  fechaHora: Date;
  direccion?: string;
  referencia?: string;
  sector?: Types.ObjectId;
  comisaria?: Types.ObjectId;
  registradoPor?: Types.ObjectId;
  asignadoA?: Types.ObjectId;
  evidencias: IEvidencia[];
  huella?: string;
  historialEstados: IHistorialEstado[];
  ubicacion: {
    type: 'Point';
    coordinates: [number, number]; // [LONGITUD, LATITUD]
  };
  createdAt: Date;
  updatedAt: Date;
}

const HistorialEstadoSchema = new Schema<IHistorialEstado>(
  {
    estado: { type: String, enum: ESTADOS_INCIDENCIA, required: true },
    fecha: { type: Date, default: Date.now },
    usuario: { type: Schema.Types.ObjectId, ref: 'Usuario' },
    comentario: { type: String, trim: true },
  },
  { _id: false }
);

const IncidenciaSchema = new Schema<IIncidencia>(
  {
    codigo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    titulo: {
      type: String,
      required: true,
      trim: true,
    },
    tipoDelito: {
      type: String,
      required: true,
      enum: TIPOS_DELITO,
    },
    descripcion: {
      type: String,
      required: true,
      trim: true,
    },
    prioridad: {
      type: String,
      enum: PRIORIDADES,
      default: 'MEDIA',
    },
    estado: {
      type: String,
      enum: ESTADOS_INCIDENCIA,
      default: 'REGISTRADA',
    },
    fechaHora: {
      type: Date,
      default: Date.now,
    },
    direccion: {
      type: String,
      trim: true,
    },
    referencia: {
      type: String,
      trim: true,
    },
    sector: {
      type: Schema.Types.ObjectId,
      ref: 'Sector',
    },
    comisaria: {
      type: Schema.Types.ObjectId,
      ref: 'Comisaria',
    },
    registradoPor: {
      type: Schema.Types.ObjectId,
      ref: 'Usuario',
    },
    asignadoA: {
      type: Schema.Types.ObjectId,
      ref: 'Usuario',
    },
    evidencias: [
      {
        _id: false,
        archivo: { type: Schema.Types.ObjectId, required: true },
        nombre: { type: String, required: true },
        tipo: { type: String, required: true },
        tamano: { type: Number, required: true },
      },
    ],
    // Identifica el hecho (tipo + minuto + ubicación) para impedir registros duplicados
    huella: { type: String, select: false },
    historialEstados: [HistorialEstadoSchema],
    ubicacion: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
  },
  {
    timestamps: true,
    toJSON: {
      // Dato interno: no se envía al cliente
      transform: (_doc, json: Record<string, unknown>) => {
        delete json.huella;
        return json;
      },
    },
  }
);

IncidenciaSchema.pre('validate', function () {
  // Los registros anteriores a este control no tienen huella y se dejan como están
  const editada = this.isModified('tipoDelito') || this.isModified('fechaHora') || this.isModified('ubicacion');
  if (!editada || !this.fechaHora || !this.ubicacion?.coordinates?.length) return;
  const [lng, lat] = this.ubicacion.coordinates;
  const minuto = this.fechaHora.toISOString().slice(0, 16);
  this.huella = `${this.tipoDelito}|${minuto}|${lat.toFixed(6)}|${lng.toFixed(6)}`;
});

// Índice único: también protege ante dos envíos simultáneos del mismo formulario
IncidenciaSchema.index({ huella: 1 }, { unique: true, partialFilterExpression: { huella: { $type: 'string' } } });
IncidenciaSchema.index({ ubicacion: '2dsphere' });
IncidenciaSchema.index({ estado: 1, sector: 1, fechaHora: -1 });

export default model<IIncidencia>('Incidencia', IncidenciaSchema);