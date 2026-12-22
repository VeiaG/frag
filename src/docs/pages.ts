// The map of the docs. A function gets a link as soon as pages/<name>.mdx exists.

import type { ComponentType } from 'react'

/** File and address of the names that can't be either. */
const SLUGS: Record<string, string> = { '+': 'add', '*': 'multiply' }
const slug = (name: string) => SLUGS[name] ?? name

export const GROUPS: { title: string; text: string; names: string[] }[] = [
  { title: 'Find the pixel', text: 'Where on the screen am I?', names: ['gl_FragCoord'] },
  { title: 'Repeat', text: 'The same thing over and over.', names: ['sin', 'cos', 'fract', 'mod'] },
  { title: 'Mirror', text: 'Two equal halves.', names: ['abs'] },
  { title: 'Limit', text: 'Not lower than this, not higher than that.', names: ['clamp', 'min', 'max'] },
  { title: 'Switch', text: 'From one value to another, suddenly or smoothly.', names: ['step', 'smoothstep'] },
  { title: 'Blend', text: 'Something between two values.', names: ['mix'] },
  { title: 'Move and stretch', text: 'Put the result where you need it.', names: ['+', '*'] },
  { title: 'Bend', text: 'Make a straight line lean to one side.', names: ['pow', 'sqrt'] },
]

const FILES = import.meta.glob<{ default: ComponentType<{ components?: object }> }>('./pages/*.mdx')

const NAMES = GROUPS.flatMap((g) => g.names)

export const hasPage = (name: string) => NAMES.includes(name) && Object.hasOwn(FILES, `./pages/${slug(name)}.mdx`)
export const loadPage = async (name: string) => (await FILES[`./pages/${slug(name)}.mdx`]()).default
export const pagePath = (name: string) => `/docs/${slug(name)}`
/** The name an address stands for. */
export const nameAt = (path: string) => NAMES.find((n) => pagePath(n) === path.replace(/\/$/, '')) ?? ''
