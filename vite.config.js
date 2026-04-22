import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  // Proxy API requests to local server when developing locally
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api/': {
        target: 'http://localhost:3100',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: 'dist',
    rollupOptions: {
      // Mark Node.js built-ins as external so they're not bundled
      external: [
        'child_process',
        'crypto',
        'fs',
        'fs/promises',
        'path',
        'http',
        'https',
        'url',
        'util',
        'stream',
        'events',
        'os',
        'net',
        'tls',
        'zlib',
        'querystring',
        'string_decoder',
        'timers',
        'dgram',
        'dns',
      ],
    },
  },
  // Don't try to bundle server-side code
  optimizeDeps: {
    exclude: ['api'],
  },
});
