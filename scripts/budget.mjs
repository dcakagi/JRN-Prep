// The size gates, run by `npm run check` after the build: the script the browser downloads, and everything the
// app keeps for offline use. Plain numbers, so that growth is a decision and not an accident.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'dist')
const SCRIPT_GZIP = 100 * 1024, OFFLINE = 3.5 * 1024 * 1024

const files = []
const walk = dir => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); statSync(p).isDirectory() ? walk(p) : files.push(p) } }
walk(dist)
const js = files.filter(f => /assets[\\/].*\.js$/.test(f) && !/workbox/.test(f))
const script = js.reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0)
const offline = files.filter(f => /\.(js|css|html|json|png|webp)$/.test(f)).reduce((n, f) => n + statSync(f).size, 0)
const kb = n => `${(n / 1024).toFixed(1)} KB`
console.log(`script ${kb(script)} gzip (gate ${kb(SCRIPT_GZIP)}); offline ${(offline / 1048576).toFixed(2)} MB (gate ${(OFFLINE / 1048576).toFixed(1)} MB)`)
let bad = false
if (script > SCRIPT_GZIP) { console.error('the script is over its gate'); bad = true }
if (offline > OFFLINE) { console.error('what is kept offline is over its gate'); bad = true }
process.exit(bad ? 1 : 0)
