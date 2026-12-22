import { useState } from 'react'
import { useTheme } from 'next-themes'
import { ArrowRight, Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { GitHubLink, GitHubMark, REPO_URL } from '@/components/GitHubLink'
import { Code, Curve, Plot } from '@/docs/Block'
import { Picture } from '@/docs/Picture'
import { GROUPS, pagePath } from '@/docs/toc'
import { Clock } from '@/playground/clock'
import { usedBefore } from '@/state/used'

const APP = '/app'

/** One typical curve for each function of the docs. */
const CURVES: Record<string, string> = {
  sin: 'sin(x * 12.6) * 0.5 + 0.5',
  cos: 'cos(x * 12.6) * 0.5 + 0.5',
  fract: 'fract(x * 4.0)',
  mod: 'mod(floor(x * 9.0), 3.0) / 2.0',
  abs: 'abs(x * 2.0 - 1.0)',
  clamp: 'clamp(x * 3.0 - 1.0, 0.0, 1.0)',
  min: 'min(x, 1.0 - x) * 2.0',
  max: 'max(sin(x * 12.6), 0.0)',
  step: 'step(0.5, x)',
  smoothstep: 'smoothstep(0.2, 0.8, x)',
  pow: 'pow(x, 4.0)',
  sqrt: 'sqrt(x)',
}

export default function Landing() {
  const back = usedBefore()
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-6">
          <a href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-6" /> Frag
          </a>
          <span className="ml-auto" />
          <a href="/docs" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            Docs
          </a>
          <GitHubLink />
          <ThemeButton />
          <a href={APP} className={cn(buttonVariants({ size: 'sm' }), 'ml-1')}>
            {back ? 'Your files' : 'Open Frag'} <ArrowRight />
          </a>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-x-12 gap-y-8 px-6 pt-14 pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-20">
          <div>
            <p className="text-sm text-muted-foreground">Free · open source · nothing to install</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Type a function.
              <br />
              See what it does.
            </h1>
            <p className="mt-5 max-w-md text-lg leading-8 text-pretty text-muted-foreground">
              Frag is a playground for learning GLSL, the language of shaders. Change a number and watch the curve, the colors and the picture follow.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <a href={APP} className={cn(buttonVariants({ size: 'lg' }), 'px-4')}>
                Open the playground <ArrowRight />
              </a>
              <a href="/docs" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'px-4')}>
                What functions do
              </a>
            </div>
          </div>
          <div>
            <Curve expr="sin(x * n - u_time) * height + 0.5" knobs={{ n: [12.6, 0, 40], height: [0.5, 0, 1, 0.01] }} y={[-0.2, 1.2]} />
            <p className="mt-2.5 text-center text-xs text-muted-foreground">This is live: change the code or drag a slider.</p>
          </div>
        </section>

        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">One function, or the whole picture</h2>
            <div className="mt-6 grid gap-x-8 gap-y-10 lg:grid-cols-2">
              <div>
                <h3 className="font-medium">A function</h3>
                <p className="mt-1 leading-7 text-muted-foreground">A graph, a strip with the brightness or color, and a slider for every number you want to turn.</p>
                <Curve colors={{ a: [0.2, 0.3, 0.9], b: [1, 0.4, 0.2] }} expr="mix(a, b, smoothstep(0.3, 0.7, x))" y={[-0.2, 1.2]} />
              </div>
              <div>
                <h3 className="font-medium">A shader</h3>
                <p className="mt-1 leading-7 text-muted-foreground">Real GLSL ES 3.00, compiled by your browser. Any function inside it can be opened as a graph in its own tab.</p>
                <Picture expr="vec3(uv, 0.6) * step(0.1, fract(uv.x * 8.0))" />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">Pieces that shaders are made of</h2>
          <p className="mt-2 max-w-2xl leading-7 text-muted-foreground">A page for each: what it does, what it goes well with and where it is easy to trip over. With graphs you can edit.</p>
          <Functions />
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="flex flex-col items-start gap-5 rounded-2xl border bg-card p-8 sm:flex-row sm:items-center">
            <div className="flex-1">
              <h2 className="text-xl font-semibold tracking-tight">Start with an empty file</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">Everything you write is saved in this browser. A link holds the whole code, so sharing needs no account. Sign in only if you want your files on every device.</p>
            </div>
            <a href={APP} className={cn(buttonVariants({ size: 'lg' }), 'px-4')}>
              Open Frag <ArrowRight />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-6 py-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <img src="/favicon.svg" alt="" className="size-5" /> Frag
          </span>
          <a href="/docs" className="hover:text-foreground">
            Docs
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-foreground">
            <GitHubMark /> Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}

function Functions() {
  const [clock] = useState(() => new Clock())
  return (
    <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {GROUPS.flatMap((g) => g.names)
        .filter((n) => CURVES[n])
        .map((n) => (
          <li key={n}>
            <a href={pagePath(n)} className="block overflow-hidden rounded-xl border bg-background transition-colors hover:border-foreground/30">
              <span className="block border-b bg-card px-3 py-2 font-mono text-sm">
                <Code>{`${n}()`}</Code>
              </span>
              <Plot bare input={{ expr: CURVES[n], axis: 'x', sliders: {}, x: [0, 1], y: [-0.15, 1.15] }} clock={clock} className="pointer-events-none h-28" />
            </a>
          </li>
        ))}
    </ul>
  )
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme !== 'light'
  return (
    <Button variant="ghost" size="icon-sm" aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}
