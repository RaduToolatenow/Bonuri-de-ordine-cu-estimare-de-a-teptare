/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// D-001: locally Vite proxies /api to NestJS; in production NestJS serves this build.
// D-011: Vitest runs the component tests in jsdom.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.tsx'],
    setupFiles: ['./vitest.setup.ts'],
  },
});
