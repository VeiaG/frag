// What pages the docs have and what search engines see of them. The server imports this file
// as it is, so it depends on nothing.

/** File and address of the names that can't be either. */
const SLUGS: Record<string, string> = { '+': 'add', '*': 'multiply' }
export const slug = (name: string) => SLUGS[name] ?? name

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

export const NAMES = GROUPS.flatMap((g) => g.names)
export const pagePath = (name: string) => `/docs/${slug(name)}`
/** The name an address stands for. */
export const nameAt = (path: string) => NAMES.find((n) => pagePath(n) === path.replace(/\/+$/, '')) ?? ''

const TITLES: Record<string, string> = {
  gl_FragCoord: 'gl_FragCoord and uv in GLSL',
  '+': 'Adding in GLSL: move things',
  '*': 'Multiplying in GLSL: stretch things',
}
export const pageTitle = (name: string) => (name ? `${TITLES[name] ?? `${name}() in GLSL`} · Frag docs` : 'GLSL functions, live · Frag docs')

/** One or two sentences per page, for search results and link previews. */
export const DESCRIPTIONS: Record<string, string> = {
  '': 'What GLSL functions do, on live graphs you can edit: sin, fract, step, smoothstep, mix, pow and more. A cheat sheet for shaping functions.',
  gl_FragCoord: 'Where a pixel is in a fragment shader: from pixels to uv, why 0,0 is the bottom left corner, and why the mouse has to be flipped.',
  sin: 'See sin() in GLSL on a live graph: waves, pulsing with u_time, frequency, phase and amplitude, and why * 0.5 + 0.5 is everywhere.',
  cos: 'See cos() in GLSL on a live graph: how it differs from sin, moving in a circle, and color palettes made of three shifted waves.',
  fract: 'See fract() in GLSL on a live graph: repeat a pattern, tile the screen and make a timer that starts over every second.',
  mod: 'See mod() in GLSL on a live graph: repeat every so often, count stripes, pick every second one, and how it differs from fract.',
  abs: 'See abs() in GLSL on a live graph: mirror a shape, measure distance from a point, make bouncing motion and zigzags.',
  clamp: 'See clamp() in GLSL on a live graph: keep a value between two limits, and fit any number into 0…1 before using it.',
  min: 'See min() in GLSL on a live graph: a ceiling for a value, and how to keep only what two shapes have in common.',
  max: 'See max() in GLSL on a live graph: cut off negative values, and join two shapes into one.',
  step: 'See step() in GLSL on a live graph: hard edges, stripes, bars and blinking, and which argument goes first.',
  smoothstep: 'See smoothstep() in GLSL on a live graph: soft edges, soft lines, smooth motion, and why the first edge must be the smaller one.',
  mix: 'See mix() in GLSL on a live graph: blend two numbers or two colors, and use step, smoothstep, fract or sin to decide where.',
  '+': 'What adding does in a shader: outside a function it moves the result up, inside it moves the picture to the left. With live graphs.',
  '*': 'What multiplying does in a shader: taller outside, smaller inside, masks, and why the order of + and * matters. With live graphs.',
  pow: 'See pow() in GLSL on a live graph: bend a ramp, control contrast, sharpen a pulse, and why negative numbers break it.',
  sqrt: 'See sqrt() in GLSL on a live graph: the opposite of squaring, a quick start with a slow finish, and a round arch.',
}
