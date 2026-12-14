import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import http from 'http'
import path from 'path'
import { promisify } from 'util'
import zlib from 'zlib'

const gzip = promisify(zlib.gzip)

// Deja junto a cada asset su versión .gz (nivel 9). El backend la sirve tal cual
// (Infrastructure/Middleware/ArchivosPrecomprimidos.cs) en lugar de comprimir en
// cada petición con nivel Fastest. Por HTTP los navegadores solo aceptan gzip.
function precomprimirAssets(): Plugin {
  let carpetaAssets = ''
  return {
    name: 'lefarma-precomprimir-assets',
    apply: 'build',
    configResolved(config) {
      carpetaAssets = path.resolve(config.root, config.build.outDir, config.build.assetsDir)
    },
    async closeBundle() {
      if (!fs.existsSync(carpetaAssets)) return
      const archivos = fs
        .readdirSync(carpetaAssets)
        .filter((nombre) => /\.(js|mjs|css|svg|json|ttf|wasm)$/i.test(nombre))
      await Promise.all(
        archivos.map(async (nombre) => {
          const ruta = path.join(carpetaAssets, nombre)
          const original = await fs.promises.readFile(ruta)
          if (original.length < 1024) return
          const comprimido = await gzip(original, { level: 9 })
          if (comprimido.length < original.length) {
            await fs.promises.writeFile(`${ruta}.gz`, comprimido)
          }
        }),
      )
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const basePath = env.BASE_URL_PATH || '/'

  const versionFile = mode === 'staging' ? 'VERSION-STAGING' : 'VERSION'
  process.env.VITE_APP_VERSION = fs
    .readFileSync(path.resolve(__dirname, '..', versionFile), 'utf8')
    .trim()

  return {
    base: basePath,
    plugins: [react(), precomprimirAssets()],
    define: {
      __APP_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        // Solo se agrupa lo que el arranque necesita siempre y casi nunca cambia: su
        // hash sobrevive a los despliegues y el navegador no lo vuelve a bajar.
        // El resto (radix, shiki, formularios) lo reparte Vite según cada pantalla,
        // para que el login no cargue lo que no usa.
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-dom/client', 'react-router', 'react-router-dom'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    watch: {
      ignored: ['**/.*.tmpdir/**', '**/*.tmp'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5174',
        changeOrigin: true,
        agent: new http.Agent({ keepAlive: false }),
      },
    },
  },
  }
})