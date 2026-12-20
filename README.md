# Sistema web georreferenciado de incidencias - Backend

API REST con Express, TypeScript y MongoDB.

## Configuración

Variables de entorno (en local, `src/env/dev.env`; en producción, en el panel del servidor):

| Variable | Uso |
|---|---|
| `MONGODB_CNN` | Cadena de conexión a MongoDB (obligatoria) |
| `JWT_SECRET` | Clave para firmar las sesiones (obligatoria; sin ella el servidor no arranca) |
| `PORT` | Puerto, 8080 por defecto |

```bash
npm install
npm run dev                    # desarrollo
npm run build && npm start     # producción
```

`src/database/seed.ts` **borra** usuarios, sectores y comisarías antes de crear los datos de prueba. No debe ejecutarse contra la base real.

## Rutas (`/api`)

| Ruta | Permiso |
|---|---|
| `POST /auth/login` | Público |
| `GET /auth/perfil` | Sesión |
| `GET /catalogos/sectores`, `/catalogos/comisarias` | Sesión |
| `GET /incidencias`, `/incidencias/cercanas`, `/incidencias/:id`, `/incidencias/:id/evidencias/:archivo` | `incidencias.consultar` |
| `POST /incidencias` (JSON o multipart con `evidencias`) | `incidencias.registrar` |
| `PUT /incidencias/:id` | `incidencias.editar` |
| `PATCH /incidencias/:id/estado` | `incidencias.estado` |
| `GET /dashboard/metricas` | `dashboard.ver` |
| `GET /reportes/incidencias` | `reportes.generar` |
| `/usuarios`, `/roles` | `usuarios.gestionar` (solo administrador) |
| `GET /salud` | Público, para monitorear la disponibilidad |

Filtros del listado, reportes y dashboard: `tipoDelito`, `estado`, `sector`, `comisaria`, `desde`, `hasta`, `busqueda`.

## Reglas principales

- Permisos: los iniciales están en `src/config/permisos.ts`; el administrador los cambia desde la aplicación y se guardan en la colección `roles`.
- Registro: la fecha no puede ser futura, la ubicación debe estar en el Cercado de Ica y no se admiten duplicados (mismo tipo, minuto y ubicación).
- Evidencias: hasta 5 archivos JPG, PNG, WEBP o PDF de 5 MB, guardados en MongoDB (GridFS).
- Fechas: una hora sin zona se interpreta como hora de Perú (UTC-5).
