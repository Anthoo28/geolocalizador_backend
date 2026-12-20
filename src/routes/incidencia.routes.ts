import { Router } from 'express';
import {
  actualizarIncidencia,
  cambiarEstado,
  crearIncidencia,
  obtenerCercanas,
  obtenerEvidencia,
  obtenerIncidenciaPorId,
  obtenerIncidencias,
} from '../controllers/incidencia.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { requierePermiso } from '../middlewares/permiso.middleware.js';
import { recibirEvidencias } from '../middlewares/upload.middleware.js';

const router = Router();

// Todas las rutas requieren sesión: las incidencias contienen datos personales
router.use(validarJWT);

router.get('/', requierePermiso('incidencias.consultar'), obtenerIncidencias);
router.get('/cercanas', requierePermiso('incidencias.consultar'), obtenerCercanas);
router.get('/:id', requierePermiso('incidencias.consultar'), obtenerIncidenciaPorId);
router.get('/:id/evidencias/:archivo', requierePermiso('incidencias.consultar'), obtenerEvidencia);

router.post('/', requierePermiso('incidencias.registrar'), recibirEvidencias, crearIncidencia);
router.put('/:id', requierePermiso('incidencias.editar'), actualizarIncidencia);
router.patch('/:id/estado', requierePermiso('incidencias.estado'), cambiarEstado);

export default router;
