import type { AppState, Day, Entry, Session } from './types'
import { getLang, type Lang } from './i18n'

// Ready-made Push / Pull / Legs template plan (without personal weights).
// Rep ranges (e.g. "6-8") are simplified to a single target, the upper bound.
// Exercise IDs stay identical across languages so history and catalog matching work seamlessly.
export const templateDays: Day[] = [
  {
    id: 'push',
    name: 'Push',
    color: 'corallo',
    exercises: [
      { id: 'chest-press', name: 'Chest press', target: 8, sets: 3, rest: 120, step: 5 },
      { id: 'spinte-inclinata', name: 'Spinte manubri inclinata', target: 8, sets: 3, rest: 120, step: 2 },
      {
        id: 'croci-cavi',
        name: 'Superset croci ai cavi',
        parts: ['Cavo alto', 'Cavo basso'],
        target: null,
        sets: 3,
        rest: 90,
        step: 2,
      },
      { id: 'lento-avanti', name: 'Lento avanti', target: 8, sets: 3, rest: 120, step: 2 },
      { id: 'alzate-laterali', name: 'Alzate laterali manubri', target: 10, sets: 3, rest: 90, step: 1 },
      { id: 'french-press', name: 'French press corda', target: 9, sets: 3, rest: 90, step: 4 },
      { id: 'push-down', name: 'Push down manubrio dritto', target: 10, sets: 3, rest: 90, step: 4 },
    ],
  },
  {
    id: 'pull',
    name: 'Pull',
    color: 'blu',
    exercises: [
      {
        id: 'trazioni',
        name: 'Trazioni presa neutra',
        note: 'Max ripetizioni',
        target: null,
        sets: 3,
        rest: 150,
        step: 2.5,
        bodyweight: true,
      },
      {
        id: 'rematore',
        name: 'Rematore presa larga, gomiti alti',
        note: 'Con straps',
        target: 9,
        sets: 3,
        rest: 120,
        step: 2.5,
      },
      {
        id: 'lat-machine',
        name: 'Lat machine presa neutra',
        note: 'Con straps',
        target: 8,
        sets: 3,
        rest: 120,
        step: 5,
      },
      {
        id: 'pulldown-facepull',
        name: 'Superset pulldown e face pull',
        parts: ['Pulldown corda', 'Face pull'],
        target: null,
        sets: 3,
        rest: 90,
        step: 4,
      },
      { id: 'panca-scott', name: 'Panca Scott', target: 9, sets: 3, rest: 90, step: 2 },
      { id: 'hammer-curl', name: 'Hammer curl panca inclinata', target: 7, sets: 3, rest: 90, step: 2 },
    ],
  },
  {
    id: 'legs',
    name: 'Legs',
    color: 'verde',
    exercises: [
      { id: 'hack-squat', name: 'Hack squat', target: 12, sets: 2, rest: 150, step: 5 },
      { id: 'leg-extension', name: 'Leg extension', target: 12, sets: 3, rest: 90, step: 5 },
      { id: 'leg-press', name: 'Leg press', target: 8, sets: 2, rest: 150, step: 10 },
      { id: 'leg-curl', name: 'Leg curl', target: 9, sets: 3, rest: 90, step: 5 },
      { id: 'polpacci', name: 'Polpacci', target: null, sets: 3, rest: 60, step: 5 },
    ],
  },
]

const EN_TEMPLATE_TEXT: Record<string, { name: string; note?: string; parts?: [string, string] }> = {
  'chest-press': { name: 'Chest press' },
  'spinte-inclinata': { name: 'Incline dumbbell press' },
  'croci-cavi': { name: 'Cable fly superset', parts: ['High cable', 'Low cable'] },
  'lento-avanti': { name: 'Dumbbell shoulder press' },
  'alzate-laterali': { name: 'Dumbbell lateral raise' },
  'french-press': { name: 'Cable rope French press' },
  'push-down': { name: 'Straight-bar triceps pushdown' },
  trazioni: { name: 'Neutral-grip pull-ups', note: 'Max reps' },
  rematore: { name: 'Wide-grip machine row, high elbows', note: 'With straps' },
  'lat-machine': { name: 'Neutral-grip lat pulldown', note: 'With straps' },
  'pulldown-facepull': { name: 'Pulldown & face pull superset', parts: ['Rope pulldown', 'Face pull'] },
  'panca-scott': { name: 'Preacher curl' },
  'hammer-curl': { name: 'Incline hammer curl' },
  'hack-squat': { name: 'Hack squat' },
  'leg-extension': { name: 'Leg extension' },
  'leg-press': { name: 'Leg press' },
  'leg-curl': { name: 'Leg curl' },
  polpacci: { name: 'Calf raises' },
}

export function templateDaysFor(lang: Lang = getLang()): Day[] {
  const days = structuredClone(templateDays)
  if (lang === 'it') return days
  return days.map((day) => ({
    ...day,
    exercises: day.exercises.map((ex) => {
      const tr = EN_TEMPLATE_TEXT[ex.id]
      if (!tr) return ex
      return {
        ...ex,
        name: tr.name,
        ...(tr.note !== undefined ? { note: tr.note } : {}),
        ...(tr.parts ? { parts: [...tr.parts] as [string, string] } : {}),
      }
    }),
  }))
}

// First launch: empty plan, prompts the user to choose a starting point
export function freshState(): AppState {
  return { v: 1, days: [], sessions: [], drafts: {}, onboarded: false }
}

export function templateState(lang: Lang = getLang()): AppState {
  return { ...freshState(), days: templateDaysFor(lang), onboarded: true }
}

// Starting point from known weights (e.g. imported from phone notes): one session
// per day with empty reps. weights: exercise id -> one weight array per set
export function noteSessions(
  days: Day[],
  weights: Record<string, number[][]>,
  now = new Date(),
): Session[] {
  return days.map((day) => ({
    id: `note-${day.id}`,
    dayId: day.id,
    dayName: day.name,
    color: day.color,
    date: now.toISOString(),
    source: 'note' as const,
    exercises: day.exercises
      .filter((ex) => weights[ex.id])
      .map((ex) => ({
        exId: ex.id,
        name: ex.name,
        parts: ex.parts,
        sets: weights[ex.id].map((row) => row.map((w): Entry => ({ w, r: null }))),
      })),
  }))
}
