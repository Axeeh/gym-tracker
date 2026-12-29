import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react'
import type { AppState, ColorKey, Day, Exercise } from '../types'
import { COLORS } from '../logic'
import { fmtClock, fmtDate, fmtNum, nDays, nEx, planAsText } from '../format'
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
import { Pictogram, Sheet, Stepper } from '../ui'
import { ICON_KEYS, ICONS, iconFor } from '../icons'

const COLOR_NAMES: Record<ColorKey, string> = {
  corallo: 'Corallo',
  blu: 'Blu',
  verde: 'Verde',
  viola: 'Viola',
  giallo: 'Giallo',
  rosa: 'Rosa',
}

// La scheda: un riquadro per giorno, i suoi esercizi si aprono con un tocco
export function Plan({ state }: { state: AppState }) {
  const { days } = state
  const [next, setNext] = useState<AppState | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const onBackupFile = async (file: File | undefined) => {
    if (!file) return
    const backup = await readBackup(file)
    if (backup) setNext(backup)
    else toast('Questo file non è un backup di Scheda')
  }

  const copyText = async () => {
    const ok = await copyToClipboard(planAsText(state.days, state.sessions))
    toast(ok ? 'Scheda copiata, puoi incollarla nelle note' : 'Non sono riuscito a copiare')
  }

  return (
    <main className="screen plan">
      <header className="head">
        <div className="head-row">
          <h1>Scheda</h1>
          {days.length > 0 && (
            <button
              type="button"
              className="btn btn-text"
              onClick={() => setShareOpen(true)}
              aria-label="Condividi la scheda con un link"
            >
              <Share2 size={18} aria-hidden="true" />
              Condividi
            </button>
          )}
        </div>
      </header>

      {days.length > 0 && (
        <nav className="day-cards" aria-label="Giorni della scheda">
          {days.map((d) => (
            <a key={d.id} className="plate day-card" href={`#/scheda/${d.id}`} data-color={d.color}>
              <span className="day-card-top">
                <span className={`day-card-name${d.name.length > 12 ? ' is-long' : ''}`}>{d.name}</span>
                <span className="day-card-count">{nEx(d.exercises.length)}</span>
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
          Aggiungi un giorno
        </button>
        <a className="row" href="#/crea">
          <span className="ex-icon">
            <Wand2 size={22} aria-hidden="true" />
          </span>
          Crea una nuova scheda
        </a>
      </div>

      <h2 className="section-title">I tuoi dati</h2>
      <div className="group">
        <button type="button" className="row" onClick={exportBackup}>
          <Download size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">Esporta un backup</span>
            <span className="row-sub">
              {state.lastBackup
                ? `Ultimo backup il ${new Date(state.lastBackup).toLocaleDateString('it-IT', { dateStyle: 'medium' })}`
                : 'Nessun backup'}
            </span>
          </span>
        </button>
        <button type="button" className="row" onClick={() => fileRef.current?.click()}>
          <Upload size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">Importa un backup</span>
            <span className="row-sub">Sostituisce i dati di questo telefono</span>
          </span>
        </button>
        <button type="button" className="row" onClick={copyText}>
          <Copy size={22} aria-hidden="true" className="row-end" />
          <span className="row-main">
            <span className="row-title">Copia la scheda come testo</span>
            <span className="row-sub">Include gli ultimi pesi</span>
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
      <p className="muted">I dati restano solo su questo telefono.</p>

      <ShareSheet open={shareOpen && !next} days={days} onClose={() => setShareOpen(false)} />

      <Sheet open={!!next} onClose={() => setNext(null)} labelledBy="confirm-title">
        {next && (
          <>
            <h2 id="confirm-title">Sostituire i dati?</h2>
            <p>
              Il backup contiene {next.days.length} giorni e {realCount(next)}{' '}
              allenamenti
              {next.lastBackup ? `, salvato il ${fmtDate(next.lastBackup)}` : ''}. I
              dati attuali di questo telefono ({realCount(state)} allenamenti) verranno sostituiti.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  replaceState(next)
                  setNext(null)
                  toast('Backup importato')
                }}
              >
                Sostituisci i dati
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setNext(null)}>
                Annulla
              </button>
            </div>
          </>
        )}
      </Sheet>
    </main>
  )
}

type Confirm = { kind: 'exercise'; ex: Exercise } | { kind: 'day' } | null

// Un editor che si apre in fondo allo schermo resterebbe coperto: la pagina scorre quanto basta per
// vederlo. Se e' piu' alto dello schermo, la sua riga va in cima
const revealEditor = (el: HTMLElement | null) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.parentElement?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
}

// Un giorno appena creato si apre con nome e colore gia' da modificare
let justAdded: string | null = null

export function PlanDay({ state, dayId }: { state: AppState; dayId: string }) {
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
          <h2>Giorno non trovato</h2>
          <a className="btn btn-secondary" href="#/scheda">
            Torna alla scheda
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
            Scheda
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
                  <span className="row-title">{ex.name || 'Senza nome'}</span>
                  <span className="row-sub">
                    {ex.sets} serie · {ex.target != null ? `${ex.target} rip` : 'rip libere'} · recupero {fmtClock(ex.rest)}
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
            Aggiungi esercizi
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
            <span className="row-main row-title">Modifica giorno</span>
            <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
          </button>
          {editDay && (
            <div className="editor" id="day-editor" ref={revealEditor}>
              <label>
                <span className="label">Nome del giorno</span>
                <input
                  className="text-input"
                  value={day.name}
                  maxLength={24}
                  onChange={(e) => updateDay(day.id, { name: e.target.value })}
                  onBlur={(e) => !e.target.value.trim() && updateDay(day.id, { name: 'Giorno' })}
                />
              </label>
              <div>
                <span className="label" id="color-label">
                  Colore
                </span>
                <div className="swatches" role="group" aria-labelledby="color-label">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="swatch"
                      data-color={c}
                      aria-pressed={day.color === c}
                      aria-label={COLOR_NAMES[c]}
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
                Elimina giorno
              </button>
            </div>
          )}
        </div>
      </div>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} labelledBy="confirm-title">
        {confirm?.kind === 'exercise' && (
          <>
            <h2 id="confirm-title">Eliminare “{confirm.ex.name}”?</h2>
            <p>Esce dalla scheda. Gli allenamenti già salvati restano nello storico.</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  deleteExercise(day.id, confirm.ex.id)
                  setOpenEx(null)
                  setConfirm(null)
                  toast('Esercizio eliminato')
                }}
              >
                Elimina esercizio
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
                Annulla
              </button>
            </div>
          </>
        )}
        {confirm?.kind === 'day' && (
          <>
            <h2 id="confirm-title">Eliminare “{day.name}”?</h2>
            <p>
              Il giorno e i suoi esercizi ({day.exercises.length}) escono dalla scheda. Gli
              allenamenti già salvati restano nello storico.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  replaceRoute('/scheda')
                  deleteDay(day.id)
                  toast('Giorno eliminato')
                }}
              >
                Elimina giorno
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
                Annulla
              </button>
            </div>
          </>
        )}
      </Sheet>
    </main>
  )
}

