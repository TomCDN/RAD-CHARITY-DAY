import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  /*
   *  Relatieve basis, zodat de build ook werkt als de site niet in de
   *  hoofdmappen van de domeinnaam staat (bijvoorbeeld op een preview-url).
   */
  base: './',
  build: {
    outDir: 'dist'
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/ws': {
        target: 'ws://127.0.0.1:3001',
        ws: true
      }
    }
  }
});
