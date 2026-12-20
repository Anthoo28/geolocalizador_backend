import { Router } from 'express';
import { obtenerIncidencias } from '../controllers/incidencia.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { requierePermiso } from '../middlewares/permiso.middleware.js';

const router = Router();

// Mismo listado con filtros, pero con el permiso propio de reportes (RF-11)
router.get('/incidencias', validarJWT, requierePermiso('reportes.generar'), obtenerIncidencias);

export default router;
