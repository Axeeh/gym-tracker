import { describe, expect, it } from 'vitest'
import { freshState, noteSessions, templateState } from './seed'
import {
  applyEntry,
  createDraft,
  draftEnd,
  draftToSession,
  dropSet,
  isStarted,
  markActivity,
  newRecords,
  nextDayId,
  normalizeState,
  prefillSets,
  progressionFor,
  dayProgress,
  progressSeries,
  rangeStart,
  staleSessions,
  syncDraft,
} from './logic'
import { fmtSets, parseNum, planAsText, relDay } from './format'
import {
  buildDayProgressPdf,
  buildWorkoutPdf,
  dayProgressPdfFilename,
  workoutPdfFilename,
} from './pdf'
import type { Day, DraftSet, Exercise, Session } from './types'
import { guessIcon, iconFor } from './icons'
import { parseHash } from './device'
import {
  buildShareUrl,
  decodePlan,
  encodePlan,
  extractShareToken,
  linkImportedPlan,
  plansEqual,
} from './share'

// Scheda pronta con alcuni pesi di partenza, come dopo l'import del backup delle note
const PESI: Record<string, number[][]> = {
  'chest-press': [[45], [40], [40]],
  'spinte-inclinata': [[20], [18], [18]],
  'croci-cavi': [[27, 14], [25, 12], [23, 9]],
  'lento-avanti': [[18], [18], [16]],
  'alzate-laterali': [[9], [9], [9]],
  'french-press': [[32], [32], [32]],
  'push-down': [[45], [45], [41]],
}
const base = () => {
  const s = templateState()
  s.sessions = noteSessions(s.days, PESI, new Date('2026-09-26T08:00:00'))
  return s
}
const push = (s = base()) => s.days.find((d) => d.id === 'push')!

function session(dayId: string, date: string, sets: Record<string, [number, number][]>): Session {
  return {
    id: `${dayId}-${date}`,
    dayId,
    dayName: dayId,
    color: 'corallo',
    date: new Date(date).toISOString(),
    exercises: Object.entries(sets).map(([exId, rows]) => ({
      exId,
      name: exId,
      sets: rows.map(([w, r]) => [{ w, r }]),
    })),
  }
}

describe('scheda iniziale', () => {
  it('parte vuota al primo avvio', () => {
    expect(freshState()).toMatchObject({ days: [], sessions: [], onboarded: false })
  })

  it('la scheda pronta ha Push, Pull e Legs, senza pesi', () => {
    expect(templateState().days.map((d) => d.name)).toEqual(['Push', 'Pull', 'Legs'])
    expect(templateState().sessions).toEqual([])
  })

  it('i pesi di partenza diventano una sessione per giorno', () => {
    const s = base()
    const chest = s.sessions.find((x) => x.dayId === 'push')!.exercises[0]
    expect(chest.sets.map((r) => r[0].w)).toEqual([45, 40, 40])
    const croci = s.sessions[0].exercises.find((e) => e.exId === 'croci-cavi')!
    expect(croci.sets[0].map((e) => e.w)).toEqual([27, 14])
  })

  it('usa il numero piu alto del range come obiettivo', () => {
    const ex = push().exercises
    expect(ex.find((e) => e.id === 'chest-press')!.target).toBe(8)
    expect(ex.find((e) => e.id === 'french-press')!.target).toBe(9)
  })
})

describe('precompilazione', () => {
  it('propone i pesi dell ultima volta', () => {
    const s = base()
    const sets = prefillSets(push(s).exercises[0], s.sessions)
    expect(sets.map((x) => x.e[0].w)).toEqual([45, 40, 40])
    expect(sets.every((x) => !x.done)).toBe(true)
  })

  it('preferisce l allenamento piu recente alle note', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 8], [45, 8], [45, 8]] }))
    const sets = prefillSets(push(s).exercises[0], s.sessions)
    expect(sets.map((x) => [x.e[0].w, x.e[0].r])).toEqual([[50, 8], [45, 8], [45, 8]])
  })

  it('il superset ha due valori per serie', () => {
    const s = base()
    const draft = createDraft(push(s), s.sessions)
    expect(draft.exercises['croci-cavi'].sets[2].e.map((e) => e.w)).toEqual([23, 9])
  })

  it('riallinea un allenamento in corso se la scheda cambia', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions)
    const changed = { ...day, exercises: [...day.exercises.slice(1), { id: 'nuovo', name: 'Nuovo', target: 10, sets: 2, rest: 60, step: 2 }] }
    const synced = syncDraft(changed, draft, s.sessions)
    expect(synced.exercises['chest-press']).toBeUndefined()
    expect(synced.exercises['nuovo'].sets).toHaveLength(2)
  })
})

