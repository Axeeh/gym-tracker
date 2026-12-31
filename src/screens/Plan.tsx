import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Globe,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react'
import type { AppState, Day, Exercise } from '../types'
import { COLORS } from '../logic'
import { fmtClock, fmtDate, fmtNum, nDays, nEx, nSets, nWorkouts, planAsText } from '../format'
import {
  addDay,
  deleteDay,
  deleteExercise,
  moveExercise,
  replaceState,
  updateDay,
  updateExercise,
} from '../store'
import { toast } from '../flash'
import { exportBackup, readBackup, realCount } from '../backup'
import { buildShareUrl, copyToClipboard, encodePlan, nativeShareUrl } from '../share'
import { go, replaceRoute } from '../device'
import { localeFor, setLang, useI18n } from '../i18n'
import { Pictogram, Seg, Sheet, Stepper } from '../ui'
import { ICON_KEYS, iconFor, iconLabel } from '../icons'

// Plan overview: one solid color block per day; tapping opens that day's exercise list
export function Plan({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const { days } = state
  const [next, setNext] = useState<AppState | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const onBackupFile = async (file: File | undefined) => {
    if (!file) return
    const backup = await readBackup(file)
    if (backup) setNext(backup)
    else toast(t.welcome.invalidBackup)
  }

  const copyText = async () => {
    const ok = await copyToClipboard(planAsText(state.days, state.sessions, lang))
    toast(ok ? t.plan.copiedToast : t.plan.copyFailedToast)
  }

  return (
    <main className="screen plan">
      <header className="head">
        <div className="head-row">
          <h1>{t.plan.title}</h1>
          {days.length > 0 && (
            <button
              type="button"
              className="btn btn-text"
              onClick={() => setShareOpen(true)}
              aria-label={t.plan.shareLabel}
            >
              <Share2 size={18} aria-hidden="true" />
              {t.plan.share}
            </button>
          )}
        </div>
      </header>

      {days.length > 0 && (
        <nav className="day-cards" aria-label={t.plan.daysLabel}>
          {days.map((d) => (
            <a key={d.id} className="plate day-card" href={`#/scheda/${d.id}`} data-color={d.color}>
              <span className="day-card-top">
                <span className={`day-card-name${d.name.length > 12 ? ' is-long' : ''}`}>{d.name}</span>
                <span className="day-card-count">{nEx(d.exercises.length, lang)}</span>
              </span>
              {d.exercises.length > 0 && (
                <span className="day-card-icons">
                  {d.exercises.map((ex) => (
                    <Pictogram key={ex.id} icon={iconFor(ex)} size={32} />
                  ))}
                </span>
              )}
            </a>
          ))}
        </nav>
      )}

      <div className="group plan-actions">
        <button
          type="button"
          className="row"
          onClick={() => {
            justAdded = addDay()
            go(`/scheda/${justAdded}`)
          }}
        >
          <span className="ex-icon">
            <Plus size={22} aria-hidden="true" />
          </span>
          {t.plan.addDay}
        </button>
        <a className="row" href="#/crea">
          <span className="ex-icon">
            <Wand2 size={22} aria-hidden="true" />
          </span>
          {t.plan.createNewPlan}
        </a>
      </div>

      <h2 className="section-title">{t.plan.yourData}</h2>
      <div className="group">
        <button type="button" className="row" onClick={exportBackup}>
          <Download size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">{t.plan.exportBackup}</span>
            <span className="row-sub">
              {state.lastBackup
                ? t.plan.lastBackup(
                    new Date(state.lastBackup).toLocaleDateString(localeFor(lang), {
                      dateStyle: 'medium',
                    }),
                  )
                : t.plan.noBackup}
            </span>
          </span>
        </button>
        <button type="button" className="row" onClick={() => fileRef.current?.click()}>
          <Upload size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">{t.plan.importBackup}</span>
            <span className="row-sub">{t.plan.importBackupSub}</span>
          </span>
        </button>
        <button type="button" className="row" onClick={copyText}>
          <Copy size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">{t.plan.copyPlanText}</span>
            <span className="row-sub">{t.plan.copyPlanTextSub}</span>
          </span>
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          onBackupFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <h2 className="section-title">{t.plan.settingsTitle}</h2>
      <div className="group">
        <div className="row setting-row">
          <Globe size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">{t.plan.language}</span>
          </span>
          <Seg
            label={t.plan.language}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'it', label: 'Italiano' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>
      </div>

      <p className="muted">{t.plan.localOnly}</p>

      <ShareSheet open={shareOpen && !next} days={days} onClose={() => setShareOpen(false)} />

      <Sheet open={!!next} onClose={() => setNext(null)} labelledBy="confirm-title">
        {next && (
          <>
            <h2 id="confirm-title">{t.plan.replaceTitle}</h2>
            <p>
              {t.plan.replaceBody(
                nDays(next.days.length, lang),
                nWorkouts(realCount(next), lang),
                next.lastBackup ? fmtDate(next.lastBackup, lang) : null,
                nWorkouts(realCount(state), lang),
              )}
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  replaceState(next)
                  setNext(null)
                  toast(t.plan.backupImportedToast)
                }}
              >
                {t.plan.replaceAction}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setNext(null)}>
                {t.common.cancel}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </main>
  )
}

