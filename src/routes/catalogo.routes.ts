import { Router } from 'express';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { obtenerSectores, obtenerComisarias } from '../controllers/catalogo.controller.js';

const router = Router();

router.use(validarJWT);

router.get('/sectores', obtenerSectores);
router.get('/comisarias', obtenerComisarias);

export default router;