describe('correzione delle serie', () => {
  const serie = (pesi: (number | null)[], fatte: boolean[] = []): DraftSet[] =>
    pesi.map((w, i) => ({ e: [{ w, r: 8 }], done: fatte[i] ?? false }))
  const pesi = (sets: DraftSet[]) => sets.map((s) => s.e[0].w)

  it('togliere una serie toglie l ultima non ancora fatta', () => {
    expect(pesi(dropSet(serie([40, 42.5, 45])))).toEqual([40, 42.5])
    expect(pesi(dropSet(serie([40, 42.5, 45], [false, false, true])))).toEqual([40, 45])
    expect(pesi(dropSet(serie([40, 42.5], [true, true])))).toEqual([40])
    expect(pesi(dropSet(serie([40])))).toEqual([40])
  })

  it('il peso nuovo passa alle serie dopo con lo stesso peso', () => {
    expect(pesi(applyEntry(serie([40, 40, 40]), 0, 0, 'w', 45))).toEqual([45, 45, 45])
  })

  it('una piramide resta com e dalla serie diversa in poi', () => {
    expect(pesi(applyEntry(serie([40, 40, 35]), 0, 0, 'w', 45))).toEqual([45, 45, 35])
  })

  it('segue anche mentre scrivi una cifra alla volta', () => {
    let sets = applyEntry(serie([40, 40, 40]), 0, 0, 'w', 4)
    sets = applyEntry(sets, 0, 0, 'w', 42.5)
    expect(pesi(sets)).toEqual([42.5, 42.5, 42.5])
  })

  it('non tocca le serie gia fatte, quelle prima e le ripetizioni', () => {
    const sets = applyEntry(serie([40, 40, 40, 40], [false, false, true]), 1, 0, 'w', 45)
    expect(pesi(sets)).toEqual([40, 45, 40, 40])
    const reps = applyEntry(serie([40, 40]), 0, 0, 'r', 6)
    expect(reps.map((s) => s.e[0].r)).toEqual([6, 8])
  })

  it('nel superset cambia solo la parte toccata', () => {
    const sets: DraftSet[] = [0, 1].map(() => ({ e: [{ w: 20, r: 10 }, { w: 10, r: 10 }], done: false }))
    const out = applyEntry(sets, 0, 1, 'w', 12)
    expect(out.map((s) => s.e.map((en) => en.w))).toEqual([[20, 12], [20, 12]])
  })
})

describe('suggerimento di progressione', () => {
  it('non suggerisce nulla se le ripetizioni non sono note', () => {
    const s = base()
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('suggerisce di salire quando chiudi l obiettivo in tutte le serie', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 8], [40, 9], [40, 8]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toEqual({ kind: 'obiettivo', step: 5, reps: 8 })
  })

  it('non suggerisce se una serie resta sotto', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 8], [40, 7], [40, 8]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('suggerisce di salire dopo due allenamenti di fila con lo stesso peso', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
    s.sessions.push(session('push', '2026-10-01T08:00:00', { 'chest-press': [[45, 7], [40, 7], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toEqual({ kind: 'stesso-peso', step: 5, times: 2 })
    s.sessions.push(session('push', '2026-10-04T08:00:00', { 'chest-press': [[45, 7], [40, 7]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toMatchObject({ times: 3 })
  })

  it('non conta come stesso peso se una serie e cambiata', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    s.sessions.push(session('push', '2026-10-01T08:00:00', { 'chest-press': [[45, 7], [42.5, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })

  it('il punto di partenza dalle note non conta come allenamento', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[45, 7], [40, 6], [40, 6]] }))
    expect(progressionFor(push(s).exercises[0], s.sessions)).toBeNull()
  })
})

describe('fine allenamento', () => {
  it('salva solo le serie fatte, oppure tutte se richiesto', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions, new Date('2026-09-28T07:00:00'))
    draft.exercises['chest-press'].sets[0] = { e: [{ w: 47.5, r: 8 }], done: true }
    const onlyDone = draftToSession(day, draft, false, new Date('2026-09-28T07:50:00'))
    expect(onlyDone.exercises).toHaveLength(1)
    expect(onlyDone.durationMin).toBe(50)
    const all = draftToSession(day, draft, true, new Date('2026-09-28T07:50:00'))
    expect(all.exercises.length).toBeGreaterThan(5)
  })

  it('riconosce un nuovo record di peso', () => {
    const s = base()
    const today = session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 6]] })
    expect(newRecords(today, s.sessions)).toEqual([{ name: 'chest-press', part: undefined, w: 50, prev: 45 }])
  })

  it('propone il giorno dopo l ultimo fatto, ignorando le note', () => {
    const s = base()
    expect(nextDayId(s.days, s.sessions)).toBe('push')
    s.sessions.push(session('push', '2026-09-28T08:00:00', {}))
    expect(nextDayId(s.days, s.sessions)).toBe('pull')
    s.sessions.push(session('legs', '2026-09-30T08:00:00', {}))
    expect(nextDayId(s.days, s.sessions)).toBe('push')
  })
})