function ShareSheet({ open, days, onClose }: { open: boolean; days: Day[]; onClose: () => void }) {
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
      toast('Link copiato')
    } else {
      toast('Non sono riuscito a copiare il link')
    }
  }

  const share = async () => {
    if (!url) return
    const res = await nativeShareUrl(url)
    if (res === 'shared') {
      onClose()
      toast('Link pronto per la condivisione')
    } else if (res === 'unsupported') {
      await copy()
    }
  }

  return (
    <Sheet open={open} onClose={onClose} labelledBy="share-title">
      <h2 id="share-title">Condividi la scheda</h2>
      <p>
        Chi apre questo link importa subito {nDays(days.length)} e {nEx(totalEx)}. I tuoi pesi e lo
        storico restano solo sul tuo telefono.
      </p>
      <ul className="share-days" aria-label="Giorni inclusi nel link">
        {days.map((d) => (
          <li key={d.id} data-color={d.color}>
            <span className="share-day-name">
              <span className="dot" aria-hidden="true" />
              {d.name}
            </span>
            <span>{nEx(d.exercises.length)}</span>
          </li>
        ))}
      </ul>
      <input
        className="share-link"
        type="text"
        readOnly
        value={url}
        aria-label="Link per condividere la scheda"
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="sheet-actions">
        {canNativeShare ? (
          <>
            <button type="button" className="btn btn-primary" disabled={!url} onClick={share}>
              <Share2 size={18} aria-hidden="true" />
              Condividi link
            </button>
            <button type="button" className="btn btn-secondary" disabled={!url} onClick={copy}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? 'Link copiato' : 'Copia link'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={!url} onClick={copy}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? 'Link copiato' : 'Copia link'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Chiudi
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
  const update = (patch: Partial<Exercise>) => updateExercise(day.id, ex.id, patch)
  const current = iconFor(ex)
  const [showIcons, setShowIcons] = useState(false)

  return (
    <div className="editor" id={`edit-${ex.id}`} ref={revealEditor}>
      <div className="editor-row">
        <span>Serie</span>
        <Stepper value={ex.sets} min={1} max={10} step={1} label="serie" onChange={(v) => update({ sets: v })} />
      </div>
      <div className="editor-row">
        <span>Ripetizioni{ex.target == null && <small>Senza obiettivo</small>}</span>
        <Stepper
          value={ex.target ?? 0}
          min={0}
          max={50}
          step={1}
          label="ripetizioni obiettivo"
          format={(v) => (v === 0 ? '–' : String(v))}
          onChange={(v) => update({ target: v === 0 ? null : v })}
        />
      </div>
      <div className="editor-row">
        <span>Recupero</span>
        <Stepper
          value={ex.rest}
          min={0}
          max={600}
          step={15}
          label="recupero"
          format={fmtClock}
          onChange={(v) => update({ rest: v })}
        />
      </div>
      <div className="editor-row">
        <span>Aumento di peso</span>
        <Stepper
          value={ex.step}
          min={0}
          max={20}
          step={0.5}
          label="aumento di peso"
          format={(v) => `${fmtNum(v)} kg`}
          onChange={(v) => update({ step: v })}
        />
      </div>

      <label>
        <span className="label">Nome</span>
        <input
          className="text-input"
          value={ex.name}
          onChange={(e) => update({ name: e.target.value })}
          onBlur={(e) => !e.target.value.trim() && update({ name: 'Esercizio' })}
        />
      </label>
      <label>
        <span className="label">Nota</span>
        <input
          className="text-input"
          placeholder="Facoltativa"
          value={ex.note ?? ''}
          onChange={(e) => update({ note: e.target.value || undefined })}
        />
      </label>

      <label className="editor-row">
        <span>Superset</span>
        <input
          type="checkbox"
          className="switch"
          checked={!!ex.parts}
          onChange={(e) => update({ parts: e.target.checked ? ['Esercizio A', 'Esercizio B'] : undefined })}
        />
      </label>
      {ex.parts && (
        <div className="editor-2col">
          {ex.parts.map((name, p) => (
            <label key={p}>
              <span className="label">Parte {p === 0 ? 'A' : 'B'}</span>
              <input
                className="text-input"
                value={name}
                onChange={(e) => {
                  const parts: [string, string] = [...ex.parts!]
                  parts[p] = e.target.value
                  update({ parts })
                }}
              />
            </label>
          ))}
        </div>
      )}

      <label className="editor-row">
        <span>
          Corpo libero
          <small>Indica solo la zavorra</small>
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
        <span className="row-main">Cambia icona</span>
        <Pictogram icon={current} />
        <ChevronRight className="row-end chev" size={20} aria-hidden="true" />
      </button>
      {showIcons && (
        <div className="icon-grid" role="group" aria-label="Icone degli esercizi">
          {ICON_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="icon-choice"
              aria-pressed={current === key}
              aria-label={ICONS[key].label}
              title={ICONS[key].label}
              onClick={() => update({ icon: key })}
            >
              <Pictogram icon={key} size={30} />
            </button>
          ))}
        </div>
      )}

      <div className="editor-tools">
        <div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Sposta su"
            disabled={first}
            onClick={() => moveExercise(day.id, ex.id, -1)}
          >
            <ArrowUp size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Sposta giù"
            disabled={lastOne}
            onClick={() => moveExercise(day.id, ex.id, 1)}
          >
            <ArrowDown size={20} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="btn btn-text danger" onClick={onDelete}>
          <Trash2 size={18} aria-hidden="true" />
          Elimina
        </button>
      </div>
    </div>
  )
}
