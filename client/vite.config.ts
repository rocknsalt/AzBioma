import { defineConfig, createLogger, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// The client boots faster than the API server, so the first requests after
// `npm run dev` hit a closed port. That is harmless and self-corrects, so drop
// Vite's proxy-error stack traces for it; real proxy failures still surface.
const logger = createLogger();
const origError = logger.error;
logger.error = (msg, opts) => {
  if (typeof msg === 'string' && msg.includes('http proxy error')) return;
  origError(msg, opts);
};

/**
 * Static demo build (`vite build --mode demo`): everything the hosted demo needs ends up inside dist-demo, with
 * relative URLs so it runs from any folder or sub-path of any static host. The data files come from `npm run export:demo`.
 */
function demoSite(): Plugin {
  const dataDir = path.resolve(__dirname, 'public-demo/demo-data');
  return {
    name: 'azbioma-demo-site',
    transformIndexHtml(html) {
      return html
        .replace('href="/favicon.svg"', 'href="./favicon.svg"')
        // A sample site: keep it out of search results unless the owner removes this.
        .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
    },
    generateBundle() {
      if (!fs.existsSync(dataDir)) {
        throw new Error(`Demo data not found at ${dataDir}. Run "npm run export:demo" (in server/) first, or use "npm run build:demo" at the repo root.`);
      }
      for (const file of fs.readdirSync(dataDir)) {
        this.emitFile({ type: 'asset', fileName: `demo-data/${file}`, source: fs.readFileSync(path.join(dataDir, file)) });
      }
      this.emitFile({ type: 'asset', fileName: 'favicon.svg', source: fs.readFileSync(path.resolve(__dirname, 'public/favicon.svg')) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' });
      this.emitFile({
        type: 'asset', fileName: 'staticwebapp.config.json',
        source: JSON.stringify({ globalHeaders: { 'X-Robots-Tag': 'noindex, nofollow' }, routes: [{ route: '/demo-data/*', headers: { 'cache-control': 'public, max-age=300' } }] }, null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  customLogger: logger,
  plugins: [react(), ...(mode === 'demo' ? [demoSite()] : [])],
  // The demo shares Entra Spector's search/compare code with the server (a pure module under server/src/services).
  resolve: { alias: { '@server': path.resolve(__dirname, '../server/src/services') } },
  ...(mode === 'demo' ? { base: './', publicDir: false as const, build: { outDir: 'dist-demo', emptyOutDir: true } } : {}),
  server: {
    fs: { allow: [path.resolve(__dirname, '..')] },
    port: process.env.PORT ? Number(process.env.PORT) : 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        // The client boots faster than the API server, so the first few
        // requests hit a closed port. Answer them with a quiet 503 instead of
        // dumping ECONNREFUSED stack traces into the dev console — the UI
        // retries and works normally once the server is listening.
        configure: (proxy) => {
          proxy.on('error', (err: any, _req, res) => {
            const starting = err?.code === 'ECONNREFUSED';
            const socket = res as any;
            if (socket && typeof socket.writeHead === 'function' && !socket.headersSent) {
              socket.writeHead(503, { 'Content-Type': 'application/json' });
              socket.end(JSON.stringify({ error: starting ? 'API server is still starting' : err.message }));
            } else if (socket && typeof socket.destroy === 'function') {
              socket.destroy();
            }
          });
        },
      },
    },
  },
}));
