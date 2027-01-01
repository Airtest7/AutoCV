import { isPilotJob, plainText, type Raw } from './posting'

/** Systèmes de recrutement que les compagnies utilisent. Chacun publie ses annonces sous une forme connue. */
export type Ats = 'greenhouse' | 'lever' | 'smartrecruiters' | 'workable' | 'personio' | 'recruitee' | 'workday' | 'bamboohr' | 'breezy' | 'teamtailor' | 'pinpoint' | 'rippling' | 'paylocity' | 'icims' | 'ultipro' | 'oracle' | 'adp' | 'eures' | 'jobtech' | 'jobbank' | 'findajob' | 'page'
export type Source = { ats: Ats; id: string }
/** Une annonce repérée dans une liste. Sans « text », il reste à ouvrir sa page. */
export type Lead = Omit<Raw, 'text'> & { text?: string; /** Adresse qui donne le texte, quand ce n'est pas la page elle-même. */ from?: string; /** Sur un service public de l'emploi, chaque annonce a son employeur. */ employer?: string }

const LINK: [Ats, RegExp, (m: RegExpMatchArray) => string][] = [
  ['greenhouse', /(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_(?:board|app)(?:\/js)?\?(?:[^"'\s]*&(?:amp;)?)?for=)?([\w-]+)/i, m => m[1]],
  ['lever', /jobs(\.eu)?\.lever\.co\/([\w.-]+)/i, m => (m[1] ? 'eu:' : '') + m[2]],
  ['smartrecruiters', /(?:careers|jobs)\.smartrecruiters\.com\/([\w-]+)/i, m => m[1]],
  ['workable', /apply\.workable\.com\/([\w-]+)/i, m => m[1]], ['workable', /https?:\/\/(?!www|apply|help|jobs)([\w-]+)\.workable\.com/i, m => m[1]],
  ['personio', /([\w-]+)\.jobs\.personio\.(?:de|com)/i, m => m[1]], ['recruitee', /https?:\/\/(?!www|docs|support|api)([\w-]+)\.recruitee\.com/i, m => m[1]],
  ['workday', /([\w-]+)\.(wd\d+)\.myworkdayjobs(?:-impl)?\.com\/(?:wday\/cxs\/[\w-]+\/)?(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)/i, m => `${m[1]}/${m[2]}/${m[3]}`],
  ['bamboohr', /https?:\/\/(?!www|help|app)([\w-]+)\.bamboohr\.com/i, m => m[1]], ['breezy', /https?:\/\/(?!www|app|help|assets)([\w-]+)\.breezy\.hr/i, m => m[1]],
  ['teamtailor', /https?:\/\/(?!www|app|support|career\.|images|scripts)([\w-]+(?:\.[a-z]{2})?)\.teamtailor\.com/i, m => m[1]], ['pinpoint', /https?:\/\/(?!www|app)([\w-]+)\.pinpointhq\.com/i, m => m[1]],
  ['rippling', /ats\.rippling\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?([\w-]+)/i, m => m[1]],
  ['paylocity', /recruiting\.paylocity\.com\/recruiting\/jobs\/All\/([0-9a-f-]{36})/i, m => m[1].toLowerCase()],
  ['icims', /https?:\/\/(?!www|media|cdn|images)([\w-]+)\.icims\.com/i, m => m[1]],
  ['ultipro', /(recruiting2?\.ultipro\.(?:com|ca))\/(\w+)\/JobBoard\/([0-9a-f-]{36})/i, m => `${m[1].toLowerCase()}/${m[2]}/${m[3].toLowerCase()}`],
  ['oracle', /([\w.-]+\.oraclecloud\.com)\/hcmUI\/CandidateExperience\/\w+\/sites\/([\w-]+)/i, m => `${m[1].toLowerCase()}/${m[2]}`],
  ['adp', /workforcenow\.adp\.com\/[^"'\s]*?[?&;]cid=([0-9a-f-]{36})(?:[^"'\s]*?ccId=([\w-]+))?/i, m => `${m[1]}/${m[2] ?? ''}`],
]
// Listes sans format public : la page se lit comme n'importe quel site.
const BOARDS = /^https:\/\/(?:[\w-]+\.applytojob\.com\/apply|jobs\.jobvite\.com\/[\w-]+|join\.com\/companies\/[\w-]+|[\w-]+\.zohorecruit\.(?:com|eu|in)\/jobs\/\w+|jobs\.dayforcehcm\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?(?!_next|cdn-cgi|api|mydayforce)[\w-]+\/[\w-]+|(?:www\.)?paycomonline\.net\/\S*(?:portal\/|clientkey=)\w+|[\w-]+\.(?:applynow\.net\.au|factorialhr\.com|softgarden\.io|homerun\.co|catsone\.com|isolvedhire\.com|applicantpro\.com|hrmdirect\.com|careerplug\.com)[^\s"']*|careers\.hireology\.com\/[\w-]+)/i
const NOT_A_BOARD = /^(?:embed|js|api|www|static|assets|widget|integrations?|js_board|wday|login|signin|jobs?|search|v1)$/i
export function atsOf(url: string): Source | null {
  for (const [ats, r, id] of LINK) { const m = url.match(r); if (m) { const v = id(m); if (!NOT_A_BOARD.test(v.split('/').at(-1)!)) return { ats, id: v } } }
  const b = url.match(BOARDS); return b ? { ats: 'page', id: b[0] } : null
}
export const keyOf = (s: Source) => `${s.ats}:${s.id.toLowerCase()}`

export type Fetched = { status: number; url: string; body: string }
export type Get = (url: string, init?: { json?: unknown; public?: boolean }) => Promise<Fetched>
const j = async (get: Get, url: string, json?: unknown, open = false) => { const r = await get(url, { json, public: open }); if (r.status >= 400) throw new Error(`HTTP ${r.status}`); return JSON.parse(r.body) as any }
const txt = async (get: Get, url: string, open = false) => { const r = await get(url, { public: open }); if (r.status >= 400) throw new Error(`HTTP ${r.status}`); return r.body }
const place = (...parts: unknown[]) => [...new Set(parts.flat().filter(x => typeof x === 'string' && x.trim()) as string[])].join(', ')
const cut = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi'))].map(m => m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim())

/** Chaque lecteur rend la liste des annonces. « wanted » évite d'ouvrir ce qui n'est pas un poste de pilote. */
export const READERS: Record<Exclude<Ats, 'page'>, (id: string, get: Get) => Promise<Lead[]>> = {
  greenhouse: async (id, get) => (await j(get, `https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`, undefined, true)).jobs.map((x: any) => ({ title: x.title, url: x.absolute_url, text: x.content ?? '', place: x.location?.name, posted: x.first_published ?? x.updated_at })),
  lever: async (id, get) => { const eu = id.startsWith('eu:'); return (await j(get, `https://api.${eu ? 'eu.' : ''}lever.co/v0/postings/${id.replace('eu:', '')}?mode=json`, undefined, true)).map((x: any) => ({ title: x.text, url: x.hostedUrl, place: x.categories?.location, country: x.country ?? undefined, posted: x.createdAt ? new Date(x.createdAt).toISOString() : undefined, text: [x.descriptionPlain, ...(x.lists ?? []).map((l: any) => `${l.text}\n${plainText(l.content)}`), x.additionalPlain].filter(Boolean).join('\n') })) },
  smartrecruiters: async (id, get) => {
    const out: Lead[] = []
    for (let offset = 0; offset < 500; offset += 100) {
      const r = await j(get, `https://api.smartrecruiters.com/v1/companies/${id}/postings?limit=100&offset=${offset}`, undefined, true)
      for (const x of r.content) out.push({ title: x.name, url: `https://jobs.smartrecruiters.com/${x.company?.identifier ?? id}/${x.id}`, from: `https://api.smartrecruiters.com/v1/companies/${id}/postings/${x.id}`, place: x.location?.fullLocation ?? place(x.location?.city, x.location?.region), country: x.location?.country, posted: x.releasedDate })
      if (offset + 100 >= r.totalFound) break
    }
    return out
  },
  workable: async (id, get) => ((await j(get, `https://apply.workable.com/api/v1/widget/accounts/${id}?details=true`, undefined, true)).jobs ?? []).map((x: any) => ({ title: x.title, url: x.url ?? x.shortlink, text: x.description ?? '', place: place(x.city, x.country), country: x.locations?.[0]?.countryCode, posted: x.published_on ?? x.created_at })),
  personio: async (id, get) => cut(await txt(get, `https://${id}.jobs.personio.de/xml?language=en`, true), 'position').map(x => ({ title: cut(x, 'name').find(n => !n.includes('<')) ?? '', url: `https://${id}.jobs.personio.de/job/${cut(x, 'id')[0]}`, place: cut(x, 'office')[0], posted: cut(x, 'createdAt')[0], text: cut(x, 'jobDescription').map(d => `${cut(d, 'name')[0] ?? ''}\n${cut(d, 'value')[0] ?? ''}`).join('\n') })),
  recruitee: async (id, get) => (await j(get, `https://${id}.recruitee.com/api/offers/`, undefined, true)).offers.map((x: any) => ({ title: x.title, url: x.careers_url, place: x.location ?? place(x.city, x.country), country: x.country_code, posted: x.published_at, text: `${x.description ?? ''}\n${x.requirements ?? ''}` })),
  workday: async (id, get) => {
    const [tenant, wd, site] = id.split('/'), base = `https://${tenant}.${wd}.myworkdayjobs.com`, seen = new Map<string, Lead>()
    for (const searchText of ['pilot', 'first officer', 'captain']) {
      const r = await j(get, `${base}/wday/cxs/${tenant}/${site}/jobs`, { appliedFacets: {}, limit: 20, offset: 0, searchText })
      for (const x of r.jobPostings ?? []) if (x.externalPath) seen.set(x.externalPath, { title: x.title ?? '', url: `${base}/${site}${x.externalPath}`, from: `${base}/wday/cxs/${tenant}/${site}${x.externalPath}`, place: /^\d+ loc/i.test(x.locationsText ?? '') ? undefined : x.locationsText })
    }
    return [...seen.values()]
  },
  bamboohr: async (id, get) => (await j(get, `https://${id}.bamboohr.com/careers/list`)).result.map((x: any) => ({ title: x.jobOpeningName, url: `https://${id}.bamboohr.com/careers/${x.id}`, from: `https://${id}.bamboohr.com/careers/${x.id}/detail`, place: place(x.location?.city, x.location?.state, x.atsLocation?.city, x.atsLocation?.state ?? x.atsLocation?.province, x.atsLocation?.country) })),
  breezy: async (id, get) => (await j(get, `https://${id}.breezy.hr/json`)).map((x: any) => ({ title: x.name, url: x.url, place: x.location?.name ?? place(x.location?.city, x.location?.country?.name), country: x.location?.country?.id, posted: x.published_date, text: x.description || undefined })),
  teamtailor: async (id, get) => cut(await txt(get, `https://${id}.teamtailor.com/jobs.rss`), 'item').map(x => ({ title: cut(x, 'title')[0] ?? '', url: cut(x, 'link')[0] ?? '', posted: cut(x, 'pubDate')[0], text: cut(x, 'description')[0] ?? '', place: place(cut(x, 'tt:city')[0], cut(x, 'tt:country')[0]) })),
  pinpoint: async (id, get) => (await j(get, `https://${id}.pinpointhq.com/postings.json`)).data.map((x: any) => ({ title: x.title, url: x.url ?? `https://${id}.pinpointhq.com${x.path}`, place: place(x.location?.city, x.location?.name, x.location?.province), text: ['description', 'key_responsibilities', 'skills_knowledge_expertise', 'benefits'].map(k => `${x[`${k}_header`] ?? ''}\n${x[k] ?? ''}`).join('\n') })),
  rippling: async (id, get) => { const r = await j(get, `https://api.rippling.com/platform/api/ats/v1/board/${id}/jobs`, undefined, true); return (Array.isArray(r) ? r : r.items ?? []).map((x: any) => ({ title: x.name, url: x.url ?? `https://ats.rippling.com/${id}/jobs/${x.uuid ?? x.id}`, place: x.workLocation?.label ?? x.locations?.[0]?.name })) },
  paylocity: async (id, get) => {
    const html = await txt(get, `https://recruiting.paylocity.com/recruiting/jobs/All/${id}`), m = html.match(/window\.pageData\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/)
    if (!m) throw new Error('liste illisible')
    return JSON.parse(m[1]).Jobs.filter((x: any) => !x.IsInternal).map((x: any) => ({ title: x.JobTitle, url: `https://recruiting.paylocity.com/Recruiting/Jobs/Details/${x.JobId}`, place: place(x.JobLocation?.City, x.JobLocation?.State, x.JobLocation?.Country) || x.LocationName, posted: x.PublishedDate }))
  },
  icims: async (id, get) => {
    const out = new Map<string, Lead>()
    for (const word of ['pilot', 'captain', 'first officer']) for (const a of links(await txt(get, `https://${id}.icims.com/jobs/search?ss=1&searchKeyword=${encodeURIComponent(word)}&in_iframe=1`), `https://${id}.icims.com/`)) {
      const m = a.url.match(/\/jobs\/(\d+)\/[^/]+\/job/); if (m) out.set(m[1], { title: a.text.replace(/^(?:job )?title:?\s*/i, ''), url: a.url.replace(/\?.*$/, ''), from: `${a.url.replace(/\?.*$/, '')}?in_iframe=1` })
    }
    return [...out.values()]
  },
  ultipro: async (id, get) => {
    const base = `https://${id.split('/').slice(0, 2).join('/')}/JobBoard/${id.split('/')[2]}`
    const r = await j(get, `${base}/JobBoardView/LoadSearchResults`, { opportunitySearch: { Top: 100, Skip: 0, QueryString: '', OrderBy: [{ Value: 'postedDateDesc', PropertyName: 'PostedDate', Ascending: false }], Filters: [] }, matchCriteria: { PreferredJobs: [], Educations: [], LicenseAndCertifications: [], Skills: [], hasNoLicenses: false, SkippedSkills: [] } })
    return r.opportunities.map((x: any) => ({ title: x.Title, url: `${base}/OpportunityDetail?opportunityId=${x.Id}`, place: place(x.Locations?.[0]?.Address?.City, x.Locations?.[0]?.Address?.State?.Code, x.Locations?.[0]?.Address?.Country?.Name), posted: x.PostedDate }))
  },
  oracle: async (id, get) => {
    const [host, site] = id.split('/'), r = await j(get, `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},keyword=pilot,limit=50`)
    return (r.items?.[0]?.requisitionList ?? []).map((x: any) => ({ title: x.Title, url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${x.Id}`, from: `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${x.Id}%22,siteNumber=${site}`, place: x.PrimaryLocation, country: x.PrimaryLocationCountry, posted: x.PostedDate }))
  },
  adp: async (id, get) => {
    const [cid, cc] = id.split('/'), base = 'https://workforcenow.adp.com/mascsr/default/careercenter/public/events/staffing/v1/job-requisitions', q = `cid=${cid}${cc ? `&ccId=${cc}` : ''}&lang=en_US&locale=en_US`
    return ((await j(get, `${base}?${q}&$top=100`)).jobRequisitions ?? []).map((x: any) => ({ title: x.requisitionTitle, url: `https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?${q}&jobId=${x.customFieldGroup?.stringFields?.find((f: any) => f.nameCode?.codeValue === 'ExternalJobID')?.stringValue ?? x.itemID}`, from: `${base}/${x.itemID}?${q}`, place: x.requisitionLocations?.[0]?.nameCode?.shortName, posted: x.postDate }))
  },
  // Services publics de l'emploi : ils regroupent les annonces de petits opérateurs qui n'ont pas de site de recrutement.
  eures: async (id, get) => {
    const out: Lead[] = []
    for (let page = 1; page <= 6; page++) {
      const r = await j(get, 'https://europa.eu/eures/api/jv-searchengine/public/jv-search/search', { resultsPerPage: 50, page, sortSearch: 'MOST_RECENT', keywords: [], publicationPeriod: null, occupationUris: [`http://data.europa.eu/esco/isco/${id}`], skillUris: [], requiredExperienceCodes: [], positionScheduleCodes: [], sectorCodes: [], educationAndQualificationLevelCodes: [], positionOfferingCodes: [], locationCodes: [], euresFlagCodes: [], otherBenefitsCodes: [], requiredLanguages: [], minNumberPost: null, sessionId: 'lecture', requestLanguage: 'en' })
      for (const x of r.jvs ?? []) { const country = Object.keys(x.locationMap ?? {})[0]; out.push({ title: x.title, url: `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(x.id)}?lang=en`, text: x.description ?? '', country: country === 'UK' ? 'GB' : country === 'EL' ? 'GR' : country, posted: x.creationDate ? new Date(x.creationDate).toISOString() : undefined, employer: x.employer?.name }) }
      if (page * 50 >= (r.numberRecords ?? 0)) break
    }
    return out
  },
  jobtech: async (id, get) => (await j(get, `https://jobsearch.api.jobtechdev.se/search?q=${id}&limit=100`, undefined, true)).hits.map((x: any) => ({ title: x.headline, url: x.webpage_url, text: x.description?.text ?? '', place: place(x.workplace_address?.municipality, x.workplace_address?.country), posted: x.publication_date, until: x.application_deadline, employer: x.employer?.name })),
  jobbank: async (id, get) => {
    const out = new Map<string, Lead>()
    for (let page = 1; page <= 4; page++) {
      const html = await txt(get, `https://www.jobbank.gc.ca/jobsearch/jobsearch?fn21=${id}&sort=D&page=${page}`), before = out.size
      for (const m of html.matchAll(/<article\b[\s\S]*?<\/article>/gi)) {
        const href = m[0].match(/\/jobsearch\/jobposting\/(\d+)/), part = (c: string) => plainText(m[0].match(new RegExp(`class="[^"]*\\b${c}\\b[^"]*"[^>]*>([\\s\\S]*?)</(?:span|li|div)>`, 'i'))?.[1] ?? '').split('\n').at(-1) ?? ''
        if (href) out.set(href[1], { title: part('noctitle'), url: `https://www.jobbank.gc.ca/jobsearch/jobposting/${href[1]}`, employer: part('business'), place: part('location').replace(/^location\s*/i, ''), country: 'CA' })
      }
      if (out.size === before) break
    }
    return [...out.values()]
  },
  findajob: async (id, get) => {
    const out = new Map<string, Lead>()
    for (const q of ['airline+pilot', 'first+officer', 'captain+aircraft']) for (const a of links(await txt(get, `https://findajob.dwp.gov.uk/search?q=${q}&sb=date`), 'https://findajob.dwp.gov.uk/')) { const m = a.url.match(/\/details\/(\d+)/); if (m && a.text) out.set(m[1], { title: a.text, url: `https://findajob.dwp.gov.uk/details/${m[1]}`, country: 'GB' }) }
    return [...out.values()]
  },
}

const LONG = ['jobDescription', 'description', 'qualifications', 'additionalInformation', 'ExternalDescriptionStr', 'ExternalQualificationsStr', 'ExternalResponsibilitiesStr', 'requisitionDescription', 'text', 'role']
/** Texte d'une annonce rendue en JSON : on garde les champs longs, sans connaître chaque format en détail. */
function longText(x: unknown, key = ''): string { return typeof x === 'string' ? (LONG.includes(key) && x.length > 40 ? x : '') : x && typeof x === 'object' ? Object.entries(x).map(([k, v]) => longText(v, k)).filter(Boolean).join('\n') : '' }

const attr = (s: string) => s.replace(/&amp;/g, '&').replace(/&#0?38;/g, '&').replace(/&#x2f;/gi, '/')
/** Liens d'une page, avec leur texte. */
const VAGUE = /^(?:(?:view |see |more |job |full )*details?|(?:read|learn|see|find out|view) more|more(?: info(?:rmation)?)?|apply(?: now| here| online)?|view(?: job| position| vacancy)?|en savoir plus|voir(?: l'offre| plus)?|postuler|mehr(?: erfahren| infos)?|ver m[aá]s|info)[ .»>…]*$/i
export function links(html: string, base: string): { url: string; text: string }[] {
  const out: { url: string; text: string }[] = []
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i), raw = attr((href?.[1] ?? href?.[2] ?? href?.[3] ?? '').trim()); if (!raw || /^(?:#|mailto:|tel:|javascript:)/i.test(raw)) continue
    let text = (plainText(m[2]).split('\n').find(l => /[a-z]{3}/i.test(l)) ?? m[1].match(/(?:aria-label|title)="([^"]+)"/i)?.[1] ?? '').slice(0, 180)
    // « Details », « Apply now » : le titre du poste est celui écrit juste au-dessus du lien.
    if (VAGUE.test(text.trim())) { const above = html.slice(Math.max(0, m.index - 2500), m.index), from = above.toLowerCase().lastIndexOf('</a>'), near = [...above.slice(from < 0 ? 0 : from).matchAll(/<(h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(h => plainText(h[2]).replace(/\s+/g, ' ').trim()).filter(h => h.length > 4 && h.length < 120); text = near.find(isPilotJob) ?? text }
    try { const url = new URL(raw, base); if (/^https?:$/.test(url.protocol)) out.push({ url: url.href.replace(/^http:/, 'https:'), text }) } catch { /* adresse mal formée */ }
  }
  return out
}
/** Toutes les listes d'offres connues que la page cite : liens, cadres et scripts. */
export function boardsIn(html: string): Source[] {
  const out = new Map<string, Source>()
  for (const m of html.matchAll(/https?:(?:\\?\/){2}[^\s"'<>\\]+(?:\\\/[^\s"'<>\\]+)*/g)) { const s = atsOf(attr(m[0].replace(/\\\//g, '/'))); if (s) out.set(keyOf(s), s) }
  return [...out.values()]
}
/** Annonces décrites en données structurées (schema.org/JobPosting), comme le demandent les moteurs de recherche. */
export type Found = Raw & { employer?: string }
export function structured(html: string, url: string): Found[] {
  const out: Found[] = [], visit = (x: any) => {
    if (Array.isArray(x)) return x.forEach(visit); if (!x || typeof x !== 'object') return
    if ([x['@type']].flat().includes('JobPosting')) {
      const a = [x.jobLocation].flat()[0]?.address ?? {}, c = typeof a.addressCountry === 'object' ? a.addressCountry?.name : a.addressCountry
      out.push({ title: String(x.title ?? x.name ?? ''), url: typeof x.url === 'string' && /^https/.test(x.url) ? x.url : url, text: [x.description, x.qualifications, x.experienceRequirements, x.responsibilities, x.skills].map(v => (typeof v === 'string' ? v : '')).join('\n'), place: typeof a === 'string' ? a : place(a.addressLocality, a.addressRegion, c), country: typeof c === 'string' ? c : undefined, posted: x.datePosted, until: x.validThrough, employer: typeof x.hiringOrganization === 'object' ? x.hiringOrganization?.name : undefined })
    } else { visit(x['@graph']); visit(x.itemListElement); visit(x.item) }
  }
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) try { visit(JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' '))) } catch { /* données invalides : le texte de la page suffit */ }
  return out
}
/** Texte d'une annonce à partir de ce que renvoie son adresse, JSON ou page. */
export function detail(lead: Lead, got: Fetched): Found {
  const s = got.body.trimStart()
  if (/^[[{]/.test(s)) try { const x = JSON.parse(s), info = x.jobPostingInfo ?? x.result?.jobOpening ?? {}; return { ...lead, text: longText(x), place: lead.place ?? info.location, country: lead.country || info.country?.descriptor || info.location?.addressCountry, posted: lead.posted ?? info.startDate ?? info.datePosted } } catch { /* pas du JSON */ }
  const ld = structured(got.body, lead.url)[0]
  if (ld && ld.text.length > 200) return { ...lead, ...ld, employer: lead.employer || ld.employer, title: lead.title || ld.title, url: lead.url, place: lead.place || ld.place, country: lead.country || ld.country }
  // UKG range le texte dans un script de la page.
  const ukg = got.body.match(/"Description":"((?:[^"\\]|\\.){200,})"/); if (ukg) try { return { ...lead, text: JSON.parse(`"${ukg[1]}"`) } } catch { /* suite */ }
  return { ...lead, text: got.body.replace(/<(header|footer|nav|form)\b[\s\S]*?<\/\1>/gi, ' ') }
}
