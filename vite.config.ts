import { defineConfig, Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { rgcGameVitePlugin } from '@rgc/game-kit/vite';
import rgcConfig from './rgc.config';

function devRecordingSavePlugin(): Plugin {
  return {
    name: 'dev-recording-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/save-recording', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }
        const urlObj = new URL(req.url ?? '/', 'http://localhost');
        const rawName = urlObj.searchParams.get('name') ?? 'recording.webm';
        const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
        const outDir = path.resolve(__dirname, 'releases');
        fs.mkdirSync(outDir, { recursive: true });
        const outPath = path.join(outDir, safeName);
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const buf = Buffer.concat(chunks);
          fs.writeFileSync(outPath, buf);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, path: outPath, bytes: buf.length }));
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [rgcGameVitePlugin(rgcConfig), devRecordingSavePlugin()],
  resolve: {
    alias: {
      '@core': path.resolve(__dirname, 'src/core'),
      '@render': path.resolve(__dirname, 'src/render'),
      '@platform': path.resolve(__dirname, 'src/platform'),
    },
  },
  server: {
    port: 5175,
    strictPort: true,
    open: false,
  },
});
