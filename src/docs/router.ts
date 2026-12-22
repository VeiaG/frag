// Moving between the pages of the docs without loading everything again.

import { useEffect, useLayoutEffect, useState, type ComponentType } from 'react'
import { hasPage, loadPage, nameAt } from './pages'
import { pageTitle } from './toc'

export interface Page {
  /** Empty for the list of all pages. */
  name: string
  Content: ComponentType<{ components?: object }> | null
  /** Where to scroll once it is on the screen. */
  y: number
}

export async function openPage(path: string, y = 0): Promise<Page> {
  const name = nameAt(path)
  return hasPage(name) ? { name, Content: await loadPage(name), y } : { name: '', Content: null, y }
}

const savedY = () => (history.state as { y?: number } | null)?.y ?? 0
/** The first page, with the place where a reload found it. */
export const firstPage = () => openPage(location.pathname, savedY())

/** The docs link under the pointer, unless the browser should handle it itself. */
function docsLink(e: Event): string | null {
  const a = (e.target as Element).closest?.('a')
  if (!a || a.target || a.origin !== location.origin || !/^\/docs(\/|$)/.test(a.pathname)) return null
  return a.pathname
}

export function usePage(first: Page): Page {
  const [page, setPage] = useState(first)

  useEffect(() => {
    history.scrollRestoration = 'manual'
    let latest = 0
    let timer = 0
    const remember = () => {
      clearTimeout(timer)
      history.replaceState({ y: scrollY }, '')
    }
    // The old page stays until the new one is here.
    const go = async (path: string, push: boolean) => {
      const mine = ++latest
      clearTimeout(timer)
      try {
        const next = await openPage(path, push ? 0 : savedY())
        if (mine !== latest) return
        if (push) {
          remember()
          history.pushState({ y: 0 }, '', path)
        }
        setPage(next)
      } catch {
        // A new version was published and the old file is gone.
        location.href = path
      }
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const path = docsLink(e)
      if (!path) return
      e.preventDefault()
      if (path === location.pathname) {
        latest++
        scrollTo(0, 0)
      } else void go(path, true)
    }
    const onHover = (e: Event) => {
      const path = docsLink(e)
      if (path) openPage(path).catch(() => {})
    }
    const onBack = () => void go(location.pathname, false)
    const onScroll = () => {
      clearTimeout(timer)
      timer = window.setTimeout(remember, 100)
    }
    document.addEventListener('click', onClick)
    document.addEventListener('pointerover', onHover)
    document.addEventListener('focusin', onHover)
    addEventListener('popstate', onBack)
    addEventListener('scroll', onScroll, { passive: true })
    return () => {
      latest++
      clearTimeout(timer)
      document.removeEventListener('click', onClick)
      document.removeEventListener('pointerover', onHover)
      document.removeEventListener('focusin', onHover)
      removeEventListener('popstate', onBack)
      removeEventListener('scroll', onScroll)
    }
  }, [])

  useLayoutEffect(() => {
    scrollTo(0, page.y)
    document.title = pageTitle(page.name)
  }, [page])

  return page
}
