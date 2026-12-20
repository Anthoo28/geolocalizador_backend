# Sistema web georreferenciado de incidencias - Backend

API REST con Express, TypeScript y MongoDB.

## Configuración

Variables de entorno (en local, `src/env/dev.env`; en producción, en el panel del servidor):

| Variable | Uso |
|---|---|
| `MONGODB_CNN` | Cadena de conexión a MongoDB (obligatoria) |
| `JWT_SECRET` | Clave para firmar las sesiones (obligatoria; sin ella el servidor no arranca) |
| `MONGODB_DB` | Nombre de la base. En local debe ser `geolocalizador_dev`; en producción no se define |
| `PORT` | Puerto, 8080 por defecto |

```bash
npm install
npm run dev                    # desarrollo
npm run build && npm start     # producción
npm run seed                   # borra y recrea los datos de prueba de la base de desarrollo
npm test                       # pruebas de la API, en una base temporal que se elimina al terminar
```

`npm run seed` solo funciona si el nombre de la base termina en `_dev`, para proteger los datos reales.

## Rutas (`/api`)

| Ruta | Permiso |
|---|---|
| `POST /auth/login` | Público |
| `GET /auth/perfil`, `PATCH /auth/password` | Sesión |
| `GET /catalogos/sectores`, `/catalogos/comisarias` | Sesión |
| `GET /incidencias`, `/incidencias/cercanas`, `/incidencias/:id`, `/incidencias/:id/evidencias/:archivo` | `incidencias.consultar` |
| `POST`, `PUT` y `DELETE /catalogos/...` | `usuarios.gestionar` |
| `POST /incidencias` (JSON o multipart con `evidencias`) | `incidencias.registrar` |
| `PUT /incidencias/:id`, `GET /incidencias/responsables`, `POST` y `DELETE /incidencias/:id/evidencias` | `incidencias.editar` |
| `PATCH /incidencias/:id/estado` | `incidencias.estado` |
| `GET /dashboard/metricas` | `dashboard.ver` |
| `GET /reportes/incidencias` | `reportes.generar` |
| `/usuarios`, `/roles` | `usuarios.gestionar` (solo administrador) |
| `GET /salud` | Público, para monitorear la disponibilidad |

Filtros del listado, reportes y dashboard: `tipoDelito`, `estado`, `sector`, `comisaria`, `desde`, `hasta`, `busqueda`.

## Reglas principales

- Permisos: los iniciales están en `src/config/permisos.ts`; el administrador los cambia desde la aplicación y se guardan en la colección `roles`.
- Registro: la fecha no puede ser futura, la ubicación debe estar en el Cercado de Ica y no se admiten duplicados (mismo tipo, minuto y ubicación).
- Estados: toda incidencia empieza en Registrada y avanza en orden (En atención, Atendida, Cerrada). Desde Atendida sus datos y evidencias ya no se modifican.
- Evidencias: hasta 5 archivos JPG, PNG, WEBP o PDF de 5 MB, guardados en MongoDB (GridFS).
- Acceso: tras 10 intentos fallidos con el mismo correo se bloquea el acceso 15 minutos. Cambiar una contraseña cierra las demás sesiones de ese usuario.
- Fechas: una hora sin zona se interpreta como hora de Perú (UTC-5).