describe('progressi', () => {
  it('carico, volume e ripetizioni per sessione', () => {
    const s = base()
    s.sessions.push(session('push', '2026-09-28T08:00:00', { 'chest-press': [[50, 6], [45, 8]] }))
    expect(progressSeries(s.sessions, 'chest-press', 'carico').map((p) => p.value)).toEqual([45, 50])
    expect(progressSeries(s.sessions, 'chest-press', 'ripetizioni').map((p) => p.value)).toEqual([14])
  })
})

describe('progressi del giorno', () => {
  const ex = (id: string, extra: Partial<Exercise> = {}): Exercise => ({
    id, name: id, target: 8, sets: 1, rest: 60, step: 2.5, ...extra,
  })
  const day = (...exercises: Exercise[]): Day => ({ id: 'd', name: 'D', color: 'blu', exercises })
  // Ogni allenamento: id esercizio -> una voce [peso, ripetizioni] per parte
  const run = (...logs: Record<string, [number | null, number | null][]>[]): Session[] =>
    logs.map((log, i) => ({
      id: `s${i}`,
      dayId: 'd',
      dayName: 'D',
      color: 'blu',
      date: `2026-01-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`,
      exercises: Object.entries(log).map(([exId, row]) => ({
        exId, name: exId, sets: [row.map(([w, r]) => ({ w, r }))],
      })),
    }))
  const values = (d: Day, s: Session[], from: string | null = null) =>
    dayProgress(d, s, from).points.map((p) => p.value)
  const change = (e: Exercise, s: Session[]) => dayProgress(day(e), s, null).exercises[0].change

  it('stesso peso e una ripetizione in piu\' e\' un miglioramento', () => {
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[45, 9]] }))).toBeGreaterThan(0)
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[45, 7]] }))).toBeLessThan(0)
    // Piu' peso con qualche ripetizione in meno resta un passo avanti, non un calo
    expect(change(ex('a'), run({ a: [[45, 8]] }, { a: [[50, 6]] }))).toBeGreaterThan(0)
  })

  it('conta la ripetizione in piu\' anche fuori dalla serie migliore', () => {
    const s = [
      session('d', '2026-01-01', { a: [[45, 8], [45, 7], [45, 6]] }),
      session('d', '2026-01-04', { a: [[45, 8], [45, 7], [45, 7]] }),
    ]
    expect(change(ex('a', { sets: 3 }), s)).toBeGreaterThan(0)
  })

  it('una serie in piu\' o saltata non cambia il progresso', () => {
    const s = [
      session('d', '2026-01-01', { a: [[45, 8], [45, 8]] }),
      session('d', '2026-01-04', { a: [[45, 8], [45, 8], [30, 5]] }),
      session('d', '2026-01-08', { a: [[45, 8]] }),
    ]
    expect(values(day(ex('a', { sets: 2 })), s)).toEqual([0, 0, 0])
  })

  it('parte dalle note senza ripetizioni e poi vede anche quelle', () => {
    const s = run({ a: [[40, null]] }, { a: [[40, 8]] }, { a: [[40, 9]] })
    expect(values(day(ex('a')), s)).toEqual([0, 0, 2.6])
  })

  it('fa la media degli esercizi, ognuno conta uguale', () => {
    const s = run({ a: [[10, 8]], b: [[200, 8]] }, { a: [[12, 8]], b: [[200, 8]] })
    const res = dayProgress(day(ex('a'), ex('b')), s, null)
    expect(res.points.map((p) => p.value)).toEqual([0, 10])
    expect(res.exercises.map((t) => t.change)).toEqual([20, 0])
  })

  it('un esercizio saltato o aggiunto dopo non fa scendere la linea', () => {
    const s = run(
      { a: [[10, 8]] },
      { a: [[12, 8]] },
      { a: [[12, 8]], b: [[50, 8]] },
      { b: [[50, 8]] },
    )
    expect(values(day(ex('a'), ex('b')), s)).toEqual([0, 10, 10, 10])
  })

  it('un esercizio fatto una volta sola non entra nella media', () => {
    const s = run({ a: [[10, 8]] }, { a: [[12, 8]], b: [[50, 8]] })
    const res = dayProgress(day(ex('a'), ex('b')), s, null)
    expect(res.points.map((p) => p.value)).toEqual([0, 20])
    expect(res.exercises[1]).toMatchObject({ top: [{ w: 50, r: 8 }], change: null })
    expect(values(day(ex('a')), s.slice(0, 1))).toEqual([])
  })

  it('a corpo libero contano ripetizioni e zavorra, nei superset entrambe le parti', () => {
    const t = ex('t', { bodyweight: true })
    expect(change(t, run({ t: [[null, 10]] }, { t: [[null, 11]] }))).toBeGreaterThan(0)
    expect(change(t, run({ t: [[null, 10]] }, { t: [[10, 8]] }))).toBeGreaterThan(0)
    const ss = ex('ss', { parts: ['A', 'B'] })
    const s = run({ ss: [[20, 10], [10, 10]] }, { ss: [[20, 10], [10, 11]] })
    expect(change(ss, s)).toBeGreaterThan(0)
  })

  it('un peso a zero non rompe la percentuale', () => {
    const s = run({ a: [[0, 8]] }, { a: [[20, 8]] }, { a: [[15, 8]] })
    expect(values(day(ex('a')), s)).toEqual([0, 0, -25])
  })

  it('nel periodo si confronta con l\'ultimo allenamento prima', () => {
    const s = run({ a: [[10, 8]] }, { a: [[20, 8]] }, { a: [[22, 8]] })
    expect(values(day(ex('a')), s, '2026-01-03T00:00:00.000Z')).toEqual([0, 10])
    expect(values(day(ex('a')), s, '2026-01-04T00:00:00.000Z')).toEqual([])
    // b non si fa dal primo giorno: il suo confronto e' piu' vecchio, la linea parte comunque da 0
    const two = run({ a: [[10, 8]], b: [[10, 8]] }, { a: [[20, 8]] }, { a: [[22, 8]], b: [[13, 8]] })
    expect(values(day(ex('a'), ex('b')), two, '2026-01-03T00:00:00.000Z')).toEqual([0, 20])
  })

  it('calcola da quando parte il periodo', () => {
    const now = new Date(2026, 11, 29, 18, 0)
    expect(rangeStart('max', now)).toBeNull()
    expect(rangeStart('sett', now)).toBe(new Date(2026, 11, 22).toISOString())
    expect(rangeStart('mese', now)).toBe(new Date(2026, 10, 29).toISOString())
  })
})

