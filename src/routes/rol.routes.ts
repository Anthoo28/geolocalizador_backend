import { Router } from 'express';
import { actualizarPermisos, obtenerRoles } from '../controllers/rol.controller.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { requierePermiso } from '../middlewares/permiso.middleware.js';

const router = Router();

router.use(validarJWT, requierePermiso('usuarios.gestionar'));

router.get('/', obtenerRoles);
router.put('/:nombre', actualizarPermisos);

export default router;
