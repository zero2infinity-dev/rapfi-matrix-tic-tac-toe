/**
 * Classic worker that runs the Rapfi WebAssembly engine and speaks its Piskvork protocol.
 * It has no imports because the Emscripten glue needs importScripts.
 */
/* global Rapfi */

const GLUE_FILE = 'rapfi-single-simd128.js'
const DATA_FILE = 'rapfi.data'
const WASM_PAGES_PER_MB = 16

let engine = null
let pendingMove = null

function onStdout(line) {
  if (!pendingMove) return
  const text = String(line).trim()
  const move = text.match(/^(\d+),(\d+)$/)
  if (!move && !text.startsWith('ERROR')) return
  const { resolve, reject } = pendingMove
  pendingMove = null
  if (move) resolve({ col: Number(move[1]), row: Number(move[2]) })
  else reject(new Error(text))
}

/** Download the engine's networks here, because the glue's own download never reports a failure. */
async function downloadData(url, onProgress) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Rapfi data: HTTP ${response.status}`)
  const total = Number(response.headers.get('content-length'))
  if (!response.body || !total) return response.arrayBuffer()

  const reader = response.body.getReader()
  const chunks = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    onProgress(Math.min(1, loaded / total))
  }
  return new Blob(chunks).arrayBuffer()
}

async function load({ engineDir }, onProgress) {
  const data = await downloadData(engineDir + DATA_FILE, onProgress)
  importScripts(engineDir + GLUE_FILE)
  engine = await Rapfi({
    locateFile: (file) => engineDir + file,
    getPreloadedPackage: () => data,
    onReceiveStdout: onStdout,
    onReceiveStderr: (line) => console.error('[Rapfi]', line),
    wasmMemory: new WebAssembly.Memory({
      initial: 64 * WASM_PAGES_PER_MB,
      maximum: 512 * WASM_PAGES_PER_MB
    })
  })
}

function findMove({ gridSize, stones, thinkTimeMs }) {
  return new Promise((resolve, reject) => {
    pendingMove = { resolve, reject }
    const position = stones.map(({ row, col, own }) => `${col},${row},${own ? 1 : 2}`).join(' ')
    ;[
      `START ${gridSize}`,
      'INFO RULE 0', // Freestyle: five or more in a row wins
      'INFO THREAD_NUM 1',
      'INFO STRENGTH 100',
      `INFO TIMEOUT_TURN ${thinkTimeMs}`,
      `YXBOARD ${position} DONE`,
      'YXNBEST 1'
    ].forEach((command) => engine.sendCommand(command))
  })
}

self.onmessage = async ({ data: { id, type, payload } }) => {
  try {
    const result = type === 'load'
      ? await load(payload, (fraction) => self.postMessage({ id, type: 'progress', payload: fraction }))
      : await findMove(payload)
    self.postMessage({ id, type: 'result', payload: result })
  } catch (error) {
    self.postMessage({ id, type: 'error', payload: error?.message || String(error) })
  }
}
