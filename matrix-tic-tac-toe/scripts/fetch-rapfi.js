/**
 * Regenerates the committed Rapfi engine files (https://github.com/dhbloo/rapfi, GPL-3.0) in
 * public/rapfi/. Builds do not run this; it records where the files came from and how they changed.
 *
 * The prebuilt WebAssembly comes from gomocalc.com. Every download is checked against a pinned
 * SHA-256, so a changed upstream file stops the script.
 *
 * The upstream data package is 40 MB because it holds networks for three rule sets. The game
 * only plays freestyle five in a row, so the other rule sets are dropped, leaving about 10 MB.
 *
 * Usage: node scripts/fetch-rapfi.js [--from <folder with the three upstream files>]
 */
import { createHash } from 'crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEST = join(ROOT, 'public', 'rapfi')
const BASE_URL = process.env.RAPFI_WASM_BASE_URL || 'https://gomocalc.com/build'

const GLUE = 'rapfi-single-simd128.js'
const WASM = 'rapfi-single-simd128.wasm'
const DATA = 'rapfi.data'

const UPSTREAM_SHA256 = {
  [GLUE]: '3b74607aac203d6033c3455c31af319e6a190e84aa54cc6955bc982b0e5aa052',
  [WASM]: 'e9ad428a43d6f99c2f5394ddfd05a7e6132408fb85463477a5a9aa173a12c386',
  [DATA]: '2fa58b1c9e005a7b39bbddb798097a8f1ff9ceaba4c9339d87ba7d324b9d846d'
}

const UNUSED_NETWORKS = /renju|standard/
const FILE_TABLE = /\{files:\[([^\]]*)\],remote_package_size:\d+\}/

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')

async function readUpstream(name, fromDir) {
  let buffer
  if (fromDir) {
    buffer = readFileSync(join(fromDir, name))
  } else {
    console.log(`fetch-rapfi: downloading ${name}`)
    const response = await fetch(`${BASE_URL}/${name}`)
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
    buffer = Buffer.from(await response.arrayBuffer())
  }
  const actual = sha256(buffer)
  if (actual !== UPSTREAM_SHA256[name]) {
    throw new Error(`${name}: SHA-256 is ${actual}, expected ${UPSTREAM_SHA256[name]}`)
  }
  return buffer
}

/** Drop the unused networks from the data package and from the glue's file table. */
function keepFreestyleOnly(glueSource, data) {
  const table = glueSource.match(FILE_TABLE)
  if (!table) throw new Error('Could not find the file table in the Rapfi glue')
  const entries = [...table[1].matchAll(/\{filename:"([^"]+)",start:(\d+),end:(\d+)\}/g)]
    .map(([, filename, start, end]) => ({ filename, bytes: data.subarray(Number(start), Number(end)) }))

  const kept = entries
    .filter(({ filename }) => !UNUSED_NETWORKS.test(filename))
    .map((entry) => (entry.filename.endsWith('.toml')
      ? { ...entry, bytes: removeUnusedWeights(entry.bytes) }
      : entry))

  let offset = 0
  const files = kept.map(({ filename, bytes }) => {
    const start = offset
    offset += bytes.length
    return `{filename:"${filename}",start:${start},end:${offset}}`
  })
  return {
    glue: glueSource.replace(FILE_TABLE, `{files:[${files.join(',')}],remote_package_size:${offset}}`),
    data: Buffer.concat(kept.map(({ bytes }) => bytes))
  }
}

function removeUnusedWeights(bytes) {
  const toml = bytes.toString('utf8').replace(
    /^\[\[model\.evaluator\.weights\]\]\r?\n(?:weight_file\w* = .*\r?\n)+/gm,
    (block) => (UNUSED_NETWORKS.test(block) ? '' : block)
  )
  return Buffer.from(toml, 'utf8')
}

async function main() {
  const fromIndex = process.argv.indexOf('--from')
  const fromDir = fromIndex === -1 ? null : process.argv[fromIndex + 1]

  const [glue, wasm, data] = await Promise.all([GLUE, WASM, DATA].map((name) => readUpstream(name, fromDir)))
  const trimmed = keepFreestyleOnly(glue.toString('utf8'), data)
  const output = { [GLUE]: Buffer.from(trimmed.glue, 'utf8'), [WASM]: wasm, [DATA]: trimmed.data }

  mkdirSync(DEST, { recursive: true })
  for (const [name, buffer] of Object.entries(output)) {
    writeFileSync(join(DEST, name), buffer)
    console.log(`fetch-rapfi: wrote ${name} (${(buffer.length / 1e6).toFixed(1)} MB)`)
  }
}

main().catch((error) => {
  console.error(`fetch-rapfi: ${error.message}`)
  process.exit(1)
})
