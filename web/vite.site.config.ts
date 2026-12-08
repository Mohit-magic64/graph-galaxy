import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// The public landing page (site/). Its own root and public folder, so a build never
// picks up the app's local per-user data in public/data.
export default defineConfig({
  root: fileURLToPath(new URL('./site', import.meta.url)),
  publicDir: 'public',
  base: './',
  build: {
    outDir: fileURLToPath(new URL('./dist-site', import.meta.url)),
    emptyOutDir: true,
  },
  server: { port: 5242, strictPort: true },
})
