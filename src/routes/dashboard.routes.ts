import { Router } from 'express';
import { obtenerMetricasDashboard } from '../controllers/dashboard.controller.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { requierePermiso } from '../middlewares/permiso.middleware.js';

const router = Router();

router.get('/metricas', validarJWT, requierePermiso('dashboard.ver'), obtenerMetricasDashboard);

export default router;