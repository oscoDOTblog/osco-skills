import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { localStoriesPlugin } from './local-stories.mjs'
import { localUploadsPlugin } from './local-uploads.mjs'

const storiesDir =
  process.env.SHORTS_DIR || fileURLToPath(new URL('../stories', import.meta.url))
const envFile = process.env.IMMRIA_ENV_FILE || fileURLToPath(new URL('../.env.local', import.meta.url))

export default defineConfig(({ mode }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [vue(), localStoriesPlugin(storiesDir), localUploadsPlugin(storiesDir, envFile)],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // The offline review build is bundled into a single local file after compilation.
    ...(mode === 'offline'
      ? { assetsInlineLimit: 1000000, rollupOptions: { output: { inlineDynamicImports: true } } }
      : {}),
  },
}))
