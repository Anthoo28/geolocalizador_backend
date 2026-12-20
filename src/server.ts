import express, { Express, NextFunction, Request, Response } from 'express';
import type { Server as HttpServer } from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import { obtenerClaveJWT } from './config/jwt.js';
import conectarDB from './database/config.js';

import incidenciaRoutes from './routes/incidencia.routes.js';
import catalogoRoutes from './routes/catalogo.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import authRoutes from './routes/auth.routes.js';
import usuarioRoutes from './routes/usuario.routes.js';
import rolRoutes from './routes/rol.routes.js';
import reporteRoutes from './routes/reporte.routes.js';

class Server {
  private app: Express;
  private port: number;
  private apiPaths = {
    incidencias: '/api/incidencias',
    catalogos: '/api/catalogos',
    dashboard: '/api/dashboard',
    auth: '/api/auth',
    usuarios: '/api/usuarios',
    roles: '/api/roles',
    reportes: '/api/reportes'
  };

  constructor() {
    obtenerClaveJWT(); // Detiene el arranque si falta la clave
    this.app = express();
    this.app.set('trust proxy', 1); // Render recibe las peticiones a través de un proxy
    this.port = Number(process.env.PORT) || 8080;

    this.conectarBaseDatos();
    this.middlewares();
    this.routes();
    this.errores();
  }

  async conectarBaseDatos(): Promise<void> {
    await conectarDB();
  }

  middlewares(): void {
    // Configuración limpia de CORS
    this.app.use(cors({ origin: '*' }));
    this.app.use(express.json());
  }

  routes(): void {
    this.app.use(this.apiPaths.incidencias, incidenciaRoutes);
    this.app.use(this.apiPaths.catalogos, catalogoRoutes);
    this.app.use(this.apiPaths.dashboard, dashboardRoutes);
    this.app.use(this.apiPaths.auth, authRoutes);
    this.app.use(this.apiPaths.usuarios, usuarioRoutes);
    this.app.use(this.apiPaths.roles, rolRoutes);
    this.app.use(this.apiPaths.reportes, reporteRoutes);

    // Para monitorear la disponibilidad (RNF-10)
    this.app.get('/api/salud', (_req, res) => {
      const conectada = mongoose.connection.readyState === 1;
      res.status(conectada ? 200 : 503).json({ estado: conectada ? 'ok' : 'sin conexión a la base de datos' });
    });
  }

  errores(): void {
    this.app.use((_req: Request, res: Response) => {
      res.status(404).json({ mensaje: 'La ruta solicitada no existe' });
    });

    this.app.use((error: any, _req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) return next(error);
      const status = error?.status >= 400 && error?.status < 500 ? error.status : 500;
      if (status === 500) console.error('Error no controlado', error);
      res.status(status).json({ mensaje: status === 500 ? 'Error interno del servidor' : 'La solicitud no es válida' });
    });
  }

  start(): HttpServer {
    // '0.0.0.0' permite aceptar tráfico externo desde el proxy de Render
    return this.app.listen(this.port, '0.0.0.0', () => {
      console.log(`Servidor corriendo en el puerto ${this.port}`);
    });
  }
}

export default Server;