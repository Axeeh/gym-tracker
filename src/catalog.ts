import type { Exercise } from './types'
import type { IconKey } from './icons'
import { uid } from './logic'

// Catalogo degli esercizi tra cui scegliere quando crei o modifichi la scheda.
// Serie, obiettivo, recupero e aumento sono valori di partenza, modificabili dopo.

export type Group = 'petto' | 'schiena' | 'spalle' | 'bicipiti' | 'tricipiti' | 'gambe' | 'addome'

export const GROUPS: { key: Group; label: string }[] = [
  { key: 'petto', label: 'Petto' },
  { key: 'schiena', label: 'Schiena' },
  { key: 'spalle', label: 'Spalle' },
  { key: 'bicipiti', label: 'Bicipiti' },
  { key: 'tricipiti', label: 'Tricipiti' },
  { key: 'gambe', label: 'Gambe' },
  { key: 'addome', label: 'Addome' },
]

export type CatalogItem = {
  id: string
  name: string
  group: Group
  icon: IconKey
  target: number | null
  sets: number
  rest: number
  step: number
  bodyweight?: boolean
  // Nomi alternativi o sinonimi usati solo nella ricerca del catalogo
  aliases?: string[]
}

// [id, nome, gruppo, icona, obiettivo, serie, recupero, aumento, corpo libero, sinonimi]
type Row = [
  string,
  string,
  Group,
  IconKey,
  number | null,
  number,
  number,
  number,
  boolean?,
  string[]?,
]

