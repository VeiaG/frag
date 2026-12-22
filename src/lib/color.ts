export type Color = [r: number, g: number, b: number]

export const toHex = (c: readonly number[]) =>
  `#${c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`

/** Two decimals: short enough to read in code. */
export const fromHex = (hex: string) => [1, 3, 5].map((i) => Number((parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(2))) as Color

/** 1 → "1.0": what GLSL calls a float. */
export const float = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v))
