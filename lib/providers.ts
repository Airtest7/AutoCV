/** Serveurs d'envoi relevés sur les pages d'aide de Google, Apple et Yahoo le 2027-01-01. */
export type Provider = 'gmail' | 'icloud' | 'yahoo' | 'outlook' | 'autre'
export const SERVERS: Partial<Record<Provider, { host: string; port: number }>> = {
  gmail: { host: 'smtp.gmail.com', port: 465 }, icloud: { host: 'smtp.mail.me.com', port: 587 }, yahoo: { host: 'smtp.mail.yahoo.com', port: 465 },
}
export function providerOf(address: string): Provider | null {
  const d = address.trim().toLowerCase().split('@')[1] ?? ''
  if (!/\.[a-z]{2,}$/.test(d)) return null
  if (d === 'gmail.com' || d === 'googlemail.com') return 'gmail'
  if (['icloud.com', 'me.com', 'mac.com'].includes(d)) return 'icloud'
  if (/^(yahoo\.[a-z.]+|ymail\.com|rocketmail\.com)$/.test(d)) return 'yahoo'
  return /^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(d) ? 'outlook' : 'autre'
}
