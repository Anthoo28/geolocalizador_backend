import { Router } from 'express';
import { login, obtenerPerfil } from '../controllers/auth.controller.js';
import { validarJWT } from '../middlewares/auth.middleware.js';

const router = Router();

router.post('/login', login);
router.get('/perfil', validarJWT, obtenerPerfil);

export default router;