import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * In productie draait Vercel de bestanden in /api als serverless functions.
 * Lokaal doet deze plugin hetzelfde: /api/<naam> roept GET() uit api/<naam>.ts aan,
 * zodat je geen Vercel CLI nodig hebt om te ontwikkelen.
 */
function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const match = url.pathname.match(/^\/api\/([a-z-]+)$/);
        if (!match) return next();
        const file = resolve(import.meta.dirname, 'api', `${match[1]}.ts`);
        if (!existsSync(file)) return next();
        try {
          const mod = await server.ssrLoadModule(file);
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            return res.end();
          }
          const response: Response = await handler(new Request(url, { method: req.method }));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          console.error(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Interne fout' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Geheime keys (zonder VITE_-prefix) uit .env.local alleen beschikbaar maken voor de
  // serverfuncties via process.env, zoals Vercel dat ook doet. Ze komen nooit in de bundle.
  for (const [k, v] of Object.entries(loadEnv(mode, import.meta.dirname, ['NS_', 'TOMTOM_']))) process.env[k] ??= v;
  return { plugins: [react(), localApi()] };
});
