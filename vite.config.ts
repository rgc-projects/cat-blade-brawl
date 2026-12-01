import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  base: './',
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
