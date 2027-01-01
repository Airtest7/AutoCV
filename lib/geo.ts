export const EEA = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IS','IE','IT','LV','LI','LT','LU','MT','NL','NO','PL','PT','RO','SK','SI','ES','SE']

const names = { fr: new Intl.DisplayNames(['fr'], { type: 'region' }), en: new Intl.DisplayNames(['en'], { type: 'region' }) }
export const countryName = (code: string, lang: 'fr' | 'en' = 'fr') => names[lang].of(code) ?? code

const CODES = 'AF ZA AL DZ DE AD AO AG SA AR AM AU AT AZ BS BH BD BB BE BZ BJ BT BY BO BA BW BR BN BG BF BI KH CM CA CV CL CN CY CO KM CG CD KR CR CI HR CU DK DJ DM EG AE EC ER ES EE SZ US ET FJ FI FR GA GM GE GH GR GD GT GN GQ GW GY HT HN HU IN ID IQ IR IE IS IL IT JM JP JO KZ KE KG KI KW LA LS LV LB LR LY LI LT LU MK MG MY MW MV ML MT MA MH MU MR MX FM MD MC MN ME MZ MM NA NR NP NI NE NG NO NZ OM UG UZ PK PW PS PA PG PY NL PE PH PL PT QA CF DO CZ RO GB RU RW KN SM VC LC SB SV WS ST SN RS SC SL SG SK SI SO SD SS LK SE CH SR SY TJ TW TZ TD TH TL TG TO TT TN TM TR TV UA UY VU VA VE VN YE ZM ZW'.split(' ')
export const countries = (lang: 'fr' | 'en' = 'fr') => CODES.map(code => ({ code, name: countryName(code, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang))

const REGION: [string, string][] = [
  ['Europe', `${EEA.join(' ')} GB CH AL AD BY BA GE AM AZ GI GG JE IM FO KS XK MC MD ME MK RS RU SM TR UA VA GL`], ['Amérique du Nord', 'US CA PM BM'],
  ['Amérique latine et Caraïbes', 'AG AR AW BB BL BO BQ BR BS BZ CL CO CR CU CW DM DO EC FK GD GF GP GT GY HN HT JM KN KY LC MF MQ MS MX NI PA PE PR PY SR SV SX TC TT UY VC VE VG VI'],
  ['Moyen-Orient', 'AE BH IL IQ IR JO KW LB OM PS QA SA SY YE'], ['Asie', 'AF BD BN BT CN HK ID IN JP KG KH KP KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN'], ['Océanie', 'AU NZ PG FJ NC PF WF VU SB WS TO KI TV NR PW FM MH CK NU GU MP AS NF'],
]
/** Ce qui n'est pas listé au-dessus est en Afrique. */
export const regionOf = (code: string) => (code ? REGION.find(([, l]) => l.split(' ').includes(code))?.[0] ?? 'Afrique' : '')
export const REGIONS = [...REGION.map(([n]) => n), 'Afrique'].sort((a, b) => a.localeCompare(b, 'fr'))

/** Un ressortissant de l'EEE peut travailler dans toute la zone : inutile de le lui demander. */
export function workZones(nationalities: string[], extra: string[]) {
  const zones = new Set([...nationalities, ...extra])
  if (nationalities.some(n => EEA.includes(n))) zones.add('EU')
  if (nationalities.includes('CH')) zones.add('EU')
  if (zones.has('EU')) EEA.forEach(c => zones.add(c))
  return zones
}