describe('formati e backup', () => {
  it('legge i numeri con la virgola', () => {
    expect(parseNum('47,5')).toBe(47.5)
    expect(parseNum('')).toBeNull()
    expect(parseNum('abc')).toBeNull()
  })

  it('descrive le serie e le date', () => {
    expect(fmtSets([[{ w: 45, r: 6 }], [{ w: 40, r: null }]])).toBe('45×6  ·  40 kg')
    expect(relDay('2026-09-25T20:00:00', new Date('2026-09-26T08:00:00'))).toBe('ieri')
  })

  it('esporta la scheda nel formato delle note', () => {
    const s = base()
    const text = planAsText(s.days, s.sessions)
    expect(text).toContain('Giorno 1, Push\nChest press 45kg 40kg 40kg')
    expect(text).toContain('Superset croci ai cavi 27kg - 14kg')
  })

  it('rifiuta un file che non e un backup', () => {
    expect(normalizeState({ foo: 1 })).toBeNull()
    expect(normalizeState(base())).not.toBeNull()
  })
})

describe('percorsi della scheda', () => {
  it('distingue elenco dei giorni, singolo giorno e aggiunta di esercizi', () => {
    expect(parseHash('#/scheda')).toEqual({ name: 'plan' })
    expect(parseHash('#/scheda/push')).toEqual({ name: 'planDay', dayId: 'push' })
    expect(parseHash('#/scheda/aggiungi/push')).toEqual({ name: 'add', dayId: 'push' })
  })
})

describe('icone', () => {
  it('ogni esercizio della scheda ha la sua icona', () => {
    const icons = Object.fromEntries(base().days.flatMap((d) => d.exercises).map((ex) => [ex.id, iconFor(ex)]))
    expect(icons).toEqual({
      'chest-press': 'chest-press',
      'spinte-inclinata': 'panca-inclinata',
      'croci-cavi': 'croci',
      'lento-avanti': 'lento',
      'alzate-laterali': 'alzate',
      'french-press': 'corda',
      'push-down': 'pushdown',
      trazioni: 'trazioni',
      rematore: 'rematore',
      'lat-machine': 'lat',
      'pulldown-facepull': 'face-pull',
      'panca-scott': 'scott',
      'hammer-curl': 'curl',
      'hack-squat': 'squat',
      'leg-extension': 'leg-extension',
      'leg-press': 'leg-press',
      'leg-curl': 'leg-curl',
      polpacci: 'polpacci',
    })
  })

  it('usa l icona scelta, e il manubrio se non riconosce il nome', () => {
    expect(iconFor({ name: 'Chest press', icon: 'squat' })).toBe('squat')
    expect(iconFor({ name: 'Chest press', icon: 'inesistente' })).toBe('chest-press')
    expect(guessIcon('Esercizio misterioso')).toBe('manubrio')
    expect(guessIcon('Calf raise in piedi')).toBe('polpacci')
    expect(guessIcon('Rematore su panca inclinata')).toBe('rematore')
    expect(guessIcon('Sit-up su panca')).toBe('crunch')
    expect(guessIcon('Step-up con manubri')).toBe('affondo')
    expect(guessIcon('Australian pull-up')).toBe('trazioni')
    expect(guessIcon('Iperestensioni lombari')).toBe('stacco')
    expect(guessIcon('Abductor machine')).toBe('leg-extension')
  })
})

