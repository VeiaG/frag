import { useEffect, useRef } from 'react'
import { useTheme } from 'next-themes'
import { Check, Settings as Gear } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { monaco } from '@/glsl/language'
import { THEMES } from '@/glsl/themes'
import { useEditorSettings } from '@/playground/editorSettings'
import { chosenTheme, FONT_SIZES, useSettings, type Mode } from '@/state/settings'

export function SettingsButton() {
  const chosen = useRef<HTMLButtonElement>(null)
  return (
    <Dialog onOpenChange={(open) => !open && useSettings.setState({ preview: null })}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Settings" title="Settings" />}>
        <Gear />
      </DialogTrigger>
      <DialogContent className="gap-5 p-5 sm:max-w-3xl" initialFocus={chosen}>
        <DialogTitle>Settings</DialogTitle>
        <Body chosen={chosen} />
      </DialogContent>
    </Dialog>
  )
}

function Body({ chosen }: { chosen: React.RefObject<HTMLButtonElement | null> }) {
  const { resolvedTheme, setTheme } = useTheme()
  const mode: Mode = resolvedTheme === 'light' ? 'light' : 'dark'
  const current = useSettings((s) => chosenTheme(s, mode))
  const fontSize = useSettings((s) => s.fontSize)
  const bracketColors = useSettings((s) => s.bracketColors)
  const preview = (id: string | null) => useSettings.setState({ preview: id })

  const step = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const items = [...e.currentTarget.querySelectorAll('button')]
    items[(items.indexOf(document.activeElement as HTMLButtonElement) + by + items.length) % items.length].focus()
  }

  return (
    <div className="grid grid-cols-[13rem_1fr] gap-5">
      <div className="flex flex-col gap-3">
        <Choice
          label="Appearance"
          value={mode}
          options={[['dark', 'Dark'], ['light', 'Light']]}
          onChange={(v) => {
            preview(null)
            setTheme(v)
          }}
        />
        <div
          role="radiogroup"
          aria-label="Code theme"
          className="-mx-2 flex flex-col"
          onKeyDown={step}
          onMouseLeave={() => preview(null)}
          onBlur={() => preview(null)}
        >
          {THEMES.filter((t) => t.mode === mode).map((t) => (
            <button
              key={t.id}
              ref={t.id === current ? chosen : undefined}
              type="button"
              role="radio"
              aria-checked={t.id === current}
              tabIndex={t.id === current ? 0 : -1}
              className="flex h-8 items-center justify-between rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted aria-checked:font-medium"
              onMouseEnter={() => preview(t.id)}
              onFocus={() => preview(t.id)}
              onClick={() => useSettings.setState({ [mode]: t.id })}
            >
              {t.name}
              {t.id === current ? <Check className="size-4" /> : null}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Sample />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Choice label="Font size" value={String(fontSize)} options={FONT_SIZES.map((n) => [String(n), String(n)])} onChange={(v) => useSettings.setState({ fontSize: Number(v) })} />
          <Choice
            label="Colored brackets"
            value={bracketColors ? 'on' : 'off'}
            options={[['on', 'On'], ['off', 'Off']]}
            onChange={(v) => useSettings.setState({ bracketColors: v === 'on' })}
          />
        </div>
      </div>
    </div>
  )
}

interface ChoiceProps {
  label: string
  value: string
  options: [value: string, text: string][]
  onChange: (value: string) => void
}

function Choice({ label, value, options, onChange }: ChoiceProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <ToggleGroup aria-label={label} variant="outline" size="sm" spacing={0} value={[value]} onValueChange={(v: unknown[]) => v[0] && onChange(v[0] as string)}>
        {options.map(([v, text]) => (
          <ToggleGroupItem key={v} value={v} className="px-2.5 text-xs">
            {text}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

const SAMPLE = `#version 300 es
precision highp float;

uniform float u_time;
const float SPEED = 0.5;
out vec4 outColor;

// A soft wave between 0 and 1.
float wave(float x) {
  return 0.5 + 0.5 * sin(x);
}

void main() {
  vec2 uv = gl_FragCoord.xy / 400.0;
  float w = wave(uv.x + u_time * SPEED);
  if (w > 0.9) discard;
  outColor = vec4(uv, w, 1.0);
}`

/** The real editor, so it shows exactly what the code will look like. */
function Sample() {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  useEffect(() => {
    const model = monaco.editor.createModel(SAMPLE, 'glsl')
    const e = monaco.editor.create(host.current!, {
      model,
      readOnly: true,
      domReadOnly: true,
      tabIndex: -1,
      automaticLayout: true,
      fontFamily: "'Geist Mono Variable', monospace",
      'semanticHighlighting.enabled': true,
      minimap: { enabled: false },
      folding: false,
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 10,
      renderLineHighlight: 'none',
      occurrencesHighlight: 'off',
      matchBrackets: 'never',
      hover: { enabled: 'off' },
      contextmenu: false,
      scrollBeyondLastLine: false,
      overviewRulerLanes: 0,
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true,
      padding: { top: 12, bottom: 12 },
      scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
    })
    editor.current = e
    return () => {
      editor.current = null
      e.dispose()
      model.dispose()
    }
  }, [])
  useEditorSettings(editor)
  return <div ref={host} aria-label="Preview" className="h-[26rem] overflow-hidden rounded-lg border" />
}
