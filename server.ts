import express from 'express';
import { existsSync } from 'fs';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { createApp } from './server/app.ts';

async function startServer() {
  const { app, store, pipeline, flushPendingTelemetry } = createApp();
  const httpServer = createHttpServer(app);
  const port = Number(process.env.PORT || 3000);

  // Periodic scheduled regression verification loop (persistent Node server only)
  const timer = setInterval(() => {
    const cfg = store.getPipelineConfig();
    if (!cfg.scheduledEnabled) return;
    const elapsedMin = (Date.now() - store.getLastScheduledRunAt()) / 60_000;
    if (elapsedMin >= cfg.scheduledIntervalMinutes) {
      store.markScheduledRun();
      pipeline.startBatchJob('scheduled', undefined, 'scheduler');
    }
  }, 60_000);
  timer.unref();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  process.once('SIGINT', flushPendingTelemetry);
  process.once('SIGTERM', flushPendingTelemetry);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Physics Lab server listening on http://localhost:${port}`);
  });
}

void startServer();