describe('catalogo', () => {
  it('ogni esercizio ha id e nome unici, gruppo valido e un icona esistente', async () => {
    const { CATALOG, GROUPS } = await import('./catalog')
    const { ICONS } = await import('./icons')
    const groupKeys = new Set(GROUPS.map((g) => g.key))
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length)
    expect(new Set(CATALOG.map((c) => c.name.toLowerCase())).size).toBe(CATALOG.length)
    expect(CATALOG.filter((c) => !(c.icon in ICONS))).toEqual([])
    expect(CATALOG.filter((c) => !groupKeys.has(c.group))).toEqual([])
    // Nessun id finisce come il suffisso generato per i doppioni (-[a-z0-9]{12,})
    expect(CATALOG.filter((c) => /-[a-z0-9]{12,}$/.test(c.id))).toEqual([])
    expect(CATALOG.every((c) => c.sets >= 1 && c.rest >= 0 && c.step >= 0 && (c.target === null || c.target > 0))).toBe(true)
    for (const g of GROUPS) {
      expect(CATALOG.filter((c) => c.group === g.key).length).toBeGreaterThanOrEqual(10)
    }
  })

  it('lo stesso esercizio due volte ha due id diversi e non copia i sinonimi', async () => {
    const { catalogById, fromCatalog } = await import('./catalog')
    const used = new Set<string>()
    const a = fromCatalog(catalogById('squat')!, used)
    const b = fromCatalog(catalogById('squat')!, used)
    expect(a.id).toBe('squat')
    expect(b.id).not.toBe('squat')
    expect(b.id.startsWith('squat-')).toBe(true)
    expect('aliases' in a).toBe(false)
  })

  it('cerca per nome, parole separate, composti, sinonimi e muscolo', async () => {
    const { searchCatalog } = await import('./catalog')
    const ids = (q: string) => searchCatalog(q).map((c) => c.id)

    expect(ids('squat')[0]).toBe('squat')
    expect(ids('panca manubri')).toContain('panca-piana-manubri')
    expect(ids('pushdown')).toContain('push-down')
    expect(ids('pushdown')).not.toContain('pulldown-braccia-tese')
    expect(ids('polpacci')).toEqual(expect.arrayContaining(['polpacci', 'polpacci-seduto', 'polpacci-pressa']))
    expect(ids('squat bulgaro')).toContain('bulgarian-squat')
    expect(ids('rdl')).toEqual(expect.arrayContaining(['stacco-rumeno', 'stacco-rumeno-manubri']))
    expect(ids('multipower')).toEqual(
      expect.arrayContaining(['panca-piana-multipower', 'panca-inclinata-multipower', 'lento-multipower', 'squat-multipower']),
    )
    expect(ids("dall'alto")).toContain('croci-cavi-alti')
    expect(ids('addome')).toContain('ab-wheel')
    expect(ids('ez')).toEqual(expect.arrayContaining(['curl-bilanciere-ez', 'french-press-bilanciere']))
  })

  it('consiglia i muscoli giusti per Push, Pull, Legs e altri nomi', async () => {
    const { suggestedGroups } = await import('./catalog')
    expect(suggestedGroups('Push')).toContain('petto')
    expect(suggestedGroups('Pull')).toContain('schiena')
    expect(suggestedGroups('Legs')).toContain('gambe')
    expect(suggestedGroups('Glutei')).toContain('gambe')
    expect(suggestedGroups('Core')).toEqual(['addome'])
    expect(suggestedGroups('Giorno A')).toEqual([])
  })
})

