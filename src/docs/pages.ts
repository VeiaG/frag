// The pages themselves. A function gets a link as soon as pages/<name>.mdx exists and toc.ts lists it.

import type { ComponentType } from 'react'
import { NAMES, slug } from './toc'

export { GROUPS, nameAt, pagePath } from './toc'

const FILES = import.meta.glob<{ default: ComponentType<{ components?: object }> }>('./pages/*.mdx')

export const hasPage = (name: string) => NAMES.includes(name) && Object.hasOwn(FILES, `./pages/${slug(name)}.mdx`)
export const loadPage = async (name: string) => (await FILES[`./pages/${slug(name)}.mdx`]()).default
