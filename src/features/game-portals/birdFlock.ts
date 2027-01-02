// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Wotori Movako
// Shared verbatim by BirdVerse and the Ekza Space host. A frame cannot
// choose download locations. No game save or account data goes to Hub.
const hub = 'https://hub.ekza.io/birdverse/'
export interface FlightModel {
  species: string
  latin: string
  en: string
  ru: string
  zh: string
  credit: string
  author: string
  kind: 'model' | 'texture' | 'rig' | 'animation'
  habitat: 'ridge' | 'river'
  revision: number
  bytes: number
  sha256: string
  span: number
  license: 'CC0-1.0'
}

export function validModel(value: unknown): value is FlightModel {
  if (!value || typeof value !== 'object') return false
  const b = value as FlightModel
  return typeof b.species === 'string' && /^[a-z]{2,40}-[a-z]{2,40}$/.test(b.species) &&
    typeof b.sha256 === 'string' && /^[0-9a-f]{64}$/.test(b.sha256) &&
    (b.habitat === 'ridge' || b.habitat === 'river') &&
    ['model','texture','rig','animation'].includes(b.kind) &&
    b.license === 'CC0-1.0' && Number.isFinite(b.span) && b.span >= 0.1 && b.span <= 4 &&
    Number.isInteger(b.bytes) && b.bytes > 0 && b.bytes <= 2 * 1024 * 1024 &&
    Number.isSafeInteger(b.revision) && b.revision > 0 &&
    [b.latin,b.en,b.ru,b.zh,b.credit,b.author].every(s => typeof s === 'string' && s.length > 0 && s.length <= 120)
}

async function download(path: string, limit: number, signal: AbortSignal) {
  const local = new AbortController()
  const cancel = () => local.abort()
  const timer = setTimeout(cancel, 10000)
  signal.addEventListener('abort',cancel,{once:true})
  try {
    if (signal.aborted) throw new Error()
    const result = await fetch(hub + path, { signal: local.signal, credentials: 'omit',
      cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' })
    if (!result.ok || !result.body || Number(result.headers.get('Content-Length')) > limit) throw new Error()
    const reader = result.body.getReader()
    const bytes = new Uint8Array(limit)
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return bytes.slice(0,size)
      if (size + value.byteLength > limit) {
        await reader.cancel()
        throw new Error()
      }
      bytes.set(value,size)
      size += value.byteLength
    }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
  }
}

export async function streamBirds(send: (message: object) => void, signal: AbortSignal, preferred?: string) {
  const raw = await download('manifest.json', 1024 * 1024, signal)
  const manifest = JSON.parse(new TextDecoder().decode(raw))
  if (manifest?.version !== 1 || !Array.isArray(manifest.birds) || manifest.birds.length > 1000) return
  const pool: FlightModel[] = manifest.birds.filter(validModel)
  if (!pool.length) return
  // Rotate a bounded sample on each visit. A link from a species page
  // always puts that model first, even once the collection grows.
  const start = Math.floor(Math.random() * pool.length)
  const order = [...pool.slice(start), ...pool.slice(0,start)]
  const selected = order.findIndex(b => b.species === preferred)
  if (selected > 0) order.unshift(...order.splice(selected,1))
  const remaining = { ridge: 3, river: 3 }
  const seen = new Set<string>()
  let budget = 8 * 1024 * 1024
  let attempts = 10
  for (const model of order) {
    if (signal.aborted || !attempts || !budget) return
    if (!remaining[model.habitat] || budget < model.bytes || seen.has(model.species)) continue
    seen.add(model.species)
    attempts--
    budget -= model.bytes
    try {
      const bytes = await download(model.sha256 + '.glb',model.bytes,signal)
      if (bytes.length !== model.bytes) continue
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
      if (Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('') !== model.sha256 || signal.aborted) continue
      send({ type:'birdverse:model', model, bytes })
      remaining[model.habitat]--
    } catch { /* An unavailable or withdrawn edition leaves native rigs in place. */ }
  }
}
