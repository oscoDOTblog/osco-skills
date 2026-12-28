import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
export default defineConfig(({ mode }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [vue()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // The offline review build is bundled into a single local file after compilation.
    ...(mode === 'offline'
      ? { assetsInlineLimit: 1000000, rollupOptions: { output: { inlineDynamicImports: true } } }
      : {}),
  },
}))
