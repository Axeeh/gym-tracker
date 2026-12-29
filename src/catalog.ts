import type { Exercise } from './types'
import type { IconKey } from './icons'
import { uid } from './logic'
import { getLang, messages, type Lang, type MuscleGroup } from './i18n'

// Built-in exercise catalog for building or editing a workout plan.
// Sets, target reps, rest, and weight step are starting defaults and can be edited later.
// Catalog IDs are persisted in user plans and history — keep existing IDs stable.

export type Group = MuscleGroup

export const GROUPS: readonly Group[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'legs',
  'abs',
]

export const groupLabel = (group: Group, lang: Lang = getLang()) => messages(lang).groups[group]

export type CatalogItem = {
  id: string
  // Italian display name
  name: string
  // English display name
  nameEn: string
  group: Group
  icon: IconKey
  target: number | null
  sets: number
  rest: number
  step: number
  bodyweight?: boolean
  // Extra names or synonyms used only for catalog search
  aliases?: string[]
}

export const catalogName = (item: Pick<CatalogItem, 'name' | 'nameEn'>, lang: Lang = getLang()) =>
  lang === 'en' ? item.nameEn : item.name

// [id, italianName, englishName, group, icon, target, sets, rest, step, bodyweight?, aliases?]
type Row = [
  string,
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
  // Chest
  ['panca-piana', 'Panca piana con bilanciere', 'Barbell bench press', 'chest', 'panca-piana', 8, 4, 150, 2.5, false, ['flat bench', 'distensioni']],
  ['panca-piana-manubri', 'Panca piana con manubri', 'Dumbbell bench press', 'chest', 'panca-piana', 10, 3, 120, 2, false, ['spinte piana', 'distensioni', 'flat dumbbell press']],
  ['spinte-inclinata', 'Spinte manubri inclinata', 'Incline dumbbell press', 'chest', 'panca-inclinata', 8, 3, 120, 2, false, ['panca inclinata manubri']],
  ['panca-inclinata', 'Panca inclinata con bilanciere', 'Incline barbell bench press', 'chest', 'panca-inclinata', 8, 3, 150, 2.5, false, ['incline bench']],
  ['panca-piana-multipower', 'Panca piana al multipower', 'Smith machine bench press', 'chest', 'panca-piana', 8, 3, 120, 2.5, false, ['smith machine']],
  ['panca-inclinata-multipower', 'Panca inclinata al multipower', 'Smith machine incline press', 'chest', 'panca-inclinata', 8, 3, 120, 2.5, false, ['smith machine']],
  ['panca-declinata', 'Panca declinata con bilanciere', 'Decline barbell bench press', 'chest', 'panca-piana', 8, 3, 120, 2.5, false, ['decline bench']],
  ['spinte-declinata', 'Spinte manubri declinata', 'Decline dumbbell press', 'chest', 'panca-piana', 10, 3, 120, 2, false, ['panca declinata manubri']],
  ['chest-press', 'Chest press', 'Chest press machine', 'chest', 'chest-press', 8, 3, 120, 5],
  ['chest-press-inclinata', 'Chest press inclinata', 'Incline chest press machine', 'chest', 'chest-press', 10, 3, 120, 5, false, ['incline chest press']],
  ['croci-manubri', 'Croci con manubri', 'Dumbbell fly', 'chest', 'croci', 12, 3, 90, 2, false, ['aperture', 'dumbbell flies']],
  ['croci-inclinata', 'Croci con manubri su inclinata', 'Incline dumbbell fly', 'chest', 'croci', 12, 3, 90, 2, false, ['fly inclinata', 'aperture']],
  ['croci-cavo', 'Croci ai cavi', 'Cable fly', 'chest', 'croci', 12, 3, 90, 2, false, ['crossover', 'cable crossover']],
  ['croci-cavi-alti', 'Croci ai cavi dall’alto', 'High-to-low cable fly', 'chest', 'croci', 12, 3, 90, 2, false, ['cavi alti', 'crossover']],
  ['croci-cavi-bassi', 'Croci ai cavi dal basso', 'Low-to-high cable fly', 'chest', 'croci', 12, 3, 90, 2, false, ['cavi bassi', 'low to high']],
  ['pectoral-machine', 'Pectoral machine', 'Pec deck fly', 'chest', 'croci', 12, 3, 90, 5, false, ['butterfly']],
  ['pullover-manubrio', 'Pullover con manubrio', 'Dumbbell pullover', 'chest', 'panca-piana', 12, 3, 90, 2],
  ['dip', 'Dip alle parallele', 'Parallel bar dips', 'chest', 'dip', 10, 3, 120, 2.5, true, ['chest dips']],
  ['piegamenti', 'Piegamenti', 'Push-ups', 'chest', 'piegamenti', 15, 3, 60, 0, true, ['push up', 'flessioni']],
  ['piegamenti-declinati', 'Piegamenti declinati', 'Decline push-ups', 'chest', 'piegamenti', 12, 3, 60, 0, true, ['push up declinati', 'flessioni']],

  // Back
  ['trazioni', 'Trazioni', 'Pull-ups', 'back', 'trazioni', null, 3, 150, 2.5, true, ['pull up', 'sbarra']],
  ['trazioni-supine', 'Trazioni presa supina', 'Chin-ups', 'back', 'trazioni', null, 3, 150, 2.5, true, ['chin up', 'sbarra']],
  ['trazioni-neutre', 'Trazioni presa neutra', 'Neutral-grip pull-ups', 'back', 'trazioni', null, 3, 150, 2.5, true, ['pull up', 'sbarra']],
  ['trazioni-assistite', 'Trazioni assistite', 'Assisted pull-ups', 'back', 'trazioni', 10, 3, 120, 5, false, ['assisted pull up', 'easy power']],
  ['australian-pull-up', 'Australian pull-up', 'Inverted row', 'back', 'trazioni', 12, 3, 90, 0, true, ['trazioni orizzontali', 'trx']],
  ['lat-machine', 'Lat machine', 'Lat pulldown', 'back', 'lat', 10, 3, 120, 5, false, ['dorsali']],
  ['lat-presa-stretta', 'Lat machine presa stretta', 'Close-grip lat pulldown', 'back', 'lat', 10, 3, 120, 5, false, ['triangolo']],
  ['lat-presa-inversa', 'Lat machine presa inversa', 'Underhand lat pulldown', 'back', 'lat', 10, 3, 120, 5, false, ['lat supina', 'reverse grip pulldown']],
  ['lat-unilaterale', 'Lat machine unilaterale', 'Single-arm lat pulldown', 'back', 'lat', 10, 3, 90, 2.5, false, ['cavo']],
  ['pulley-basso', 'Pulley basso', 'Seated cable row', 'back', 'rematore', 10, 3, 120, 5, false, ['rematore cavo']],
  ['pulley-presa-larga', 'Pulley presa larga', 'Wide-grip cable row', 'back', 'rematore', 10, 3, 120, 5, false, ['wide grip row', 'rematore cavo']],
  ['rematore', 'Rematore alla macchina', 'Seated machine row', 'back', 'rematore', 10, 3, 120, 2.5, false, ['vertical row', 'seated row']],
  ['low-row', 'Low row alla macchina', 'Machine low row', 'back', 'rematore', 10, 3, 120, 5, false, ['dorsali', 'rematore basso']],
  ['high-row', 'High row alla macchina', 'Machine high row', 'back', 'rematore', 10, 3, 120, 5, false, ['dorsal machine', 'rematore alto']],
  ['rematore-bilanciere', 'Rematore con bilanciere', 'Barbell row', 'back', 'rematore', 8, 4, 150, 2.5, false, ['bent over row']],
  ['rematore-pendlay', 'Pendlay row', 'Pendlay row', 'back', 'rematore', 6, 4, 150, 2.5, false, ['rematore bilanciere']],
  ['t-bar-row', 'T-bar row', 'T-bar row', 'back', 'rematore', 8, 3, 120, 2.5, false, ['rematore t bar', 'landmine row']],
  ['rematore-manubrio', 'Rematore con manubrio', 'Single-arm dumbbell row', 'back', 'rematore', 10, 3, 90, 2, false, ['dumbbell row', 'rematore singolo']],
  ['rematore-panca', 'Rematore su panca inclinata', 'Chest-supported dumbbell row', 'back', 'rematore', 10, 3, 90, 2, false, ['seal row']],
  ['pulldown-braccia-tese', 'Pulldown a braccia tese', 'Straight-arm pulldown', 'back', 'pushdown', 12, 3, 90, 4, false, ['pullover cavo']],
  ['stacco', 'Stacco da terra', 'Deadlift', 'back', 'stacco', 5, 3, 180, 5, false, ['barbell deadlift']],
  ['rack-pull', 'Rack pull', 'Rack pull', 'back', 'stacco', 6, 3, 150, 5, false, ['mezzo stacco']],
  ['iperestensioni', 'Iperestensioni lombari', 'Back extension', 'back', 'stacco', 12, 3, 90, 2.5, true, ['hyperextension']],
  ['scrollate-manubri', 'Scrollate con manubri', 'Dumbbell shrugs', 'back', 'manubrio', 12, 3, 90, 2, false, ['shrug', 'trapezio', 'traps']],
  ['scrollate-bilanciere', 'Scrollate con bilanciere', 'Barbell shrugs', 'back', 'stacco', 10, 3, 90, 2.5, false, ['shrug', 'trapezio', 'traps']],

  // Shoulders
  ['lento-avanti', 'Lento avanti con manubri', 'Dumbbell shoulder press', 'shoulders', 'lento', 8, 3, 120, 2, false, ['shoulder press manubri', 'spinte spalle']],
  ['military-press', 'Military press', 'Overhead barbell press', 'shoulders', 'lento', 6, 4, 150, 2.5, false, ['ohp', 'lento bilanciere']],
  ['lento-multipower', 'Lento avanti al multipower', 'Smith machine shoulder press', 'shoulders', 'lento', 8, 3, 120, 2.5, false, ['smith machine']],
  ['arnold-press', 'Arnold press', 'Arnold press', 'shoulders', 'lento', 10, 3, 120, 2, false, ['spinte arnold']],
  ['shoulder-press', 'Shoulder press alla macchina', 'Machine shoulder press', 'shoulders', 'lento', 10, 3, 120, 5, false, ['delts machine']],
  ['landmine-press', 'Landmine press', 'Landmine press', 'shoulders', 'lento', 10, 3, 90, 2.5],
  ['alzate-laterali', 'Alzate laterali con manubri', 'Dumbbell lateral raise', 'shoulders', 'alzate', 12, 3, 90, 1, false, ['lateral raise']],
  ['alzate-laterali-cavo', 'Alzate laterali al cavo', 'Cable lateral raise', 'shoulders', 'alzate', 12, 3, 60, 1, false, ['lateral raise cavo']],
  ['alzate-laterali-macchina', 'Alzate laterali alla macchina', 'Machine lateral raise', 'shoulders', 'alzate', 12, 3, 60, 2.5, false, ['lateral raise machine']],
  ['alzate-frontali', 'Alzate frontali con manubri', 'Dumbbell front raise', 'shoulders', 'alzate', 12, 3, 60, 1, false, ['front raise']],
  ['alzate-frontali-cavo', 'Alzate frontali al cavo', 'Cable front raise', 'shoulders', 'alzate', 12, 3, 60, 2, false, ['front raise cavo']],
  ['alzate-posteriori', 'Alzate posteriori', 'Bent-over rear delt fly', 'shoulders', 'alzate', 15, 3, 60, 1, false, ['rear delt', 'deltoidi posteriori', 'alzate 90']],
  ['rear-delt-macchina', 'Deltoidi posteriori alla macchina', 'Reverse pec deck', 'shoulders', 'croci', 15, 3, 60, 2.5, false, ['pectoral inversa', 'rear delt', 'reverse fly']],
  ['croci-inverse-cavi', 'Croci inverse ai cavi', 'Cable reverse fly', 'shoulders', 'face-pull', 15, 3, 60, 2, false, ['reverse fly cavi', 'deltoidi posteriori']],
  ['face-pull', 'Face pull', 'Face pull', 'shoulders', 'face-pull', 15, 3, 60, 4, false, ['deltoidi posteriori', 'rear delt']],
  ['tirate-al-mento', 'Tirate al mento', 'Upright row', 'shoulders', 'lento', 12, 3, 90, 2.5],
  ['extrarotazioni-cavo', 'Extrarotazioni al cavo', 'Cable external rotation', 'shoulders', 'face-pull', 15, 3, 60, 1, false, ['cuffia rotatori', 'rotator cuff']],

  // Biceps
  ['curl-bilanciere', 'Curl con bilanciere', 'Barbell curl', 'biceps', 'curl', 10, 3, 90, 2.5],
  ['curl-bilanciere-ez', 'Curl con bilanciere EZ', 'EZ-bar curl', 'biceps', 'curl', 10, 3, 90, 2.5, false, ['ez bar curl', 'bilanciere sagomato']],
  ['curl-manubri', 'Curl con manubri', 'Dumbbell curl', 'biceps', 'curl', 10, 3, 90, 2, false, ['curl alternato', 'alternating curl']],
  ['hammer-curl', 'Hammer curl', 'Hammer curl', 'biceps', 'curl', 10, 3, 90, 2, false, ['curl martello', 'presa neutra']],
  ['hammer-curl-corda', 'Hammer curl al cavo con corda', 'Rope hammer curl', 'biceps', 'corda', 12, 3, 60, 4, false, ['curl martello cavo']],
  ['curl-inclinata', 'Curl su panca inclinata', 'Incline dumbbell curl', 'biceps', 'curl', 10, 3, 90, 2, false, ['incline curl']],
  ['panca-scott', 'Panca Scott', 'Preacher curl', 'biceps', 'scott', 10, 3, 90, 2, false, ['curl scott']],
  ['curl-macchina', 'Curl alla macchina', 'Machine preacher curl', 'biceps', 'scott', 12, 3, 90, 2.5, false, ['arm curl', 'preacher machine', 'scott macchina']],
  ['spider-curl', 'Spider curl', 'Spider curl', 'biceps', 'scott', 12, 3, 60, 2],
  ['curl-concentrato', 'Curl concentrato', 'Concentration curl', 'biceps', 'curl', 12, 3, 60, 1],
  ['curl-cavo', 'Curl al cavo', 'Cable curl', 'biceps', 'curl', 12, 3, 60, 4],
  ['bayesian-curl', 'Bayesian curl al cavo', 'Bayesian cable curl', 'biceps', 'curl', 12, 3, 60, 2, false, ['curl cavo dietro', 'curl unilaterale cavo']],
  ['curl-inverso', 'Curl presa inversa', 'Reverse curl', 'biceps', 'curl', 12, 3, 60, 2.5, false, ['avambracci', 'forearms']],
  ['curl-zottman', 'Curl Zottman', 'Zottman curl', 'biceps', 'curl', 10, 3, 90, 1, false, ['avambracci', 'forearms']],
  ['curl-polsi', 'Curl per avambracci', 'Wrist curl', 'biceps', 'curl', 15, 3, 60, 2, false, ['polsi', 'forearms']],

  // Triceps
  ['panca-presa-stretta', 'Panca presa stretta', 'Close-grip bench press', 'triceps', 'panca-piana', 8, 3, 120, 2.5, false, ['close grip bench']],
  ['push-down', 'Push down con barra', 'Bar triceps pushdown', 'triceps', 'pushdown', 10, 3, 90, 4, false, ['triceps pushdown']],
  ['push-down-corda', 'Push down con corda', 'Rope triceps pushdown', 'triceps', 'corda', 12, 3, 90, 4, false, ['rope pushdown']],
  ['push-down-singolo', 'Push down unilaterale al cavo', 'Single-arm cable pushdown', 'triceps', 'pushdown', 12, 3, 60, 2, false, ['single arm pushdown']],
  ['push-down-inverso', 'Push down presa inversa', 'Reverse-grip pushdown', 'triceps', 'pushdown', 12, 3, 60, 2.5, false, ['reverse grip pushdown']],
  ['french-press', 'French press con corda', 'Overhead cable triceps extension', 'triceps', 'corda', 10, 3, 90, 4, false, ['overhead extension cavo']],
  ['french-press-bilanciere', 'French press con bilanciere', 'Barbell skull crusher', 'triceps', 'panca-piana', 10, 3, 90, 2.5, false, ['skull crusher', 'bilanciere ez']],
  ['french-press-manubri', 'French press con manubri', 'Dumbbell skull crusher', 'triceps', 'panca-piana', 10, 3, 90, 2, false, ['skull crusher manubri']],
  ['estensioni-nuca', 'Estensioni dietro la nuca con manubrio', 'Overhead dumbbell triceps extension', 'triceps', 'manubrio', 12, 3, 90, 2, false, ['overhead extension', 'french press manubrio']],
  ['kickback-manubrio', 'Kickback con manubrio', 'Dumbbell triceps kickback', 'triceps', 'manubrio', 12, 3, 60, 1],
  ['kickback-cavo', 'Kickback al cavo', 'Cable triceps kickback', 'triceps', 'pushdown', 12, 3, 60, 2],
  ['dip-macchina', 'Dip alla macchina', 'Seated dip machine', 'triceps', 'dip', 10, 3, 90, 5, false, ['triceps press', 'triceps machine']],
  ['dip-panca', 'Dip su panca', 'Bench dips', 'triceps', 'dip', 12, 3, 60, 0, true, ['bench dip']],
  ['piegamenti-stretti', 'Piegamenti stretti', 'Diamond push-ups', 'triceps', 'piegamenti', 12, 3, 60, 0, true, ['diamond push up', 'piegamenti diamante']],

  // Legs
  ['squat', 'Squat con bilanciere', 'Barbell back squat', 'legs', 'squat', 8, 4, 180, 2.5, false, ['back squat', 'quadricipiti', 'quads']],
  ['front-squat', 'Front squat', 'Front squat', 'legs', 'squat', 6, 4, 180, 2.5, false, ['squat frontale']],
  ['goblet-squat', 'Goblet squat', 'Goblet squat', 'legs', 'kettlebell', 12, 3, 90, 2, false, ['squat manubrio', 'squat kettlebell']],
  ['squat-multipower', 'Squat al multipower', 'Smith machine squat', 'legs', 'squat', 10, 3, 150, 2.5, false, ['smith machine squat']],
  ['hack-squat', 'Hack squat', 'Hack squat', 'legs', 'squat', 10, 3, 150, 5],
  ['pendulum-squat', 'Pendulum squat', 'Pendulum squat', 'legs', 'squat', 10, 3, 150, 5],
  ['leg-press', 'Leg press', 'Leg press', 'legs', 'leg-press', 10, 3, 150, 10, false, ['pressa']],
  ['leg-press-singola', 'Leg press unilaterale', 'Single-leg press', 'legs', 'leg-press', 10, 3, 90, 5, false, ['pressa singola', 'single leg press']],
  ['leg-extension', 'Leg extension', 'Leg extension', 'legs', 'leg-extension', 12, 3, 90, 5, false, ['quadricipiti', 'quads']],
  ['leg-curl', 'Leg curl', 'Leg curl', 'legs', 'leg-curl', 10, 3, 90, 5, false, ['femorali', 'hamstrings']],
  ['leg-curl-seduto', 'Leg curl da seduto', 'Seated leg curl', 'legs', 'leg-curl', 10, 3, 90, 5, false, ['femorali', 'hamstrings']],
  ['leg-curl-sdraiato', 'Leg curl da sdraiato', 'Lying leg curl', 'legs', 'leg-curl', 10, 3, 90, 5, false, ['leg curl prono', 'femorali', 'hamstrings']],
  ['affondi', 'Affondi con manubri', 'Dumbbell lunges', 'legs', 'affondo', 10, 3, 90, 2, false, ['lunges']],
  ['affondi-camminata', 'Affondi in camminata', 'Walking lunges', 'legs', 'affondo', 12, 3, 90, 2],
  ['affondi-bilanciere', 'Affondi con bilanciere', 'Barbell lunges', 'legs', 'affondo', 10, 3, 120, 2.5],
  ['bulgarian-squat', 'Bulgarian split squat', 'Bulgarian split squat', 'legs', 'affondo', 10, 3, 90, 2, false, ['squat bulgaro', 'affondi bulgari', 'split squat']],
  ['step-up', 'Step-up con manubri', 'Dumbbell step-ups', 'legs', 'affondo', 10, 3, 90, 2, false, ['salita su box', 'glutei', 'glutes']],
  ['stacco-rumeno', 'Stacco rumeno', 'Romanian deadlift', 'legs', 'stacco', 8, 3, 150, 2.5, false, ['rdl', 'femorali', 'hamstrings', 'stacco gambe tese']],
  ['stacco-rumeno-manubri', 'Stacco rumeno con manubri', 'Dumbbell Romanian deadlift', 'legs', 'stacco', 10, 3, 120, 2, false, ['rdl', 'rdl manubri', 'femorali', 'hamstrings']],
  ['stacco-sumo', 'Stacco sumo', 'Sumo deadlift', 'legs', 'stacco', 5, 3, 180, 5],
  ['good-morning', 'Good morning', 'Good morning', 'legs', 'squat', 10, 3, 120, 2.5, false, ['femorali', 'hamstrings']],
  ['hip-thrust', 'Hip thrust', 'Hip thrust', 'legs', 'hip-thrust', 10, 3, 120, 5, false, ['glutei', 'glutes']],
  ['glute-bridge', 'Ponte glutei', 'Glute bridge', 'legs', 'hip-thrust', 12, 3, 90, 5, false, ['glutes']],
  ['slanci-glutei-cavo', 'Slanci glutei al cavo', 'Cable glute kickback', 'legs', 'hip-thrust', 15, 3, 60, 2.5, false, ['glute kickback', 'estensioni anca']],
  ['abductor-machine', 'Abductor machine', 'Hip abductor machine', 'legs', 'leg-extension', 15, 3, 60, 5, false, ['abduttori', 'glutei', 'glutes']],
  ['adductor-machine', 'Adductor machine', 'Hip adductor machine', 'legs', 'leg-extension', 15, 3, 60, 5, false, ['adduttori', 'interno coscia']],
  ['swing-kettlebell', 'Kettlebell swing', 'Kettlebell swing', 'legs', 'kettlebell', 15, 3, 60, 2, false, ['glutei', 'femorali', 'glutes']],
  ['polpacci', 'Calf raise in piedi', 'Standing calf raise', 'legs', 'polpacci', 15, 3, 60, 5, false, ['polpacci', 'calves']],
  ['polpacci-seduto', 'Calf raise da seduto', 'Seated calf raise', 'legs', 'polpacci', 15, 3, 60, 5, false, ['polpacci', 'calves']],
  ['polpacci-pressa', 'Calf alla leg press', 'Leg press calf raise', 'legs', 'polpacci', 15, 3, 60, 10, false, ['polpacci', 'pressa', 'calves']],

  // Abs
  ['crunch', 'Crunch', 'Crunch', 'abs', 'crunch', 20, 3, 60, 0, true, ['addominali', 'core']],
  ['crunch-inverso', 'Crunch inverso', 'Reverse crunch', 'abs', 'crunch', 15, 3, 60, 0, true, ['addome basso']],
  ['crunch-cavo', 'Crunch al cavo', 'Cable crunch', 'abs', 'crunch', 15, 3, 60, 4],
  ['crunch-macchina', 'Crunch alla macchina', 'Ab crunch machine', 'abs', 'crunch', 15, 3, 60, 5, false, ['abdominal machine']],
  ['crunch-bicicletta', 'Bicycle crunch', 'Bicycle crunch', 'abs', 'crunch', 20, 3, 60, 0, true, ['crunch bicicletta', 'obliqui', 'obliques']],
  ['sit-up', 'Sit-up su panca declinata', 'Decline sit-up', 'abs', 'crunch', 15, 3, 60, 2.5, true, ['decline sit up', 'panca addominali']],
  ['leg-raise', 'Leg raise alla sbarra', 'Hanging leg raise', 'abs', 'trazioni', 12, 3, 60, 0, true, ['alzate gambe']],
  ['leg-raise-parallele', 'Leg raise alle parallele', 'Captain’s chair leg raise', 'abs', 'dip', 12, 3, 60, 0, true, ['captain chair', 'alzate gambe']],
  ['leg-raise-terra', 'Leg raise a terra', 'Lying leg raise', 'abs', 'crunch', 15, 3, 60, 0, true, ['alzate gambe']],
  ['ab-wheel', 'Ab wheel', 'Ab wheel rollout', 'abs', 'piegamenti', 12, 3, 60, 0, true, ['ruota addominali', 'ab roller']],
  ['russian-twist', 'Russian twist', 'Russian twist', 'abs', 'crunch', 20, 3, 60, 2, false, ['torsioni', 'obliqui', 'obliques']],
  ['woodchopper', 'Woodchopper al cavo', 'Cable woodchopper', 'abs', 'croci', 12, 3, 60, 2, false, ['obliqui', 'torsioni cavo', 'obliques']],
  ['pallof-press', 'Pallof press al cavo', 'Cable Pallof press', 'abs', 'face-pull', 12, 3, 60, 2, false, ['core', 'anti rotazione']],
  ['flessioni-laterali', 'Flessioni laterali con manubrio', 'Dumbbell side bend', 'abs', 'manubrio', 15, 3, 60, 2, false, ['side bend', 'obliqui', 'obliques']],
  ['mountain-climber', 'Mountain climber', 'Mountain climbers', 'abs', 'piegamenti', 20, 3, 60, 0, true, ['core']],
]