type Confirm = { kind: 'exercise'; ex: Exercise } | { kind: 'day' } | null

// Scroll an editor opened near the bottom into view; if taller than the viewport, align its row to the top
const revealEditor = (el: HTMLElement | null) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.parentElement?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
}

// Newly created days open directly into the name & color editor
let justAdded: string | null = null

export function PlanDay({ state, dayId }: { state: AppState; dayId: string }) {
  const { lang, t } = useI18n()
  const { days } = state
  const day = days.find((d) => d.id === dayId)
  const [openEx, setOpenEx] = useState<string | null>(null)
  const [editDay, setEditDay] = useState(justAdded === dayId)
  const [confirm, setConfirm] = useState<Confirm>(null)

  useEffect(() => {
    justAdded = null
  }, [])

  if (!day) {
    return (
      <main className="screen">
        <div className="empty">
          <h2>{t.common.dayNotFound}</h2>
          <a className="btn btn-secondary" href="#/scheda">
            {t.common.backToPlan}
          </a>
        </div>
      </main>
    )
  }

  return (
    <main className="screen plan builder">
      <div className="topbar">
        <div className="topbar-row">
          <a className="back" href="#/scheda">
            <ChevronLeft size={26} aria-hidden="true" />
            {t.plan.title}
          </a>
        </div>
      </div>
      <header className="head day-head" data-color={day.color}>
        <span className="dot" aria-hidden="true" />
        <h1>{day.name}</h1>
      </header>

      <div className="group exercises">
        {day.exercises.map((ex, i) => {
          const open = openEx === ex.id
          return (
            <div key={ex.id} className="row-wrap">
              <button
                type="button"
                className="row"
                aria-expanded={open}
                aria-controls={open ? `edit-${ex.id}` : undefined}
                onClick={() => setOpenEx(open ? null : ex.id)}
              >
                <span className="ex-icon">
                  <Pictogram icon={iconFor(ex)} size={30} />
                </span>
                <span className="row-main">
                  <span className="row-title">{ex.name || t.common.untitled}</span>
                  <span className="row-sub">
                    {nSets(ex.sets, lang)} ·{' '}
                    {ex.target != null ? `${ex.target} ${t.format.repsShort}` : t.plan.freeReps} ·{' '}
                    {t.workout.rest(fmtClock(ex.rest))}
                    {ex.parts && !/superset/i.test(ex.name) && ' · superset'}
                  </span>
                </span>
                <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
              </button>
              {open && (
                <ExerciseEditor
                  day={day}
                  ex={ex}
                  first={i === 0}
                  lastOne={i === day.exercises.length - 1}
                  onDelete={() => setConfirm({ kind: 'exercise', ex })}
                />
              )}
            </div>
          )
        })}
        <div className="row-wrap">
          <a className="row add-row" href={`#/scheda/aggiungi/${day.id}`}>
            <span className="ex-icon">
              <Plus size={22} aria-hidden="true" />
            </span>
            {t.common.addExercises}
          </a>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="row"
            aria-expanded={editDay}
            aria-controls={editDay ? 'day-editor' : undefined}
            onClick={() => setEditDay(!editDay)}
          >
            <span className="ex-icon">
              <Pencil size={22} aria-hidden="true" />
            </span>
            <span className="row-main row-title">{t.plan.editDay}</span>
            <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
          </button>
          {editDay && (
            <div className="editor" id="day-editor" ref={revealEditor}>
              <label>
                <span className="label">{t.plan.dayName}</span>
                <input
                  className="text-input"
                  value={day.name}
                  maxLength={24}
                  onChange={(e) => updateDay(day.id, { name: e.target.value })}
                  onBlur={(e) => !e.target.value.trim() && updateDay(day.id, { name: t.common.defaultDay })}
                />
              </label>
              <div>
                <span className="label" id="color-label">
                  {t.plan.color}
                </span>
                <div className="swatches" role="group" aria-labelledby="color-label">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="swatch"
                      data-color={c}
                      aria-pressed={day.color === c}
                      aria-label={t.colors[c]}
                      onClick={() => updateDay(day.id, { color: c })}
                    >
                      {day.color === c && <Check size={20} strokeWidth={2.6} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-text danger"
                disabled={days.length <= 1}
                onClick={() => setConfirm({ kind: 'day' })}
              >
                <Trash2 size={18} aria-hidden="true" />
                {t.plan.deleteDay}
              </button>
            </div>
          )}
        </div>
      </div>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} labelledBy="confirm-title">
        {confirm?.kind === 'exercise' && (
          <>
            <h2 id="confirm-title">{t.plan.deleteExerciseTitle(confirm.ex.name)}</h2>
            <p>{t.plan.deleteExerciseBody}</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  deleteExercise(day.id, confirm.ex.id)
                  setOpenEx(null)
                  setConfirm(null)
                  toast(t.plan.exerciseDeletedToast)
                }}
              >
                {t.plan.deleteExerciseAction}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
                {t.common.cancel}
              </button>
            </div>
          </>
        )}
        {confirm?.kind === 'day' && (
          <>
            <h2 id="confirm-title">{t.plan.deleteDayTitle(day.name)}</h2>
            <p>{t.plan.deleteDayBody(day.exercises.length)}</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  replaceRoute('/scheda')
                  deleteDay(day.id)
                  toast(t.plan.dayDeletedToast)
                }}
              >
                {t.plan.deleteDay}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
                {t.common.cancel}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </main>
  )
}

