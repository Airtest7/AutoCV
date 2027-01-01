import type { Profile } from './types'

/** Mise en page d'un CV ou d'une lettre, choisie par le candidat. Partagée entre le navigateur et le serveur. */
export const MODELS = { sobre: ['Sobre', 'Clean'], bandeau: ['Bandeau', 'Banner'], colonne: ['Colonne', 'Sidebar'], marge: ['Marge', 'Margin'], centre: ['Classique', 'Classic'] } as const
export type Model = keyof typeof MODELS
export const FONTS = { inter: ['Inter', 'Inter'], plex: ['IBM Plex Sans', 'IBMPlexSans'], montserrat: ['Montserrat', 'Montserrat'], b612: ['B612, la police des écrans Airbus', 'B612'], serif: ['Source Serif', 'SourceSerif4'], garamond: ['Garamond', 'EBGaramond'] } as const
export type Font = keyof typeof FONTS
export const COLORS = ['#12233b', '#1456d9', '#0b7285', '#1f7a4d', '#8a5a00', '#b3261e', '#6b2d5c', '#1d1d1f']
export type Style = { model: Model; font: Font; /** Couleur des titres, du bandeau ou de la colonne. */ color: string; /** Taille du texte, en points. */ size: number; /** Espacement, 1 par défaut. */ space: number; margin: number; photo: boolean; /** Réduit un peu le texte pour tenir sur une page. */ fit: boolean; paper: 'a4' | 'letter'; caps: boolean }
export const baseStyle: Style = { model: 'sobre', font: 'inter', color: '#1456d9', size: 10, space: 1, margin: 50, photo: false, fit: true, paper: 'a4', caps: false }
/** Point de départ de chaque modèle : choisir un modèle règle aussi la police et la couleur qui vont avec. */
export const PRESETS: Record<Model, Partial<Style>> = {
  sobre: { font: 'inter', color: '#1456d9', caps: false }, bandeau: { font: 'montserrat', color: '#12233b', caps: false }, colonne: { font: 'plex', color: '#12233b', caps: false },
  marge: { font: 'plex', color: '#0b7285', caps: false }, centre: { font: 'garamond', color: '#1d1d1f', caps: true },
}
/** Au Canada, aux États-Unis, au Mexique et aux Philippines, on imprime au format Letter. */
export const styleFor = (p: Pick<Profile, 'country'>): Style => ({ ...baseStyle, paper: ['US', 'CA', 'MX', 'PH'].includes(p.country) ? 'letter' : 'a4' })

const between = (v: unknown, low: number, high: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : or)
export function cleanStyle(x: unknown, or: Style = baseStyle): Style {
  const o = (x ?? {}) as Record<string, unknown>, one = <K extends string>(v: unknown, from: Record<K, unknown>, d: K) => (typeof v === 'string' && Object.hasOwn(from, v) ? (v as K) : d), yes = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  return { model: one(o.model, MODELS, or.model), font: one(o.font, FONTS, or.font), color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color.toLowerCase() : or.color, size: between(o.size, 8, 13, or.size), space: between(o.space, .6, 1.6, or.space), margin: between(o.margin, 28, 80, or.margin), photo: yes(o.photo, or.photo), fit: yes(o.fit, or.fit), caps: yes(o.caps, or.caps), paper: o.paper === 'letter' || o.paper === 'a4' ? o.paper : or.paper }
}

export const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
const light = (c: number[]) => { const [r, g, b] = c.map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b }
/** Une couleur trop claire est assombrie pour rester lisible sur du papier blanc. */
export function readable(hex: string): [number, number, number] { let c = channels(hex); for (let i = 0; i < 30 && 1.05 / (light(c) + .05) < 4.5; i++) c = c.map(v => v * .93) as typeof c; return c }
/** Texte blanc ou sombre, selon le fond choisi. */
export const onColor = (hex: string): [number, number, number] => (1.05 / (light(channels(hex)) + .05) >= 4 ? [1, 1, 1] : [.08, .1, .13])