const ROWS: Row[] = [
  // Petto
  ['panca-piana', 'Panca piana con bilanciere', 'petto', 'panca-piana', 8, 4, 150, 2.5, false, ['bench press', 'flat bench', 'distensioni']],
  ['panca-piana-manubri', 'Panca piana con manubri', 'petto', 'panca-piana', 10, 3, 120, 2, false, ['spinte piana', 'distensioni']],
  ['spinte-inclinata', 'Spinte manubri inclinata', 'petto', 'panca-inclinata', 8, 3, 120, 2, false, ['panca inclinata manubri']],
  ['panca-inclinata', 'Panca inclinata con bilanciere', 'petto', 'panca-inclinata', 8, 3, 150, 2.5, false, ['incline bench']],
  ['panca-piana-multipower', 'Panca piana al multipower', 'petto', 'panca-piana', 8, 3, 120, 2.5, false, ['smith machine']],
  ['panca-inclinata-multipower', 'Panca inclinata al multipower', 'petto', 'panca-inclinata', 8, 3, 120, 2.5, false, ['smith machine']],
  ['panca-declinata', 'Panca declinata con bilanciere', 'petto', 'panca-piana', 8, 3, 120, 2.5, false, ['decline bench']],
  ['spinte-declinata', 'Spinte manubri declinata', 'petto', 'panca-piana', 10, 3, 120, 2, false, ['panca declinata manubri']],
  ['chest-press', 'Chest press', 'petto', 'chest-press', 8, 3, 120, 5],
  ['chest-press-inclinata', 'Chest press inclinata', 'petto', 'chest-press', 10, 3, 120, 5, false, ['incline chest press']],
  ['croci-manubri', 'Croci con manubri', 'petto', 'croci', 12, 3, 90, 2, false, ['fly', 'aperture']],
  ['croci-inclinata', 'Croci con manubri su inclinata', 'petto', 'croci', 12, 3, 90, 2, false, ['fly inclinata', 'aperture']],
  ['croci-cavo', 'Croci ai cavi', 'petto', 'croci', 12, 3, 90, 2, false, ['cable fly', 'crossover']],
  ['croci-cavi-alti', 'Croci ai cavi dall’alto', 'petto', 'croci', 12, 3, 90, 2, false, ['cavi alti', 'crossover']],
  ['croci-cavi-bassi', 'Croci ai cavi dal basso', 'petto', 'croci', 12, 3, 90, 2, false, ['cavi bassi', 'low to high']],
  ['pectoral-machine', 'Pectoral machine', 'petto', 'croci', 12, 3, 90, 5, false, ['pec deck', 'butterfly']],
  ['pullover-manubrio', 'Pullover con manubrio', 'petto', 'panca-piana', 12, 3, 90, 2],
  ['dip', 'Dip alle parallele', 'petto', 'dip', 10, 3, 120, 2.5, true],
  ['piegamenti', 'Piegamenti', 'petto', 'piegamenti', 15, 3, 60, 0, true, ['push up', 'flessioni']],
  ['piegamenti-declinati', 'Piegamenti declinati', 'petto', 'piegamenti', 12, 3, 60, 0, true, ['push up declinati', 'flessioni']],

  // Schiena
  ['trazioni', 'Trazioni', 'schiena', 'trazioni', null, 3, 150, 2.5, true, ['pull up', 'sbarra']],
  ['trazioni-supine', 'Trazioni presa supina', 'schiena', 'trazioni', null, 3, 150, 2.5, true, ['chin up', 'sbarra']],
  ['trazioni-neutre', 'Trazioni presa neutra', 'schiena', 'trazioni', null, 3, 150, 2.5, true, ['pull up', 'sbarra']],
  ['trazioni-assistite', 'Trazioni assistite', 'schiena', 'trazioni', 10, 3, 120, 5, false, ['assisted pull up', 'easy power']],
  ['australian-pull-up', 'Australian pull-up', 'schiena', 'trazioni', 12, 3, 90, 0, true, ['trazioni orizzontali', 'inverted row', 'trx']],
  ['lat-machine', 'Lat machine', 'schiena', 'lat', 10, 3, 120, 5, false, ['dorsali', 'lat pulldown']],
  ['lat-presa-stretta', 'Lat machine presa stretta', 'schiena', 'lat', 10, 3, 120, 5, false, ['triangolo', 'lat pulldown']],
  ['lat-presa-inversa', 'Lat machine presa inversa', 'schiena', 'lat', 10, 3, 120, 5, false, ['lat supina', 'lat pulldown']],
  ['lat-unilaterale', 'Lat machine unilaterale', 'schiena', 'lat', 10, 3, 90, 2.5, false, ['single arm pulldown', 'cavo']],
  ['pulley-basso', 'Pulley basso', 'schiena', 'rematore', 10, 3, 120, 5, false, ['cable row', 'rematore cavo']],
  ['pulley-presa-larga', 'Pulley presa larga', 'schiena', 'rematore', 10, 3, 120, 5, false, ['wide grip row', 'rematore cavo']],
  ['rematore', 'Rematore alla macchina', 'schiena', 'rematore', 10, 3, 120, 2.5, false, ['vertical row', 'seated row']],
  ['low-row', 'Low row alla macchina', 'schiena', 'rematore', 10, 3, 120, 5, false, ['dorsali', 'rematore basso']],
  ['high-row', 'High row alla macchina', 'schiena', 'rematore', 10, 3, 120, 5, false, ['dorsal machine', 'rematore alto']],
  ['rematore-bilanciere', 'Rematore con bilanciere', 'schiena', 'rematore', 8, 4, 150, 2.5, false, ['barbell row', 'bent over row']],
  ['rematore-pendlay', 'Pendlay row', 'schiena', 'rematore', 6, 4, 150, 2.5, false, ['rematore bilanciere']],
  ['t-bar-row', 'T-bar row', 'schiena', 'rematore', 8, 3, 120, 2.5, false, ['rematore t bar', 'landmine row']],
  ['rematore-manubrio', 'Rematore con manubrio', 'schiena', 'rematore', 10, 3, 90, 2, false, ['dumbbell row', 'rematore singolo']],
  ['rematore-panca', 'Rematore su panca inclinata', 'schiena', 'rematore', 10, 3, 90, 2, false, ['chest supported row', 'seal row']],
  ['pulldown-braccia-tese', 'Pulldown a braccia tese', 'schiena', 'pushdown', 12, 3, 90, 4, false, ['pullover cavo', 'straight arm pulldown']],
  ['stacco', 'Stacco da terra', 'schiena', 'stacco', 5, 3, 180, 5, false, ['deadlift']],
  ['rack-pull', 'Rack pull', 'schiena', 'stacco', 6, 3, 150, 5, false, ['mezzo stacco']],
  ['iperestensioni', 'Iperestensioni lombari', 'schiena', 'stacco', 12, 3, 90, 2.5, true, ['hyperextension', 'back extension']],
  ['scrollate-manubri', 'Scrollate con manubri', 'schiena', 'manubrio', 12, 3, 90, 2, false, ['shrug', 'trapezio']],
  ['scrollate-bilanciere', 'Scrollate con bilanciere', 'schiena', 'stacco', 10, 3, 90, 2.5, false, ['shrug', 'trapezio']],

  // Spalle
  ['lento-avanti', 'Lento avanti con manubri', 'spalle', 'lento', 8, 3, 120, 2, false, ['shoulder press manubri', 'spinte spalle']],
  ['military-press', 'Military press', 'spalle', 'lento', 6, 4, 150, 2.5, false, ['overhead press', 'ohp', 'lento bilanciere']],
  ['lento-multipower', 'Lento avanti al multipower', 'spalle', 'lento', 8, 3, 120, 2.5, false, ['smith machine', 'shoulder press']],
  ['arnold-press', 'Arnold press', 'spalle', 'lento', 10, 3, 120, 2, false, ['spinte arnold']],
  ['shoulder-press', 'Shoulder press alla macchina', 'spalle', 'lento', 10, 3, 120, 5, false, ['delts machine']],
  ['landmine-press', 'Landmine press', 'spalle', 'lento', 10, 3, 90, 2.5],
  ['alzate-laterali', 'Alzate laterali con manubri', 'spalle', 'alzate', 12, 3, 90, 1, false, ['lateral raise']],
  ['alzate-laterali-cavo', 'Alzate laterali al cavo', 'spalle', 'alzate', 12, 3, 60, 1, false, ['lateral raise cavo']],
  ['alzate-laterali-macchina', 'Alzate laterali alla macchina', 'spalle', 'alzate', 12, 3, 60, 2.5, false, ['lateral raise machine']],
  ['alzate-frontali', 'Alzate frontali con manubri', 'spalle', 'alzate', 12, 3, 60, 1, false, ['front raise']],
  ['alzate-frontali-cavo', 'Alzate frontali al cavo', 'spalle', 'alzate', 12, 3, 60, 2, false, ['front raise cavo']],
  ['alzate-posteriori', 'Alzate posteriori', 'spalle', 'alzate', 15, 3, 60, 1, false, ['rear delt', 'deltoidi posteriori', 'alzate 90']],
  ['rear-delt-macchina', 'Deltoidi posteriori alla macchina', 'spalle', 'croci', 15, 3, 60, 2.5, false, ['reverse pec deck', 'pectoral inversa', 'rear delt', 'reverse fly']],
  ['croci-inverse-cavi', 'Croci inverse ai cavi', 'spalle', 'face-pull', 15, 3, 60, 2, false, ['reverse fly cavi', 'deltoidi posteriori']],
  ['face-pull', 'Face pull', 'spalle', 'face-pull', 15, 3, 60, 4, false, ['deltoidi posteriori']],
  ['tirate-al-mento', 'Tirate al mento', 'spalle', 'lento', 12, 3, 90, 2.5, false, ['upright row']],
  ['extrarotazioni-cavo', 'Extrarotazioni al cavo', 'spalle', 'face-pull', 15, 3, 60, 1, false, ['cuffia rotatori', 'external rotation']],

  // Bicipiti
  ['curl-bilanciere', 'Curl con bilanciere', 'bicipiti', 'curl', 10, 3, 90, 2.5, false, ['barbell curl']],
  ['curl-bilanciere-ez', 'Curl con bilanciere EZ', 'bicipiti', 'curl', 10, 3, 90, 2.5, false, ['ez bar curl', 'bilanciere sagomato']],
  ['curl-manubri', 'Curl con manubri', 'bicipiti', 'curl', 10, 3, 90, 2, false, ['dumbbell curl', 'curl alternato']],
  ['hammer-curl', 'Hammer curl', 'bicipiti', 'curl', 10, 3, 90, 2, false, ['curl martello', 'presa neutra']],
  ['hammer-curl-corda', 'Hammer curl al cavo con corda', 'bicipiti', 'corda', 12, 3, 60, 4, false, ['curl martello cavo']],
  ['curl-inclinata', 'Curl su panca inclinata', 'bicipiti', 'curl', 10, 3, 90, 2, false, ['incline curl']],
  ['panca-scott', 'Panca Scott', 'bicipiti', 'scott', 10, 3, 90, 2, false, ['preacher curl', 'curl scott']],
  ['curl-macchina', 'Curl alla macchina', 'bicipiti', 'scott', 12, 3, 90, 2.5, false, ['arm curl', 'preacher machine', 'scott macchina']],
  ['spider-curl', 'Spider curl', 'bicipiti', 'scott', 12, 3, 60, 2],
  ['curl-concentrato', 'Curl concentrato', 'bicipiti', 'curl', 12, 3, 60, 1, false, ['concentration curl']],
  ['curl-cavo', 'Curl al cavo', 'bicipiti', 'curl', 12, 3, 60, 4, false, ['cable curl']],
  ['bayesian-curl', 'Bayesian curl al cavo', 'bicipiti', 'curl', 12, 3, 60, 2, false, ['curl cavo dietro', 'curl unilaterale cavo']],
  ['curl-inverso', 'Curl presa inversa', 'bicipiti', 'curl', 12, 3, 60, 2.5, false, ['reverse curl', 'avambracci']],
  ['curl-zottman', 'Curl Zottman', 'bicipiti', 'curl', 10, 3, 90, 1, false, ['avambracci']],
  ['curl-polsi', 'Curl per avambracci', 'bicipiti', 'curl', 15, 3, 60, 2, false, ['wrist curl', 'polsi']],

  // Tricipiti
  ['panca-presa-stretta', 'Panca presa stretta', 'tricipiti', 'panca-piana', 8, 3, 120, 2.5, false, ['close grip bench']],
  ['push-down', 'Push down con barra', 'tricipiti', 'pushdown', 10, 3, 90, 4, false, ['triceps pushdown']],
  ['push-down-corda', 'Push down con corda', 'tricipiti', 'corda', 12, 3, 90, 4, false, ['rope pushdown']],
  ['push-down-singolo', 'Push down unilaterale al cavo', 'tricipiti', 'pushdown', 12, 3, 60, 2, false, ['single arm pushdown']],
  ['push-down-inverso', 'Push down presa inversa', 'tricipiti', 'pushdown', 12, 3, 60, 2.5, false, ['reverse grip pushdown']],
  ['french-press', 'French press con corda', 'tricipiti', 'corda', 10, 3, 90, 4, false, ['overhead extension cavo']],
  ['french-press-bilanciere', 'French press con bilanciere', 'tricipiti', 'panca-piana', 10, 3, 90, 2.5, false, ['skull crusher', 'bilanciere ez']],
  ['french-press-manubri', 'French press con manubri', 'tricipiti', 'panca-piana', 10, 3, 90, 2, false, ['skull crusher manubri']],
  ['estensioni-nuca', 'Estensioni dietro la nuca con manubrio', 'tricipiti', 'manubrio', 12, 3, 90, 2, false, ['overhead extension', 'french press manubrio']],
  ['kickback-manubrio', 'Kickback con manubrio', 'tricipiti', 'manubrio', 12, 3, 60, 1],
  ['kickback-cavo', 'Kickback al cavo', 'tricipiti', 'pushdown', 12, 3, 60, 2],
  ['dip-macchina', 'Dip alla macchina', 'tricipiti', 'dip', 10, 3, 90, 5, false, ['triceps press', 'triceps machine']],
  ['dip-panca', 'Dip su panca', 'tricipiti', 'dip', 12, 3, 60, 0, true, ['bench dip']],
  ['piegamenti-stretti', 'Piegamenti stretti', 'tricipiti', 'piegamenti', 12, 3, 60, 0, true, ['diamond push up', 'piegamenti diamante']],

  // Gambe
  ['squat', 'Squat con bilanciere', 'gambe', 'squat', 8, 4, 180, 2.5, false, ['back squat', 'quadricipiti']],
  ['front-squat', 'Front squat', 'gambe', 'squat', 6, 4, 180, 2.5, false, ['squat frontale']],
  ['goblet-squat', 'Goblet squat', 'gambe', 'kettlebell', 12, 3, 90, 2, false, ['squat manubrio', 'squat kettlebell']],
  ['squat-multipower', 'Squat al multipower', 'gambe', 'squat', 10, 3, 150, 2.5, false, ['smith machine squat']],
  ['hack-squat', 'Hack squat', 'gambe', 'squat', 10, 3, 150, 5],
  ['pendulum-squat', 'Pendulum squat', 'gambe', 'squat', 10, 3, 150, 5],
  ['leg-press', 'Leg press', 'gambe', 'leg-press', 10, 3, 150, 10, false, ['pressa']],
  ['leg-press-singola', 'Leg press unilaterale', 'gambe', 'leg-press', 10, 3, 90, 5, false, ['pressa singola', 'single leg press']],
  ['leg-extension', 'Leg extension', 'gambe', 'leg-extension', 12, 3, 90, 5, false, ['quadricipiti']],
  ['leg-curl', 'Leg curl', 'gambe', 'leg-curl', 10, 3, 90, 5, false, ['femorali']],
  ['leg-curl-seduto', 'Leg curl da seduto', 'gambe', 'leg-curl', 10, 3, 90, 5, false, ['seated leg curl', 'femorali']],
  ['leg-curl-sdraiato', 'Leg curl da sdraiato', 'gambe', 'leg-curl', 10, 3, 90, 5, false, ['lying leg curl', 'leg curl prono', 'femorali']],
  ['affondi', 'Affondi con manubri', 'gambe', 'affondo', 10, 3, 90, 2, false, ['lunges']],
  ['affondi-camminata', 'Affondi in camminata', 'gambe', 'affondo', 12, 3, 90, 2, false, ['walking lunges']],
  ['affondi-bilanciere', 'Affondi con bilanciere', 'gambe', 'affondo', 10, 3, 120, 2.5, false, ['barbell lunges']],
  ['bulgarian-squat', 'Bulgarian split squat', 'gambe', 'affondo', 10, 3, 90, 2, false, ['squat bulgaro', 'affondi bulgari', 'split squat']],
  ['step-up', 'Step-up con manubri', 'gambe', 'affondo', 10, 3, 90, 2, false, ['salita su box', 'glutei']],
  ['stacco-rumeno', 'Stacco rumeno', 'gambe', 'stacco', 8, 3, 150, 2.5, false, ['rdl', 'romanian deadlift', 'femorali', 'stacco gambe tese']],
  ['stacco-rumeno-manubri', 'Stacco rumeno con manubri', 'gambe', 'stacco', 10, 3, 120, 2, false, ['rdl manubri', 'femorali']],
  ['stacco-sumo', 'Stacco sumo', 'gambe', 'stacco', 5, 3, 180, 5, false, ['sumo deadlift']],
  ['good-morning', 'Good morning', 'gambe', 'squat', 10, 3, 120, 2.5, false, ['femorali']],
  ['hip-thrust', 'Hip thrust', 'gambe', 'hip-thrust', 10, 3, 120, 5, false, ['glutei']],
  ['glute-bridge', 'Ponte glutei', 'gambe', 'hip-thrust', 12, 3, 90, 5, false, ['glute bridge']],
  ['slanci-glutei-cavo', 'Slanci glutei al cavo', 'gambe', 'hip-thrust', 15, 3, 60, 2.5, false, ['glute kickback', 'estensioni anca']],
  ['abductor-machine', 'Abductor machine', 'gambe', 'leg-extension', 15, 3, 60, 5, false, ['abduttori', 'glutei']],
  ['adductor-machine', 'Adductor machine', 'gambe', 'leg-extension', 15, 3, 60, 5, false, ['adduttori', 'interno coscia']],
  ['swing-kettlebell', 'Kettlebell swing', 'gambe', 'kettlebell', 15, 3, 60, 2, false, ['glutei', 'femorali']],
  ['polpacci', 'Calf raise in piedi', 'gambe', 'polpacci', 15, 3, 60, 5, false, ['polpacci', 'standing calf']],
  ['polpacci-seduto', 'Calf raise da seduto', 'gambe', 'polpacci', 15, 3, 60, 5, false, ['polpacci', 'seated calf']],
  ['polpacci-pressa', 'Calf alla leg press', 'gambe', 'polpacci', 15, 3, 60, 10, false, ['polpacci', 'pressa']],

  // Addome
  ['crunch', 'Crunch', 'addome', 'crunch', 20, 3, 60, 0, true, ['addominali']],
  ['crunch-inverso', 'Crunch inverso', 'addome', 'crunch', 15, 3, 60, 0, true, ['reverse crunch', 'addome basso']],
  ['crunch-cavo', 'Crunch al cavo', 'addome', 'crunch', 15, 3, 60, 4, false, ['cable crunch']],
  ['crunch-macchina', 'Crunch alla macchina', 'addome', 'crunch', 15, 3, 60, 5, false, ['abdominal machine', 'ab crunch']],
  ['crunch-bicicletta', 'Bicycle crunch', 'addome', 'crunch', 20, 3, 60, 0, true, ['crunch bicicletta', 'obliqui']],
  ['sit-up', 'Sit-up su panca declinata', 'addome', 'crunch', 15, 3, 60, 2.5, true, ['decline sit up', 'panca addominali']],
  ['leg-raise', 'Leg raise alla sbarra', 'addome', 'trazioni', 12, 3, 60, 0, true, ['hanging leg raise', 'alzate gambe']],
  ['leg-raise-parallele', 'Leg raise alle parallele', 'addome', 'dip', 12, 3, 60, 0, true, ['captain chair', 'alzate gambe']],
  ['leg-raise-terra', 'Leg raise a terra', 'addome', 'crunch', 15, 3, 60, 0, true, ['lying leg raise', 'alzate gambe']],
  ['ab-wheel', 'Ab wheel', 'addome', 'piegamenti', 12, 3, 60, 0, true, ['ruota addominali', 'ab roller']],
  ['russian-twist', 'Russian twist', 'addome', 'crunch', 20, 3, 60, 2, false, ['torsioni', 'obliqui']],
  ['woodchopper', 'Woodchopper al cavo', 'addome', 'croci', 12, 3, 60, 2, false, ['obliqui', 'torsioni cavo']],
  ['pallof-press', 'Pallof press al cavo', 'addome', 'face-pull', 12, 3, 60, 2, false, ['core', 'anti rotazione']],
  ['flessioni-laterali', 'Flessioni laterali con manubrio', 'addome', 'manubrio', 15, 3, 60, 2, false, ['side bend', 'obliqui']],
  ['mountain-climber', 'Mountain climber', 'addome', 'piegamenti', 20, 3, 60, 0, true, ['core']],
]

