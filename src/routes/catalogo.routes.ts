import { Router } from 'express';
import {
  eliminarComisaria,
  eliminarSector,
  guardarComisaria,
  guardarSector,
  obtenerComisarias,
  obtenerSectores,
} from '../controllers/catalogo.controller.js';
import { validarJWT } from '../middlewares/auth.middleware.js';
import { requierePermiso } from '../middlewares/permiso.middleware.js';

const router = Router();
const soloAdministrador = requierePermiso('usuarios.gestionar');

router.use(validarJWT);

router.get('/sectores', obtenerSectores);
router.post('/sectores', soloAdministrador, guardarSector);
router.put('/sectores/:id', soloAdministrador, guardarSector);
router.delete('/sectores/:id', soloAdministrador, eliminarSector);

router.get('/comisarias', obtenerComisarias);
router.post('/comisarias', soloAdministrador, guardarComisaria);
router.put('/comisarias/:id', soloAdministrador, guardarComisaria);
router.delete('/comisarias/:id', soloAdministrador, eliminarComisaria);

export default router;
