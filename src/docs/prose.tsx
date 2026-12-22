import type { ComponentProps, ReactNode } from 'react'
import { Code, Curve, Steps, Time } from './Block'
import { Picture } from './Picture'
import { hasPage, pagePath } from './pages'

const slug = (children: ReactNode) => String(children).toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')

/** One sentence under the title: what the function does. */
const Lead = ({ children }: { children: ReactNode }) => <div className="text-lg leading-8 text-muted-foreground [&>p]:mt-2">{children}</div>

/** Small blocks next to each other, each with a line about it. */
const Pairs = ({ children }: { children: ReactNode }) => <div className="mt-2 grid gap-x-5 gap-y-3 sm:grid-cols-2">{children}</div>

function InlineCode({ children }: { children?: ReactNode }) {
  const text = String(children)
  const code = (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.85em] whitespace-nowrap">
      <Code>{text}</Code>
    </code>
  )
  // The name of another function leads to its page.
  return hasPage(text) && pagePath(text) !== location.pathname ? <a href={pagePath(text)} className="underline decoration-muted-foreground/60 underline-offset-4 hover:decoration-foreground">{code}</a> : code
}

/** What the .mdx pages can use without importing. */
export const components = {
  h1: (p: ComponentProps<'h1'>) => <h1 className="font-mono text-3xl font-semibold tracking-tight" {...p} />,
  h2: (p: ComponentProps<'h2'>) => <h2 id={slug(p.children)} className="mt-14 scroll-mt-20 text-xl font-semibold tracking-tight" {...p} />,
  p: (p: ComponentProps<'p'>) => <p className="mt-3 leading-7" {...p} />,
  ul: (p: ComponentProps<'ul'>) => <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-7 marker:text-muted-foreground" {...p} />,
  a: (p: ComponentProps<'a'>) => <a className="underline underline-offset-4 hover:text-foreground" {...p} />,
  code: InlineCode,
  Lead,
  Pairs,
  Curve,
  Time,
  Steps,
  Picture,
}