describe('chiusura automatica', () => {
  const start = new Date('2026-09-28T18:00:00')
  const last = new Date('2026-09-28T18:50:00')
  const at = (min: number) => new Date(last.getTime() + min * 60000)
  const inProgress = (dayId = 'push') => {
    const s = base()
    const day = s.days.find((d) => d.id === dayId)!
    const draft = createDraft(day, s.sessions, start)
    draft.exercises[day.exercises[0].id].sets[0].done = true
    s.drafts[dayId] = markActivity(draft, last)
    return s
  }

  it('si chiude 2 ore dopo l’ultima serie, con la data e la durata di allora', () => {
    const s = inProgress()
    expect(staleSessions(s, at(119))).toEqual([])
    const closed = staleSessions(s, at(60 * 40))[0]
    expect(closed.date).toBe(last.toISOString())
    expect(closed.durationMin).toBe(50)
    expect(closed.exercises).toHaveLength(1)
    expect(closed.exercises[0].sets).toHaveLength(1)
  })

  it('senza serie spuntate non salva niente', () => {
    const s = base()
    const draft = createDraft(push(s), s.sessions, start)
    draft.exercises['chest-press'].sets = applyEntry(draft.exercises['chest-press'].sets, 0, 0, 'w', 50)
    s.drafts.push = draft
    expect(staleSessions(s, at(60 * 40))).toEqual([])
  })

  it('una bozza di prima dell’aggiornamento usa l’ora di inizio, senza durata', () => {
    const s = inProgress()
    delete s.drafts.push.lastDoneAt
    const closed = staleSessions(s, at(60 * 40))[0]
    expect(closed.date).toBe(start.toISOString())
    expect(closed.durationMin).toBeUndefined()
  })

  it('riaperto, resta aperto altre 2 ore e tiene la data di allora', () => {
    const s = inProgress()
    s.drafts.push.reopenedAt = at(600).toISOString()
    expect(staleSessions(s, at(601))).toEqual([])
    s.drafts.push = markActivity(s.drafts.push, at(700))
    expect(staleSessions(s, at(819))).toEqual([])
    expect(staleSessions(s, at(820))[0].date).toBe(last.toISOString())
  })

  it('se ce n’è più di uno parte dal più vecchio', () => {
    const s = inProgress('push')
    s.drafts.pull = { ...inProgress('pull').drafts.pull, lastDoneAt: at(-1440).toISOString() }
    expect(staleSessions(s, at(600)).map((x) => x.dayId)).toEqual(['pull', 'push'])
  })

  it('anche con Termina vale la data dell’ultima serie', () => {
    const { push: draft } = inProgress().drafts
    expect(draftEnd(draft, false, at(60)).getTime()).toBe(last.getTime())
    expect(draftEnd(draft, true, at(60)).getTime()).toBe(at(60).getTime())
  })
})

describe('allenamento iniziato', () => {
  it('aprire un giorno senza toccare niente non lo fa partire', () => {
    const s = base()
    const day = push(s)
    const draft = createDraft(day, s.sessions)
    expect(isStarted(day, undefined, s.sessions)).toBe(false)
    expect(isStarted(day, draft, s.sessions)).toBe(false)
    expect(isStarted(day, JSON.parse(JSON.stringify(syncDraft(day, draft, s.sessions))), s.sessions)).toBe(false)
  })

  it('basta una serie segnata, un peso cambiato o una serie in piu', () => {
    const s = base()
    const day = push(s)
    const change = (fn: (sets: DraftSet[]) => DraftSet[]) => {
      const draft = createDraft(day, s.sessions)
      const ex = draft.exercises['chest-press']
      draft.exercises['chest-press'] = { ...ex, sets: fn(ex.sets) }
      return isStarted(day, draft, s.sessions)
    }
    expect(change((sets) => sets.map((r, i) => (i ? r : { ...r, done: true })))).toBe(true)
    expect(change((sets) => applyEntry(sets, 0, 0, 'w', 50))).toBe(true)
    expect(change((sets) => [...sets, sets[0]])).toBe(true)
  })
})

