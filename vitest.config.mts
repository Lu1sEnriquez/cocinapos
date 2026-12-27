import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: [
      'src/domain/**/*.test.ts',
      'src/utils/**/*.test.ts',
      'src/data/**/*.test.ts',
      'cloudflare/menu-worker/src/**/*.test.ts',
    ],
  },
});
