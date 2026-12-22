/** Id of the file whose shader brought the graphics card down. It doesn't run again until asked. */
const KEY = 'frag:crashed'

export const hasCrashed = (id: string) => localStorage.getItem(KEY) === id
export const markCrashed = (id: string) => localStorage.setItem(KEY, id)
export const clearCrashed = () => localStorage.removeItem(KEY)