describe('esportazione PDF', () => {
  const decode = (bytes: Uint8Array) => new TextDecoder('ascii').decode(bytes)

  it('genera un PDF 1.4 valido con tabella xref coerente, superset e record', () => {
    const s = base()
    const workout: Session = {
      id: 'push-2026-10-01',
      dayId: 'push',
      dayName: 'Push',
      color: 'corallo',
      date: new Date('2026-10-01T18:15:00').toISOString(),
      durationMin: 52,
      exercises: [
        {
          exId: 'chest-press',
          name: 'Chest press',
          sets: [
            [{ w: 47.5, r: 8 }],
            [{ w: 45, r: 8 }],
            [{ w: 45, r: 7 }],
          ],
        },
        {
          exId: 'croci-cavi',
          name: 'Croci ai cavi',
          parts: ['Cavi alti', 'Cavi bassi'],
          sets: [
            [{ w: 27, r: 10 }, { w: 14, r: 10 }],
            [{ w: 25, r: 10 }, { w: 12, r: 9 }],
          ],
        },
        {
          exId: 'trazioni',
          name: 'Trazioni alla sbarra',
          sets: [[{ w: null, r: 10 }]],
        },
      ],
    }

    const bytes = buildWorkoutPdf(workout, { days: s.days, sessions: s.sessions })
    const text = decode(bytes)

    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('(Push)')
    expect(text).toContain('(52 min)')
    expect(text).toContain('(Chest press)')
    expect(text).toContain('(Superset: A Cavi alti + B Cavi bassi)')
    expect(text).toContain('(ZAVORRA)')
    expect(text).toContain('(NUOVI RECORD)')
    expect(text).toContain('(Pagina 1 di 1)')

    // Verifica offset esatto della tabella xref
    const m = text.match(/startxref\n(\d+)\n%%EOF/)
    expect(m).not.toBeNull()
    const xrefPos = Number(m![1])
    expect(text.slice(xrefPos, xrefPos + 5)).toBe('xref\n')
  })

  it('fa stare un allenamento tipico da 7 esercizi in una sola pagina', () => {
    const s = base()
    const pushDay = push(s)
    const workout: Session = {
      id: 'push-full',
      dayId: pushDay.id,
      dayName: pushDay.name,
      color: pushDay.color,
      date: new Date('2026-10-02T18:00:00').toISOString(),
      durationMin: 55,
      exercises: pushDay.exercises.map((ex) => ({
        exId: ex.id,
        name: ex.name,
        parts: ex.parts,
        sets: Array.from({ length: ex.sets }, () =>
          ex.parts ? [{ w: 25, r: 10 }, { w: 12, r: 10 }] : [{ w: 40, r: 8 }],
        ),
      })),
    }

    const text = decode(buildWorkoutPdf(workout, { days: s.days, sessions: s.sessions }))
    expect(text).toContain('/Count 1')
    expect(text).toContain('(Pagina 1 di 1)')
  })

  it('impagina su piu pagine quando ci sono moltissimi esercizi', () => {
    const many: Session = {
      id: 'long-1',
      dayId: 'full',
      dayName: 'Full Body Più Lungo',
      color: 'blu',
      date: new Date('2026-10-05T10:00:00').toISOString(),
      exercises: Array.from({ length: 16 }, (_, i) => ({
        exId: `ex-${i}`,
        name: `Esercizio ${i + 1} con accento è`,
        sets: [
          [{ w: 40 + i, r: 10 }],
          [{ w: 40 + i, r: 10 }],
          [{ w: 40 + i, r: 10 }],
        ],
      })),
    }

    const text = decode(buildWorkoutPdf(many))
    expect(text).toMatch(/\/Count [2-9]/)
    expect(text).toContain('(Pagina 1 di ')
    expect(text).toContain('(Pagina 2 di ')
    // 'è' (0xE8 = ottale 350) codificato correttamente in WinAnsi
    expect(text).toContain('\\350')
  })

  it('crea nomi file sicuri con data locale', () => {
    const s: Session = {
      id: 'x',
      dayId: 'd',
      dayName: 'Gambe & Glutei (Più)',
      color: 'verde',
      date: new Date(2026, 9, 14, 19, 30).toISOString(),
      exercises: [],
    }
    expect(workoutPdfFilename(s)).toBe('allenamento-gambe-glutei-piu-2026-10-14.pdf')
  })

  it('esporta i progressi di un giorno della scheda con grafici e superset A/B in una pagina', () => {
    const s = base()
    const pushDay = push(s)
    s.sessions.push(
      session('push', '2026-10-03T18:00:00', { 'chest-press': [[47.5, 8], [45, 8], [45, 8]] }),
      session('push', '2026-10-10T18:00:00', { 'chest-press': [[50, 8], [47.5, 8], [47.5, 8]] }),
    )

    const bytes = buildDayProgressPdf(pushDay, s.sessions, { now: new Date(2026, 9, 12) })
    const text = decode(bytes)

    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('/Count 1')
    expect(text).toContain('(Push)')
    expect(text).toContain('(50 kg)')
    expect(text).toContain('(+5 kg)')
    expect(text).toContain('(3A)')
    expect(text).toContain('(3B)')
    expect(text).toContain('(Pagina 1 di 1)')
    expect(dayProgressPdfFilename(pushDay, new Date(2026, 9, 12))).toBe(
      'progressi-push-2026-10-12.pdf',
    )
  })

  it('rispetta la metrica scelta nel PDF dei progressi', () => {
    const s = base()
    const pushDay = push(s)
    s.sessions.push(
      session('push', '2026-10-03T18:00:00', { 'chest-press': [[45, 8], [45, 8], [45, 8]] }),
      session('push', '2026-10-10T18:00:00', { 'chest-press': [[50, 9], [47.5, 8], [47.5, 8]] }),
    )

    const text = decode(buildDayProgressPdf(pushDay, s.sessions, { metric: 'ripetizioni' }))
    expect(text).toContain('PROGRESSI \\267 RIPETIZIONI')
    expect(text).toContain('(25 rip)')
  })
})

