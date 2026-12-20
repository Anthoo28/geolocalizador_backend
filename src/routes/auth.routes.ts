import { Router } from 'express';
import { cambiarPassword, login, obtenerPerfil } from '../controllers/auth.controller.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { limitarLogin } from '../middlewares/limite-login.middleware.js';

const router = Router();

router.post('/login', limitarLogin, login);
router.get('/perfil', validarJWT, obtenerPerfil);
router.patch('/password', validarJWT, cambiarPassword);

export default router;