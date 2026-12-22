// Remembers that this browser has files, for the landing page: it doesn't open the storage itself.

const KEY = 'frag:used'

export function markUsed(used: boolean) {
  try {
    if (used) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // No storage, nothing to remember.
  }
}

export function usedBefore(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
