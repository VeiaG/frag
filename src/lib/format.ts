const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "just now", "5 minutes ago", "yesterday"… */
export function ago(t: number): string {
  const min = Math.round((t - Date.now()) / 60000)
  if (min > -1) return 'just now'
  if (min > -60) return relative.format(min, 'minute')
  if (min > -60 * 24) return relative.format(Math.round(min / 60), 'hour')
  return relative.format(Math.round(min / 60 / 24), 'day')
}

/** "12 KB", "1.4 MB". */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}
