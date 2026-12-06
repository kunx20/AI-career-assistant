import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getActiveDatabaseProvider, isMongoProviderActive } from './src/db/provider.ts';
import { closeMongoClient, ensureMongoIndexes } from './src/db/mongo.ts';
import { apiRouter } from './server/routes/api.ts';
import { logger } from './server/lib/logger.ts';
import { getActiveModelName, getAiTelemetrySummary } from './server/lib/ai.ts';
import {
  isPerformanceDiagnosticsEnabled,
  logApiRequestPerformance,
  withPerformanceRequest,
} from './server/lib/performance-diagnostics.ts';

const isProductionEnv = process.env.NODE_ENV === 'production';
if (fs.existsSync('.env')) {
  dotenv.config({ path: '.env', override: !isProductionEnv });
}
dotenv.config({ override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const performanceDiagnosticsEnabled = isPerformanceDiagnosticsEnabled();

async function startServer() {
  const dbProvider = getActiveDatabaseProvider();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers middleware
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (req, res, next) => {
    if (!performanceDiagnosticsEnabled) {
      next();
      return;
    }

    const context = { requestId: randomUUID(), enabled: true };
    const startedAt = performance.now();
    res.setHeader('X-Request-ID', context.requestId);
    res.setHeader('Access-Control-Expose-Headers', 'X-Request-ID');
    res.once('finish', () => {
      logApiRequestPerformance(context, {
        method: req.method,
        route: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs: Number((performance.now() - startedAt).toFixed(2)),
      });
    });

    withPerformanceRequest(context, () => next());
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Enhanced Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      activeModel: getActiveModelName(),
      telemetry: getAiTelemetrySummary(),
    });
  });

  // Mount backend API routes
  app.use('/api', apiRouter);

  // API 404 JSON fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!isProduction) {
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.APP_URL?.includes('.run.app'));

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  // Central error handling middleware (must have 4 parameters)
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled express error', {
      path: req.path,
      method: req.method,
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    const statusCode = err.status || err.statusCode || 500;
    res.status(statusCode).json({
      error: isProduction ? 'Internal Server Error' : (err instanceof Error ? err.message : 'Unknown error'),
    });
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`AI Career Assistant running on http://0.0.0.0:${PORT}`, {
      port: PORT,
      env: process.env.NODE_ENV || 'development',
      dbProvider,
    });

    if (isMongoProviderActive()) {
      void ensureMongoIndexes()
        .then(() => {
          logger.info('MongoDB indexes verified on startup');
        })
        .catch((err) => {
          logger.error('MongoDB startup index verification failed (will retry lazily on request)', {
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully`);
    server.close(async () => {
      await closeMongoClient();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
}

startServer().catch((err) => {
  logger.error('Failed to start server', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
