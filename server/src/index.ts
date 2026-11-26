import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { createApiRouter } from './routes/api.js';
import { LightningDataService } from './services/LightningDataService.js';
import { LightningWebSocketService } from './services/LightningWebSocketService.js';
import { ReverseGeocodeService } from './services/ReverseGeocodeService.js';
import { logger } from './utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap(): Promise<void> {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  const dataService = new LightningDataService();
  const geocodeService = new ReverseGeocodeService();

  app.use('/api', createApiRouter(dataService, geocodeService));

  // Serve built frontend if present (for single-port production deployment)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wsService = new LightningWebSocketService(server, dataService);

  await dataService.start();

  server.listen(env.port, () => {
    logger.info('Global Lightning Live server listening', {
      port: env.port,
      wsPath: '/ws',
      mode: dataService.getStatus().connectionState,
    });
  });

  const shutdown = () => {
    logger.info('Shutting down Global Lightning Live server');
    dataService.stop();
    wsService.close();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error('Fatal server startup error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
