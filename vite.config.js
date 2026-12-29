import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import process from 'node:process';
import { fileURLToPath } from 'url';
import { localApiPlugin } from './scripts/local-api.mjs';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    // Servers sharing this cache invalidate each other's modules.
    cacheDir: process.env.HELIX_VITE_CACHE || 'node_modules/.vite',
    plugins: [react(), localApiPlugin()],
    define: {
      // Preserve the actual browser revision across deployments and long-lived tabs.
      'import.meta.env.MEMBER_PERFORMANCE_RELEASE': JSON.stringify(
        process.env.VERCEL_ENV === 'production' && process.env.HELIX_PERFORMANCE !== 'off'
          ? process.env.VERCEL_GIT_COMMIT_SHA || '' : ''
      ),
    },
    resolve: {
      alias: {
        "@components": path.resolve(currentDirectory, './src/libs/components'),
        "@libs": path.resolve(currentDirectory, './src/libs'),
        "@": path.resolve(currentDirectory, './src'),
      },
    },
  };
});