describe('condivisione scheda via link', () => {
  it('codifica e decodifica la scheda completa con superset, note, corpo libero e icone', async () => {
    const days: Day[] = structuredClone(templateState().days)
    days[0].exercises[0].icon = 'panca-piana'
    days[1].exercises[0].note = 'Presa neutra — più controllo'

    const token = await encodePlan(days)
    expect(token).toMatch(/^z[A-Za-z0-9_-]+$/)
    // La compressione mantiene il link compatto anche per 18 esercizi
    expect(token.length).toBeLessThan(1100)

    const decoded = await decodePlan(token)
    expect(decoded).toEqual(days)
  })

  it('supporta anche il formato non compresso come fallback', async () => {
    const days = templateState().days.slice(0, 1)
    const token = await encodePlan(days, { compress: false })
    expect(token).toMatch(/^u[A-Za-z0-9_-]+$/)
    expect(await decodePlan(token)).toEqual(days)
  })

  it('costruisce ed estrae il token dal link sia via hash sia via query', async () => {
    const token = await encodePlan(templateState().days)
    const url = buildShareUrl(token, {
      origin: 'https://la-mia-scheda-gym.netlify.app',
      pathname: '/',
    })
    expect(url).toBe(`https://la-mia-scheda-gym.netlify.app/#/importa/${token}`)

    const parsed = new URL(url)
    expect(extractShareToken(parsed)).toBe(token)
    expect(parseHash(parsed.hash)).toEqual({ name: 'import', token })
    expect(extractShareToken({ hash: '', search: `?scheda=${token}` })).toBe(token)
    expect(extractShareToken({ hash: '#/scheda', search: '' })).toBeNull()
  })

  it('rifiuta link vuoti, corrotti o con struttura non valida', async () => {
    expect(await decodePlan('')).toBeNull()
    expect(await decodePlan('xabc')).toBeNull()
    expect(await decodePlan('z!!!non-valido!!!')).toBeNull()
    expect(await decodePlan('zAAAA')).toBeNull()
    const badJson = 'u' + btoa(JSON.stringify([2, []])).replace(/=+$/, '')
    expect(await decodePlan(badJson)).toBeNull()
    const emptyDays = 'u' + btoa(JSON.stringify([1, []])).replace(/=+$/, '')
    expect(await decodePlan(emptyDays)).toBeNull()
  })

  it('collega la scheda importata allo storico esistente quando i nomi coincidono', () => {
    const current = freshState()
    current.onboarded = true
    current.days = [
      {
        id: 'mio-push',
        name: 'Push',
        color: 'corallo',
        exercises: [
          { id: 'mia-panca', name: 'Panca piana', target: 8, sets: 3, rest: 120, step: 2.5 },
        ],
      },
    ]
    current.sessions = [session('mio-push', '2026-10-01T08:00:00', { 'mia-panca': [[60, 8]] })]

    const imported: Day[] = [
      {
        id: 'push',
        name: 'Push',
        color: 'blu',
        exercises: [
          { id: 'panca-piana', name: 'Panca piana', target: 10, sets: 4, rest: 120, step: 2.5 },
        ],
      },
    ]

    const linked = linkImportedPlan(imported, current)
    expect(linked[0].id).toBe('mio-push')
    expect(linked[0].exercises[0].id).toBe('mia-panca')
    expect(linked[0].exercises[0].sets).toBe(4)
  })

  it('riconosce se due schede sono uguali o diverse', () => {
    const a = templateState().days
    const b = structuredClone(a)
    expect(plansEqual(a, b)).toBe(true)
    b[0].exercises[0].sets = 4
    expect(plansEqual(a, b)).toBe(false)
  })

  it('gestisce accenti, emoji, giorni vuoti e superset nel round-trip', async () => {
    const days: Day[] = [
      {
        id: 'giorno-forza',
        name: 'Forza & Mobilità 💪',
        color: 'viola',
        exercises: [
          {
            id: 'spinte-30',
            name: 'Spinte manubri 30°',
            note: 'Fermo al petto — più controllo',
            parts: ['Destro', 'Sinistro'],
            target: null,
            sets: 4,
            rest: 0,
            step: 0,
            bodyweight: true,
            icon: 'panca-inclinata',
          },
        ],
      },
      {
        id: 'riposo-attivo',
        name: 'Cardio',
        color: 'rosa',
        exercises: [],
      },
    ]

    const token = await encodePlan(days)
    expect(await decodePlan(token)).toEqual(days)
  })

  it('non va in errore con URI malformati, token troppo lunghi, id duplicati o icone sconosciute', async () => {
    expect(parseHash('#/importa/%E0%A4%A')).toEqual({ name: 'import', token: '%E0%A4%A' })
    expect(extractShareToken({ hash: '#/importa/%E0%A4%A', search: '' })).toBe('%E0%A4%A')
    expect(await decodePlan('u' + 'A'.repeat(35_000))).toBeNull()

    // Token creato a mano con colore fuori range, icona inesistente e nomi/id duplicati
    const wire = [
      1,
      [
        ['Push', 99, [['Panca', 3, 8, 90, 2.5, { k: 'inesistente' }], ['Panca', 3, 8, 90, 2.5]]],
        ['Push', 1, [['Squat', 3, 8, 120, 5]]],
      ],
    ]
    const raw = btoa(JSON.stringify(wire)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const decoded = await decodePlan(`u${raw}`)
    expect(decoded).not.toBeNull()
    expect(decoded![0].id).toBe('push')
    expect(decoded![1].id).toBe('push-2')
    expect(decoded![0].color).toBe('corallo')
    expect(decoded![0].exercises[0].id).toBe('panca')
    expect(decoded![0].exercises[1].id).toBe('panca-2')
    expect(decoded![0].exercises[0].icon).toBeUndefined()
  })
})



