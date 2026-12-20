import dotenv from 'dotenv';
import path from 'path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import conectarDB from './config.js';
import Comisaria from '../models/comisaria.js';
import Incidencia, { ESTADOS_INCIDENCIA, PRIORIDADES, TIPOS_DELITO } from '../models/incidencia.js';
import Sector from '../models/sector.js';
import Usuario from '../models/usuario.js';

dotenv.config({ path: path.resolve(process.cwd(), 'src/env/dev.env') });

// Borra y vuelve a crear los datos de prueba. Solo funciona en bases de desarrollo.
const cargarDatosIniciales = async () => {
  await conectarDB();

  const base = mongoose.connection.db!.databaseName;
  if (!base.endsWith('_dev')) {
    console.error(`Cancelado: "${base}" no es una base de desarrollo (su nombre debe terminar en "_dev").`);
    process.exit(1);
  }

  await Promise.all([
    Usuario.deleteMany({}),
    Sector.deleteMany({}),
    Comisaria.deleteMany({}),
    Incidencia.deleteMany({}),
  ]);

  const centro = await Sector.create({ nombre: 'Sector Centro' });
  const sanIsidro = await Sector.create({ nombre: 'Sector San Isidro' });
  const zonas = [
    { sector: centro, comisaria: await Comisaria.create({ nombre: 'Comisaría PNP Ica', sector: centro._id }) },
    { sector: sanIsidro, comisaria: await Comisaria.create({ nombre: 'Comisaría PNP San Isidro', sector: sanIsidro._id }) },
  ];

  // Contraseñas solo para desarrollo
  const [, operador] = await Usuario.create([
    { nombre: 'Admin', apellido: 'Desarrollo', email: 'admin@dev.local', password: bcrypt.hashSync('admin123', 10), rol: 'ADMINISTRADOR' },
    { nombre: 'Operador', apellido: 'Desarrollo', email: 'operador@dev.local', password: bcrypt.hashSync('operador123', 10), rol: 'OPERADOR' },
  ]);

  const anio = new Date().getFullYear();
  await Promise.all(
    Array.from({ length: 30 }, (_, i) => {
      const estado = ESTADOS_INCIDENCIA[i % ESTADOS_INCIDENCIA.length]!;
      const fechaHora = new Date(Date.now() - (i + 1) * 7 * 60 * 60 * 1000);
      const { sector, comisaria } = zonas[i % zonas.length]!;
      return new Incidencia({
        codigo: `INC-${anio}-${String(i + 1).padStart(5, '0')}`,
        titulo: `Incidencia simulada ${i + 1}`,
        descripcion: 'Registro simulado para desarrollo',
        tipoDelito: TIPOS_DELITO[i % TIPOS_DELITO.length]!,
        prioridad: PRIORIDADES[i % PRIORIDADES.length]!,
        estado,
        fechaHora,
        sector: sector._id,
        comisaria: comisaria._id,
        registradoPor: operador!._id,
        historialEstados: [{ estado, fecha: fechaHora, usuario: operador!._id, comentario: 'Dato simulado' }],
        ubicacion: { type: 'Point', coordinates: [-75.7286 + ((i % 6) - 3) * 0.0018, -14.0677 + (Math.floor(i / 6) - 2) * 0.0018] },
      }).save();
    })
  );

  console.log(`Datos de prueba cargados en "${base}": admin@dev.local / admin123 y operador@dev.local / operador123`);
  process.exit(0);
};

cargarDatosIniciales();
