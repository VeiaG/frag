import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from 'next-themes'
import '@fontsource-variable/geist-mono'
import './index.css'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Toaster } from './components/ui/sonner'

const root = document.getElementById('root')!

function render(Page: ComponentType) {
  createRoot(root).render(
    <StrictMode>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="frag:theme">
        <ErrorBoundary>
          <Page />
        </ErrorBoundary>
        <Toaster position="bottom-center" />
      </ThemeProvider>
    </StrictMode>,
  )
}

/** The landing page (/) and the docs load without the editor, and never touch the saved files. */
async function main() {
  if (/^\/docs(\/|$)/.test(location.pathname)) return render((await import('./docs/DocsApp')).default)
  if (location.pathname === '/' && !location.hash.startsWith('#s=')) return render((await import('./landing/Landing')).default)
  const [app, session] = await Promise.all([import('./App'), import('./state/session')])
  render(app.default)
  await session.start().catch((e: unknown) => {
    console.error(e)
    root.textContent = "Frag couldn't open its storage in this browser. A private window or blocked site data can cause this."
  })
}

void main()
