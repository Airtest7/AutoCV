import { emptyProfile, type Profile } from '../lib/types'

export const pilot: Profile = {
  ...emptyProfile, firstName: 'Léa', lastName: 'Martin', email: 'lea@example.com', phone: '+33 6 00 00 00 00', birthDate: '2001-05-12', city: 'Lyon', country: 'FR',
  nationalities: ['FR'], licences: [{ type: 'CPL', authority: 'EASA' }], ir: 'me', atplTheory: true, uprt: true, medical: { cls: '1', expires: '', expiresSingle: '', limits: [] }, mcc: 'aps', training: 'integrated',
  totalHours: 205, picHours: 75, languages: { en: 5, fr: 6, de: 0 }, education: 'bac', heightCm: 170, declared: { echecAF: false },
}