function ShareSheet({ open, days, onClose }: { open: boolean; days: Day[]; onClose: () => void }) {
  const { lang, t } = useI18n()
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const totalEx = days.reduce((n, d) => n + d.exercises.length, 0)

  useEffect(() => {
    if (!open || days.length === 0) {
      setUrl('')
      setCopied(false)
      return
    }
    let cancelled = false
    setUrl('')
    setCopied(false)
    void encodePlan(days).then((token) => {
      if (!cancelled) setUrl(buildShareUrl(token))
    })
    return () => {
      cancelled = true
    }
  }, [open, days])

  const copy = async () => {
    if (!url) return
    const ok = await copyToClipboard(url)
    if (ok) {
      setCopied(true)
      toast(t.plan.linkCopied)
    } else {
      toast(t.plan.linkCopyFailed)
    }
  }

  const share = async () => {
    if (!url) return
    const res = await nativeShareUrl(url)
    if (res === 'shared') {
      onClose()
      toast(t.plan.linkReadyToShare)
    } else if (res === 'unsupported') {
      await copy()
    }
  }

  return (
    <Sheet open={open} onClose={onClose} labelledBy="share-title">
      <h2 id="share-title">{t.plan.shareTitle}</h2>
      <p>{t.plan.shareBody(nDays(days.length, lang), nEx(totalEx, lang))}</p>
      <ul className="share-days" aria-label={t.plan.shareDaysLabel}>
        {days.map((d) => (
          <li key={d.id} data-color={d.color}>
            <span className="share-day-name">
              <span className="dot" aria-hidden="true" />
              {d.name}
            </span>
            <span>{nEx(d.exercises.length, lang)}</span>
          </li>
        ))}
      </ul>
      <input
        className="share-link"
        type="text"
        readOnly
        value={url}
        aria-label={t.plan.shareLinkLabel}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="sheet-actions">
        {canNativeShare ? (
          <>
            <button type="button" className="btn btn-primary" disabled={!url} onClick={share}>
              <Share2 size={18} aria-hidden="true" />
              {t.plan.shareLink}
            </button>
            <button type="button" className="btn btn-secondary" disabled={!url} onClick={copy}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? t.plan.linkCopied : t.plan.copyLink}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={!url} onClick={copy}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? t.plan.linkCopied : t.plan.copyLink}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t.common.close}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}

