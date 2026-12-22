import { useEffect } from 'react'
import { useTheme } from 'next-themes'
import { BookOpen, Link } from 'lucide-react'
import { toast } from 'sonner'
import { FileMenu } from '@/components/FileMenu'
import { Files } from '@/components/Files'
import { SettingsButton } from '@/components/Settings'
import { Button } from '@/components/ui/button'
import { useCodeTheme } from '@/playground/editorSettings'
import { Playground } from '@/playground/Playground'
import { clearCrashed, hasCrashed, markCrashed } from '@/state/crash'
import { duplicateDoc, openFiles, shareDoc, useSession } from '@/state/session'

export default function App() {
  const screen = useSession((s) => s.screen)
  const open = useSession((s) => s.open)
  const { resolvedTheme } = useTheme()
  const mode = resolvedTheme === 'light' ? 'light' : 'dark'
  useCodeTheme(mode)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.code !== 'KeyS') return
      e.preventDefault()
      e.stopPropagation()
      const id = useSession.getState().open?.id
      if (!id) return
      if (!e.shiftKey) toast('Everything is saved as you type', { id: 'saved', description: 'Ctrl+Shift+S keeps this version and continues in a copy.' })
      else if (!e.repeat) duplicateDoc(id, true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  if (screen === 'files') return <Files />
  if (!open) return null
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        <a
          href="/"
          aria-label="All files"
          title="All files"
          className="rounded-md p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(e) => {
            if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            openFiles()
          }}
        >
          <img src="/favicon.svg" alt="" className="size-6" />
        </a>
        <FileMenu key={open.id} id={open.id} name={open.name} />
        <span className="ml-auto" />
        <Button variant="ghost" size="icon-sm" aria-label="Docs" title="What the functions do" nativeButton={false} render={<a href="/docs" target="_blank" rel="noreferrer" />}>
          <BookOpen />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Copy link" title="Copy a link that holds the whole code" onClick={() => shareDoc()}>
          <Link />
        </Button>
        <SettingsButton />
      </header>
      <Playground
        key={open.id}
        store={open.store}
        theme={mode}
        startStopped={hasCrashed(open.id)}
        onCrash={() => markCrashed(open.id)}
        onRun={clearCrashed}
      />
    </div>
  )
}
