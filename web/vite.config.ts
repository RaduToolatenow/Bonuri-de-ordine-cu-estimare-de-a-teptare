import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// D-001: locally Vite proxies /api to NestJS; in production NestJS serves this build.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