export const CATALOG: CatalogItem[] = ROWS.map(
  ([id, name, group, icon, target, sets, rest, step, bodyweight, aliases]) => ({
    id,
    name,
    group,
    icon,
    target,
    sets,
    rest,
    step,
    ...(bodyweight ? { bodyweight } : {}),
    ...(aliases?.length ? { aliases } : {}),
  }),
)

export const catalogById = (id: string) => CATALOG.find((c) => c.id === id)

const groupLabelMap = Object.fromEntries(GROUPS.map((g) => [g.key, g.label])) as Record<Group, string>

const normalizeSearch = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const SEARCH_INDEX = CATALOG.map((item) => {
  const name = normalizeSearch(item.name)
  const nameCompact = name.replace(/ /g, '')
  const full = normalizeSearch([item.name, groupLabelMap[item.group], ...(item.aliases ?? [])].join(' '))
  const fullCompact = full.replace(/ /g, '')
  return { item, name, nameCompact, full, fullCompact }
})

// Cerca nel catalogo per nome, muscolo e sinonimi; ignora accenti, trattini e spazi
export function searchCatalog(query: string): CatalogItem[] {
  const q = normalizeSearch(query)
  if (!q) return CATALOG
  const terms = q.split(' ')
  const compactQ = q.replace(/ /g, '')

  const tiers: [CatalogItem[], CatalogItem[], CatalogItem[]] = [[], [], []]
  for (const entry of SEARCH_INDEX) {
    const matchesAll = terms.every(
      (t) => entry.full.includes(t) || (t.length >= 4 && entry.fullCompact.includes(t)),
    )
    if (!matchesAll) continue
    if (entry.name.startsWith(q) || (compactQ.length >= 4 && entry.nameCompact.startsWith(compactQ))) {
      tiers[0].push(entry.item)
    } else if (
      terms.every((t) => entry.name.includes(t) || (t.length >= 4 && entry.nameCompact.includes(t)))
    ) {
      tiers[1].push(entry.item)
    } else {
      tiers[2].push(entry.item)
    }
  }
  return [...tiers[0], ...tiers[1], ...tiers[2]]
}

