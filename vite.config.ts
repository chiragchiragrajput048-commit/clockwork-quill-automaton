import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5189,
    strictPort: true,
    host: '127.0.0.1',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
