import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 7000,
    proxy: {
      '/api': {
        target: 'http://localhost:7500',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:7500',
        changeOrigin: true
      }
    }
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-v2-[hash].js`,
        chunkFileNames: `assets/[name]-v2-[hash].js`,
        assetFileNames: `assets/[name]-v2-[hash].[ext]`
      }
    }
  }
});