// Gruppi consigliati in base al nome del giorno (Push, Pull, Legs, Upper...)
export function suggestedGroups(dayName: string): Group[] {
  const n = dayName.toLowerCase()
  if (/push|spinta|petto|chest/.test(n)) return ['petto', 'spalle', 'tricipiti']
  if (/pull|tirata|schiena|dors|back/.test(n)) return ['schiena', 'bicipiti']
  if (/leg|gamb|glute|lower|inferior/.test(n)) return ['gambe', 'addome']
  if (/upper|superior/.test(n)) return ['petto', 'schiena', 'spalle', 'bicipiti', 'tricipiti']
  if (/brac|arm/.test(n)) return ['bicipiti', 'tricipiti']
  if (/spall|shoulder/.test(n)) return ['spalle']
  if (/addom|core|\babs\b/.test(n)) return ['addome']
  return []
}

// Crea l'esercizio della scheda. L'id resta quello del catalogo quando e' libero,
// cosi' ritrova lo storico se rifai la scheda con gli stessi esercizi.
export function fromCatalog(item: CatalogItem, usedIds: Set<string>): Exercise {
  const id = usedIds.has(item.id) ? `${item.id}-${uid()}` : item.id
  usedIds.add(id)
  const { name, icon, target, sets, rest, step, bodyweight } = item
  return { id, name, icon, target, sets, rest, step, ...(bodyweight ? { bodyweight } : {}) }
}

export function customExercise(name: string, usedIds: Set<string>): Exercise {
  const id = uid()
  usedIds.add(id)
  return { id, name: name.trim(), target: 10, sets: 3, rest: 90, step: 2.5 }
}
