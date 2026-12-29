// Available color tokens for plan days.
// Persisted in localStorage (scheda.v1), backups, and CSS selectors — keep keys stable.
export type ColorKey = 'corallo' | 'blu' | 'verde' | 'viola' | 'giallo' | 'rosa'

// A single logged entry: weight in kg and reps. null = omitted
export type Entry = { w: number | null; r: number | null }

export type Exercise = {
  id: string
  name: string
  note?: string
  // Superset: pair of exercises done back-to-back. Omitted = single exercise
  parts?: [string, string]
  // Target rep count (single number). null = no fixed target (e.g. max reps)
  target: number | null
  sets: number
  // Rest time between sets in seconds
  rest: number
  // Suggested weight increment once the target is hit across all sets
  step: number
  // Bodyweight exercise: weight, when present, represents added load
  bodyweight?: boolean
  // Key in ICONS; omitted = guessed from the exercise name
  icon?: string
}

export type Day = {
  id: string
  name: string
  color: ColorKey
  exercises: Exercise[]
}

// A logged exercise: one Entry per part (1 for standard, 2 for supersets)
export type LoggedExercise = {
  exId: string
  name: string
  parts?: [string, string]
  sets: Entry[][]
}

export type Session = {
  id: string
  dayId: string
  dayName: string
  color: ColorKey
  date: string
  durationMin?: number
  // 'note' = starting weights imported from a plain-text note
  source?: 'note'
  exercises: LoggedExercise[]
}

export type DraftSet = { e: Entry[]; done: boolean }

export type DraftExercise = {
  exId: string
  sets: DraftSet[]
  // Added kg applied from the progression suggestion, so it can be undone
  bumped?: number
}

// In-progress workout, persisted on every change
export type Draft = {
  dayId: string
  startedAt: string
  // Timestamp of the last checked set: used as the saved workout date.
  // Absent in drafts created before this field was introduced
  lastDoneAt?: string
  // Latest activity after reopening an auto-closed workout: delays the next auto-close without shifting the date
  reopenedAt?: string
  exercises: Record<string, DraftExercise>
}

export type AppState = {
  v: 1
  days: Day[]
  sessions: Session[]
  drafts: Record<string, Draft>
  lastBackup?: string
  // false until the user picks a starting point on the Welcome screen
  onboarded: boolean
}
