import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Loaded only by projects with a spatial lesson. A self-contained script also
// works from file:// without remote tile servers, import maps or a CDN.
export default defineConfig({
  publicDir: false,
  envPrefix: 'BAY_BUILD_',
  build: {
    outDir: 'public/pack-template',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/components/lesson/bay/spatial/scene.ts'),
      name: 'ChixinEstuary',
      formats: ['iife'],
      fileName: () => 'bay-scene.js',
    },
  },
})
