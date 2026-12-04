import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Client-side SPA. Vitest reads the `test` block from this same file.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
