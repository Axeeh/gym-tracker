import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

// Emit dist/sw.js with the precache list for the current build so the app works
// offline at the gym. Cache version changes whenever any build asset or public file
// changes, replacing older service workers automatically.
// Navigation requests try the network first (Netlify may inject headers/scripts),
// falling back to the precached shell only when offline or slow. Never overwrite the
// cached HTML at runtime without matching its hashed assets, or offline loads open blank.
function serviceWorker(): Plugin {
  return {
    name: 'scheda-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicFiles = readdirSync(new URL('./public', import.meta.url)).filter(
        (f) => !f.startsWith('.'),
      )
      const files = ['./', ...Object.keys(bundle), ...publicFiles].map((f) =>
        f === './' ? f : `./${f}`,
      )
      // Hash public file contents too so regenerated icons with the same name bust the cache
      const hash = createHash('sha256').update(files.join('|'))
      for (const f of publicFiles) hash.update(readFileSync(new URL(`./public/${f}`, import.meta.url)))
      hash.update(readFileSync(new URL('./index.html', import.meta.url)))
      const version = hash.digest('hex').slice(0, 10)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource(version, files),
      })
    },
  }
}

function swSource(version: string, files: string[]) {
  return `// Generated at build time — do not edit manually.
const CACHE = 'scheda-${version}'
const FILES = ${JSON.stringify(files)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// ignoreVary prevents Vary headers (e.g. Origin) from causing offline cache misses
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    // Network first with a 3-second timeout, falling back to the precached shell
    const fresh = fetch('./', { cache: 'no-cache' })
    const slow = new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => caches.match('./', { cacheName: CACHE, ignoreVary: true }))
    event.respondWith(
      Promise.race([
        // Offline: serve the precached shell immediately without waiting 3 seconds
        fresh.catch(() => caches.match('./', { cacheName: CACHE, ignoreVary: true })),
        slow.then((hit) => hit || fresh),
      ])
        .then((res) => res || caches.match('./', { cacheName: CACHE, ignoreVary: true })),
    )
    return
  }
  event.respondWith(caches.match(req, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(req)))
})
`
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  // Preserve symlinked node_modules (used with node_modules.nosync on iCloud-synced Macs)
  resolve: { preserveSymlinks: true },
  server: { port: 5180 },
  preview: { port: 5181 },
})
