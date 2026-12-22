// A link holds the whole document: JSON → deflate → base64url in the URL hash. No server sees it.

import { deserialize, type SDoc } from '@/playground/doc'

export interface Shared {
  name: string
  data: SDoc
}

/** More than anyone writes by hand; stops a tiny link from unpacking into gigabytes. */
const MAX_BYTES = 1_000_000

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) {
      void reader.cancel()
      throw new Error('Too big')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

export async function encodeShare(s: Shared): Promise<string> {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify({ n: s.name, d: s.data })), new CompressionStream('deflate-raw'))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function decodeShare(hash: string): Promise<Shared | null> {
  try {
    const raw = atob(hash.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = await pipe(Uint8Array.from(raw, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'))
    const s = JSON.parse(new TextDecoder().decode(bytes)) as { n?: unknown; d?: unknown }
    if (!deserialize(s.d)) return null
    const name = typeof s.n === 'string' ? s.n.trim().slice(0, 100) : ''
    return { name: name || 'Shared', data: s.d as SDoc }
  } catch {
    return null
  }
}