function ExerciseEditor({
  day,
  ex,
  first,
  lastOne,
  onDelete,
}: {
  day: Day
  ex: Exercise
  first: boolean
  lastOne: boolean
  onDelete: () => void
}) {
  const { lang, t } = useI18n()
  const update = (patch: Partial<Exercise>) => updateExercise(day.id, ex.id, patch)
  const current = iconFor(ex)
  const [showIcons, setShowIcons] = useState(false)

  return (
    <div className="editor" id={`edit-${ex.id}`} ref={revealEditor}>
      <div className="editor-row">
        <span>{t.plan.sets}</span>
        <Stepper
          value={ex.sets}
          min={1}
          max={10}
          step={1}
          label={t.plan.setsLower}
          onChange={(v) => update({ sets: v })}
        />
      </div>
      <div className="editor-row">
        <span>
          {t.plan.reps}
          {ex.target == null && <small>{t.plan.noTarget}</small>}
        </span>
        <Stepper
          value={ex.target ?? 0}
          min={0}
          max={50}
          step={1}
          label={t.plan.targetRepsLabel}
          format={(v) => (v === 0 ? '–' : String(v))}
          onChange={(v) => update({ target: v === 0 ? null : v })}
        />
      </div>
      <div className="editor-row">
        <span>{t.plan.rest}</span>
        <Stepper
          value={ex.rest}
          min={0}
          max={600}
          step={15}
          label={t.plan.restLower}
          format={fmtClock}
          onChange={(v) => update({ rest: v })}
        />
      </div>
      <div className="editor-row">
        <span>{t.plan.weightStep}</span>
        <Stepper
          value={ex.step}
          min={0}
          max={20}
          step={0.5}
          label={t.plan.weightStepLower}
          format={(v) => `${fmtNum(v, lang)} kg`}
          onChange={(v) => update({ step: v })}
        />
      </div>

      <label>
        <span className="label">{t.plan.name}</span>
        <input
          className="text-input"
          value={ex.name}
          onChange={(e) => update({ name: e.target.value })}
          onBlur={(e) => !e.target.value.trim() && update({ name: t.common.defaultExercise })}
        />
      </label>
      <label>
        <span className="label">{t.plan.note}</span>
        <input
          className="text-input"
          placeholder={t.plan.optional}
          value={ex.note ?? ''}
          onChange={(e) => update({ note: e.target.value || undefined })}
        />
      </label>

      <label className="editor-row">
        <span>{t.plan.superset}</span>
        <input
          type="checkbox"
          className="switch"
          checked={!!ex.parts}
          onChange={(e) => update({ parts: e.target.checked ? [t.common.partA, t.common.partB] : undefined })}
        />
      </label>
      {ex.parts && (
        <div className="editor-2col">
          {ex.parts.map((name, p) => (
            <label key={p}>
              <span className="label">{t.plan.partLabel(p === 0 ? 'A' : 'B')}</span>
              <input
                className="text-input"
                value={name}
                onChange={(e) => {
                  const parts: [string, string] = [...ex.parts!]
                  parts[p] = e.target.value
                  update({ parts })
                }}
                onBlur={(e) => {
                  if (e.target.value.trim() || !ex.parts) return
                  const parts: [string, string] = [...ex.parts]
                  parts[p] = p === 0 ? t.common.partA : t.common.partB
                  update({ parts })
                }}
              />
            </label>
          ))}
        </div>
      )}

      <label className="editor-row">
        <span>
          {t.plan.bodyweight}
          <small>{t.plan.bodyweightSub}</small>
        </span>
        <input
          type="checkbox"
          className="switch"
          checked={!!ex.bodyweight}
          onChange={(e) => update({ bodyweight: e.target.checked || undefined })}
        />
      </label>

      <button
        type="button"
        className="row change-icon"
        aria-expanded={showIcons}
        onClick={() => setShowIcons(!showIcons)}
      >
        <span className="row-main">{t.plan.changeIcon}</span>
        <Pictogram icon={current} />
        <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
      </button>
      {showIcons && (
        <div className="icon-grid" role="group" aria-label={t.plan.iconsLabel}>
          {ICON_KEYS.map((key) => {
            const label = iconLabel(key, lang)
            return (
              <button
                key={key}
                type="button"
                className="icon-choice"
                aria-pressed={current === key}
                aria-label={label}
                title={label}
                onClick={() => update({ icon: key })}
              >
                <Pictogram icon={key} size={30} />
              </button>
            )
          })}
        </div>
      )}

      <div className="editor-tools">
        <div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t.plan.moveUp}
            disabled={first}
            onClick={() => moveExercise(day.id, ex.id, -1)}
          >
            <ArrowUp size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t.plan.moveDown}
            disabled={lastOne}
            onClick={() => moveExercise(day.id, ex.id, 1)}
          >
            <ArrowDown size={20} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="btn btn-text danger" onClick={onDelete}>
          <Trash2 size={18} aria-hidden="true" />
          {t.common.delete}
        </button>
      </div>
    </div>
  )
}