export const CATALOG: CatalogItem[] = ROWS.map(
  ([id, name, nameEn, group, icon, target, sets, rest, step, bodyweight, aliases]) => ({
    id,
    name,
    nameEn,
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

const normalizeSearch = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const SEARCH_INDEX = CATALOG.map((item) => {
  const itName = normalizeSearch(item.name)
  const enName = normalizeSearch(item.nameEn)
  const full = normalizeSearch(
    [
      item.name,
      item.nameEn,
      groupLabel(item.group, 'it'),
      groupLabel(item.group, 'en'),
      ...(item.aliases ?? []),
    ].join(' '),
  )
  return {
    item,
    itName,
    itCompact: itName.replace(/ /g, ''),
    enName,
    enCompact: enName.replace(/ /g, ''),
    full,
    fullCompact: full.replace(/ /g, ''),
  }
})

// Search catalog by Italian or English name, muscle group, and aliases; ignores accents, hyphens, and spaces
export function searchCatalog(query: string, lang: Lang = getLang()): CatalogItem[] {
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
    const primary = lang === 'en' ? entry.enName : entry.itName
    const primaryCompact = lang === 'en' ? entry.enCompact : entry.itCompact
    if (
      primary.startsWith(q) ||
      (compactQ.length >= 4 && primaryCompact.startsWith(compactQ))
    ) {
      tiers[0].push(entry.item)
    } else if (
      terms.every((t) => primary.includes(t) || (t.length >= 4 && primaryCompact.includes(t)))
    ) {
      tiers[1].push(entry.item)
    } else {
      tiers[2].push(entry.item)
    }
  }
  return [...tiers[0], ...tiers[1], ...tiers[2]]
}

// Muscle groups suggested from a day name (Push, Pull, Legs, Upper, Lower...)
export function suggestedGroups(dayName: string): Group[] {
  const n = dayName.toLowerCase()
  if (/push|spinta|petto|chest/.test(n)) return ['chest', 'shoulders', 'triceps']
  if (/pull|tirata|schiena|dors|back/.test(n)) return ['back', 'biceps']
  if (/leg|gamb|glute|lower|inferior|quad|hamstring/.test(n)) return ['legs', 'abs']
  if (/upper|superior/.test(n)) return ['chest', 'back', 'shoulders', 'biceps', 'triceps']
  if (/brac|arm/.test(n)) return ['biceps', 'triceps']
  if (/spall|shoulder/.test(n)) return ['shoulders']
  if (/addom|core|\babs\b/.test(n)) return ['abs']
  return []
}

// Build a plan exercise from a catalog entry. Keeps the catalog ID when available
// so rebuilding a plan reconnects to existing exercise history.
export function fromCatalog(
  item: CatalogItem,
  usedIds: Set<string>,
  lang: Lang = getLang(),
): Exercise {
  const id = usedIds.has(item.id) ? `${item.id}-${uid()}` : item.id
  usedIds.add(id)
  const { icon, target, sets, rest, step, bodyweight } = item
  return {
    id,
    name: catalogName(item, lang),
    icon,
    target,
    sets,
    rest,
    step,
    ...(bodyweight ? { bodyweight } : {}),
  }
}

export function customExercise(name: string, usedIds: Set<string>): Exercise {
  const id = uid()
  usedIds.add(id)
  return { id, name: name.trim(), target: 10, sets: 3, rest: 90, step: 2.5 }
}
