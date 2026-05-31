import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'public/pack-template',
    emptyOutDir: true,
    lib: {
      entry: resolve(__dirname, 'src/standalone/main.ts'),
      name: 'FmvPlayer',
      formats: ['iife'],
      fileName: () => 'player.js',
    },
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        assetFileNames: 'player.css',
      },
    },
  },
});
