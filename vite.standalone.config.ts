import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

/** IIFE 在 file:// 下直接打开时浏览器无 Node 的 process，需在 bundle 最前注入 */
const PROCESS_POLYFILL =
  'typeof process>"u"&&(globalThis.process={env:{NODE_ENV:"production",IS_MP_BUILD:""}});';

export default defineConfig({
  mode: 'production',
  // Per-installation settings are added to the exported HTML, never to the shared player.
  envPrefix: 'PACK_BUILD_',
  plugins: [react()],
  publicDir: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'process.env.IS_MP_BUILD': JSON.stringify(''),
  },
  build: {
    outDir: 'public/pack-template',
    // The local phone and relief bundles share this output directory.
    emptyOutDir: false,
    minify: true,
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
        intro: PROCESS_POLYFILL,
      },
    },
  },
});
