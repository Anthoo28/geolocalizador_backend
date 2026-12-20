// Pruebas de la API. Crean una base temporal con nombre único y la eliminan al terminar.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Server as HttpServer } from 'node:http';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: path.resolve(process.cwd(), 'src/env/dev.env'), quiet: true });
const BASE = `geolocalizador_test_${Date.now()}`;
process.env.MONGODB_DB = BASE;
process.env.JWT_SECRET = 'solo-para-pruebas';
process.env.PORT = '8098';

const { default: Servidor } = await import('../src/server.js');
const { default: Usuario } = await import('../src/models/usuario.js');

const API = 'http://localhost:8098/api';
const CLAVE = 'clave-prueba-1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

let http: HttpServer;
let admin = '';
let operador = '';
let idOperador = '';
let sector = '';
let comisaria = '';

const pedir = async (metodo: string, ruta: string, token = '', cuerpo?: unknown) => {
  const formulario = cuerpo instanceof FormData;
  const res = await fetch(API + ruta, {
    method: metodo,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(!formulario && { 'Content-Type': 'application/json' }),
    },
    ...(cuerpo !== undefined && { body: formulario ? (cuerpo as FormData) : JSON.stringify(cuerpo) }),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
};

const entrar = (email: string, password = CLAVE) => pedir('POST', '/auth/login', '', { email, password });
const haceMinutos = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const incidencia = (cambios = {}) => ({
  titulo: 'Prueba',
  tipoDelito: 'HURTO',
  descripcion: 'Descripción',
  fechaHora: haceMinutos(30),
  latitud: -14.0677,
  longitud: -75.7286,
  sector,
  comisaria,
  ...cambios,
});
const archivos = (n: number, contenido: Buffer | string = PNG, nombre = 'foto') => {
  const datos = new FormData();
  for (let i = 0; i < n; i++) datos.append('evidencias', new Blob([contenido], { type: 'image/png' }), `${nombre}${i}.png`);
  return datos;
};
const registrar = async (cambios = {}) => {
  const res = await pedir('POST', '/incidencias', operador, incidencia(cambios));
  assert.equal(res.status, 201, res.json?.mensaje);
  return res.json.data;
};

before(async () => {
  http = new Servidor().start();
  await mongoose.connection.asPromise();
  while (mongoose.connection.readyState !== 1) await new Promise((r) => setTimeout(r, 50));
  assert.equal(mongoose.connection.db!.databaseName, BASE);

  const password = bcrypt.hashSync(CLAVE, 4);
  await Usuario.create({ nombre: 'Ada', apellido: 'Admin', email: 'admin@p.test', password, rol: 'ADMINISTRADOR' });
  const op = await Usuario.create({ nombre: 'Omar', apellido: 'Operador', email: 'op@p.test', password, rol: 'OPERADOR' });
  idOperador = op.id;

  admin = (await entrar('admin@p.test')).json.token;
  operador = (await entrar('op@p.test')).json.token;
  sector = (await pedir('POST', '/catalogos/sectores', admin, { nombre: 'Centro' })).json.data._id;
  comisaria = (await pedir('POST', '/catalogos/comisarias', admin, { nombre: 'Comisaría Ica', sector })).json.data._id;
});

after(async () => {
  if (mongoose.connection.db?.databaseName === BASE) await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  http.close();
  http.closeAllConnections();
});

// Independientes entre sí: se ejecutan a la vez
describe('requerimientos', { concurrency: true }, () => {
  test('RF-01: sin sesión no hay acceso', async () => {
    for (const ruta of ['/incidencias', '/catalogos/sectores', '/dashboard/metricas', '/reportes/incidencias', '/usuarios']) {
      assert.equal((await pedir('GET', ruta)).status, 401, ruta);
    }
  });

  test('RF-01: bloquea el acceso tras 10 intentos fallidos, solo para ese correo', async () => {
    for (let i = 0; i < 10; i++) assert.equal((await entrar('intruso@p.test', 'mala')).status, 400);
    const bloqueado = await entrar('intruso@p.test', 'mala');
    assert.equal(bloqueado.status, 429);
    assert.match(bloqueado.json.mensaje, /Demasiados intentos/);
    assert.equal((await entrar('op@p.test')).status, 200);
  });

  test('RF-03: valida los datos del registro', async () => {
    for (const cambios of [
      { titulo: ' ' },
      { tipoDelito: 'X' },
      { fechaHora: haceMinutos(-60) },
      { latitud: '' },
      { latitud: -14.2 },
    ]) {
      assert.equal((await pedir('POST', '/incidencias', operador, incidencia(cambios))).status, 400, JSON.stringify(cambios));
    }
    assert.equal((await pedir('POST', '/incidencias', admin, incidencia())).status, 403);
  });

  test('RF-03: los envíos simultáneos iguales registran una sola incidencia', async () => {
    const datos = incidencia({ fechaHora: haceMinutos(500) });
    const res = await Promise.all([1, 2, 3].map(() => pedir('POST', '/incidencias', operador, datos)));
    assert.deepEqual(res.map((r) => r.status).sort(), [201, 409, 409]);
  });

  test('RF-03: muchos registros distintos a la vez obtienen códigos únicos', async () => {
    const nuevas = await Promise.all(Array.from({ length: 12 }, (_, i) => registrar({ fechaHora: haceMinutos(1000 + i) })));
    assert.equal(new Set(nuevas.map((n) => n.codigo)).size, 12);
  });

  test('RF-06 y RF-07: el cambio de estado queda en el historial', async () => {
    const { _id } = await registrar({ fechaHora: haceMinutos(60) });
    const res = await pedir('PATCH', `/incidencias/${_id}/estado`, operador, { estado: 'EN_ATENCION', comentario: 'Patrulla' });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.historialEstados.at(-1).comentario, 'Patrulla');
    assert.equal((await pedir('PATCH', `/incidencias/${_id}/estado`, admin, { estado: 'CERRADA' })).status, 403);
  });

  test('estados: empieza en Registrada, avanza en orden y al atenderse se bloquea', async () => {
    const nueva = incidencia({ fechaHora: haceMinutos(210) });
    assert.equal((await pedir('POST', '/incidencias', operador, { ...nueva, estado: 'ATENDIDA' })).status, 400);
    const { _id, estado } = await registrar({ fechaHora: haceMinutos(210) });
    assert.equal(estado, 'REGISTRADA');

    const pasar = (destino: string) => pedir('PATCH', `/incidencias/${_id}/estado`, operador, { estado: destino });
    const editar = () => pedir('PUT', `/incidencias/${_id}`, operador, { titulo: 'Editada' });
    const evidencias = `/incidencias/${_id}/evidencias`;

    for (const invalido of ['REGISTRADA', 'ATENDIDA', 'CERRADA', 'X']) assert.equal((await pasar(invalido)).status, 400, invalido);

    // Un doble clic no registra el cambio dos veces
    const dobles = await Promise.all([pasar('EN_ATENCION'), pasar('EN_ATENCION')]);
    assert.equal(dobles.filter((r) => r.status === 200).length, 1);
    assert.equal((await editar()).status, 200);
    const archivo = (await pedir('POST', evidencias, operador, archivos(1))).json.data[0].archivo;

    const atendida = await pasar('ATENDIDA');
    assert.equal(atendida.json.data.historialEstados.length, 3);
    for (const destino of ['ATENDIDA', 'CERRADA']) {
      if (destino === 'CERRADA') assert.equal((await pasar(destino)).status, 200);
      assert.equal((await editar()).status, 409);
      assert.equal((await pedir('POST', evidencias, operador, archivos(1))).status, 409);
      assert.equal((await pedir('DELETE', `${evidencias}/${archivo}`, operador)).status, 409);
      assert.equal((await pasar('EN_ATENCION')).status, 400);
    }
  });

  test('edición: fecha, ubicación, zona y responsable', async () => {
    const { _id } = await registrar({ fechaHora: haceMinutos(90) });
    const fechaHora = haceMinutos(95);
    const res = await pedir('PUT', `/incidencias/${_id}`, operador, {
      fechaHora, latitud: -14.069, longitud: -75.73, asignadoA: idOperador,
    });
    assert.equal(res.status, 200, res.json?.mensaje);
    assert.equal(res.json.data.fechaHora, fechaHora);
    assert.deepEqual(res.json.data.ubicacion.coordinates, [-75.73, -14.069]);
    assert.equal(res.json.data.asignadoA.nombre, 'Omar');
    assert.equal('huella' in res.json.data, false);

    const idAdmin = (await pedir('GET', '/auth/perfil', admin)).json.data.id;
    assert.equal((await pedir('PUT', `/incidencias/${_id}`, operador, { asignadoA: idAdmin })).status, 400);
    assert.equal((await pedir('PUT', `/incidencias/${_id}`, operador, { latitud: -14.2, longitud: -75.73 })).status, 400);
    const libre = await pedir('PUT', `/incidencias/${_id}`, operador, { asignadoA: '' });
    assert.equal(libre.json.data.asignadoA, null);

    const responsables = (await pedir('GET', '/incidencias/responsables', operador)).json.data;
    assert.ok(responsables.every((r: any) => r.nombre !== 'Ada' && !r.password && !r.email));
  });

  test('evidencias: agregar, respetar el máximo y quitar', async () => {
    const { _id } = await registrar({ fechaHora: haceMinutos(120) });
    const ruta = `/incidencias/${_id}/evidencias`;
    const bucket = () => mongoose.connection.db!.collection('evidencias.files').countDocuments({ filename: /^limite/ });

    assert.equal((await pedir('POST', ruta, operador, archivos(1, 'texto'))).status, 400);
    const res = await pedir('POST', ruta, operador, archivos(3, PNG, 'limite'));
    assert.equal(res.status, 201, res.json?.mensaje);
    assert.equal(res.json.data.length, 3);

    // Dos envíos a la vez no pueden superar el máximo de 5
    const dobles = await Promise.all([archivos(2, PNG, 'limite'), archivos(2, PNG, 'limite')].map((a) => pedir('POST', ruta, operador, a)));
    assert.deepEqual(dobles.map((r) => r.status).sort(), [201, 400]);
    assert.equal(await bucket(), 5);

    const id = res.json.data[0].archivo;
    assert.equal((await pedir('DELETE', `${ruta}/${id}`, admin)).status, 403);
    assert.equal((await pedir('DELETE', `${ruta}/${id}`, operador)).status, 200);
    assert.equal((await pedir('DELETE', `${ruta}/${id}`, operador)).status, 404);
    assert.equal(await bucket(), 4);
  });

  test('RF-10 y RF-11: dashboard y reportes usan los mismos filtros', async () => {
    await registrar({ tipoDelito: 'DISTURBIO', fechaHora: haceMinutos(150) });
    const { kpis } = (await pedir('GET', '/dashboard/metricas?tipoDelito=DISTURBIO', admin)).json;
    const reporte = (await pedir('GET', '/reportes/incidencias?tipoDelito=DISTURBIO', admin)).json;
    assert.equal(kpis.registradas + kpis.enAtencion + kpis.atendidas + kpis.cerradas, reporte.data.length);
    assert.ok(reporte.data.every((i: any) => i.tipoDelito === 'DISTURBIO'));
  });

  test('catálogos: solo el administrador los modifica y no se borran si están en uso', async () => {
    await registrar({ fechaHora: haceMinutos(180) });
    assert.equal((await pedir('POST', '/catalogos/sectores', operador, { nombre: 'Otro' })).status, 403);
    assert.equal((await pedir('POST', '/catalogos/sectores', admin, { nombre: 'CENTRO' })).status, 409);
    assert.equal((await pedir('POST', '/catalogos/sectores', admin, { nombre: ' ' })).status, 400);
    assert.equal((await pedir('POST', '/catalogos/sectores', admin, { nombre: { $ne: 1 } })).status, 400);
    assert.equal((await pedir('DELETE', `/catalogos/sectores/${sector}`, admin)).status, 409);
    assert.equal((await pedir('DELETE', `/catalogos/comisarias/${comisaria}`, admin)).status, 409);

    const nuevo = (await pedir('POST', '/catalogos/sectores', admin, { nombre: 'Norte' })).json.data._id;
    assert.equal((await pedir('PUT', `/catalogos/sectores/${nuevo}`, admin, { nombre: 'Norte 2' })).json.data.nombre, 'Norte 2');
    assert.equal((await pedir('DELETE', `/catalogos/sectores/${nuevo}`, admin)).status, 200);
    assert.equal((await pedir('DELETE', `/catalogos/sectores/${nuevo}`, admin)).status, 404);
  });

  test('RF-13: el administrador crea usuarios con rol y los da de baja', async () => {
    const datos = { nombre: 'Eva', apellido: 'Nueva', email: 'eva@p.test', password: CLAVE, rol: 'OPERADOR' };
    assert.equal((await pedir('POST', '/usuarios', operador, datos)).status, 403);
    const id = (await pedir('POST', '/usuarios', admin, datos)).json.data._id;
    const sesion = (await entrar('eva@p.test')).json.token;
    assert.equal((await pedir('GET', '/incidencias', sesion)).status, 200);
    assert.equal((await pedir('PATCH', `/usuarios/${id}/estado`, admin, { estado: false })).status, 200);
    assert.equal((await pedir('GET', '/incidencias', sesion)).status, 401);
  });

  test('contraseña propia: exige la actual y cierra las demás sesiones', async () => {
    const datos = { nombre: 'Leo', apellido: 'Clave', email: 'leo@p.test', password: CLAVE, rol: 'OPERADOR' };
    await pedir('POST', '/usuarios', admin, datos);
    const vieja = (await entrar('leo@p.test')).json.token;
    const cambiar = (actual: unknown, nueva: unknown) => pedir('PATCH', '/auth/password', vieja, { actual, nueva });

    assert.equal((await cambiar('mala', 'otra-clave-1')).status, 400);
    assert.equal((await cambiar(CLAVE, 'corta')).status, 400);
    assert.equal((await cambiar(CLAVE, CLAVE)).status, 400);

    await new Promise((r) => setTimeout(r, 1100)); // El token mide el tiempo en segundos
    const res = await cambiar(CLAVE, 'otra-clave-1');
    assert.equal(res.status, 200);
    assert.equal((await pedir('GET', '/auth/perfil', vieja)).status, 401);
    assert.equal((await pedir('GET', '/auth/perfil', res.json.token)).status, 200);
    assert.equal((await entrar('leo@p.test')).status, 400);
    assert.equal((await entrar('leo@p.test', 'otra-clave-1')).status, 200);
  });
});

// Aparte, porque cambia los permisos que usan las demás
test('RF-14: los permisos del rol se aplican al instante', async () => {
  const rol = (await pedir('GET', '/auth/perfil', operador)).json.data.permisos;
  assert.equal((await pedir('PUT', '/roles/OPERADOR', admin, { permisos: ['incidencias.consultar'] })).status, 200);
  assert.equal((await pedir('GET', '/reportes/incidencias', operador)).status, 403);
  assert.equal((await pedir('PUT', '/roles/OPERADOR', admin, { permisos: rol })).status, 200);
  assert.equal((await pedir('GET', '/reportes/incidencias', operador)).status, 200);
});
