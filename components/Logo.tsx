import { NAME } from '../lib/brand'

/** Un W dont la seconde moitié est une coche qui décolle : c'est envoyé. */
export const Mark = ({ size = 30, className }: { size?: number; className?: string }) => <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#0b1a2c" /><g fill="none" strokeWidth="6.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 25 20.5 43 29 28" stroke="#fff" /><path d="M29 28 37 43 53 17" stroke="#ffb31a" /></g></svg>
export const Logo = ({ size }: { size?: number }) => <span className="logo"><Mark size={size} /><span>{NAME}</span></span>
