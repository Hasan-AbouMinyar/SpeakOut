// The e2e server: the app's own Vite config (same /api middleware and proxies), on its own port, without HMR,
// and with its own deps cache. Other edits in the folder then never reload a page mid-test, and the dev server on :5179
// is left alone.
import { defineConfig, mergeConfig, type ConfigEnv, type UserConfig } from 'vite'
import app from '../vite.config'

const E2E_PORT = 5180 // = playwright.config.ts

export default defineConfig((env: ConfigEnv) => mergeConfig((app as (e: ConfigEnv) => UserConfig)(env), {
  cacheDir: 'node_modules/.vite-e2e',
  server: { port: E2E_PORT, strictPort: true, hmr: false, watch: null },
}))
