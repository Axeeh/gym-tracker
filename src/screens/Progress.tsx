import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, FileDown, TrendingUp } from 'lucide-react'
import type { AppState, Day, Exercise, Session } from '../types'
import {
  dayProgress,
  inRange,
  progressSeries,
  rangeStart,
  strengthPoints,
  strengthSeries,
  topSet,
  type Metric,
  type Point,
  type Range,
} from '../logic'
import { fmtDate, fmtNum, fmtPct, fmtSet, fmtSets, fmtShortDate, relDay } from '../format'
import { exportDayProgressPdf } from '../pdf'
import { Seg } from '../ui'

// "Progresso" mette insieme peso e ripetizioni; le altre guardano un numero alla volta
type View = 'progresso' | Metric

const UNIT: Record<Metric, string> = { carico: 'kg', ripetizioni: 'rip' }

const VIEWS: { value: View; label: string }[] = [
  { value: 'progresso', label: 'Progresso' },
  { value: 'carico', label: 'Peso' },
  { value: 'ripetizioni', label: 'Ripetizioni' },
]

const RANGES: { value: Range; label: string }[] = [
  { value: 'sett', label: '1 sett' },
  { value: 'mese', label: '1 mese' },
  { value: 'trimestre', label: '3 mesi' },
  { value: 'max', label: 'Max' },
]

const SPAN: Record<Range, string> = {
  sett: 'nell’ultima settimana',
  mese: 'nell’ultimo mese',
  trimestre: 'negli ultimi 3 mesi',
  max: 'dall’inizio',
}

const NO_DATA: Record<View, string> = {
  progresso: 'Registra peso o ripetizioni di almeno una serie.',
  carico: 'Registra il peso di almeno una serie.',
  ripetizioni: 'Registra le ripetizioni di almeno una serie.',
}

// Ricorda la scelta mentre passi da una sezione all'altra. Senza exId si vede tutto il giorno
const memory: { dayId?: string; exId?: string; view: View; range: Range; part: number } = {
  view: 'progresso',
  range: 'max',
  part: 0,
}

export function Progress({ state }: { state: AppState }) {
  const { days, sessions } = state
  const [dayId, setDayId] = useState<string | undefined>(memory.dayId ?? days[0]?.id)
  const day = days.find((d) => d.id === dayId) ?? days[0]
  const [exId, setExId] = useState(memory.exId)
  const ex = day?.exercises.find((e) => e.id === exId)
  const [view, setView] = useState(memory.view)
  const [range, setRange] = useState(memory.range)
  const [part, setPart] = useState(memory.part)

  Object.assign(memory, { dayId: day?.id, exId: ex?.id, view, range, part })

  const openExercise = (id: string | undefined) => {
    setExId(id)
    // A corpo libero di solito il peso non c'e'
    if (view === 'carico' && day?.exercises.find((e) => e.id === id)?.bodyweight)
      setView('progresso')
    window.scrollTo(0, 0)
  }

  const rangeSeg = <Seg quiet label="Periodo" value={range} onChange={setRange} options={RANGES} />

  return (
    <main className="screen" data-color={day?.color}>
      <header className="head">
        <div className="head-row">
          <h1>Progressi</h1>
          {day && day.exercises.length > 0 && (
            <button
              type="button"
              className="btn btn-text"
              onClick={() => exportDayProgressPdf(day, sessions, { metric: view === 'progresso' ? undefined : view })}
              aria-label={`Esporta progressi di ${day.name} in PDF`}
            >
              <FileDown size={18} aria-hidden="true" />
              Esporta PDF
            </button>
          )}
        </div>
      </header>

      {day && (
        <Seg
          label="Giorno"
          value={day.id}
          onChange={(v) => {
            setDayId(v)
            openExercise(undefined)
          }}
          options={days.map((d) => ({ value: d.id, label: d.name, color: d.color }))}
        />
      )}
      {!day || day.exercises.length === 0 ? (
        <div className="empty">
          <h2>Nessun esercizio</h2>
          <p>Aggiungi un esercizio alla scheda per vedere i progressi.</p>
        </div>
      ) : (
        <>
          <div className="select">
            <span aria-hidden="true">{ex?.name ?? 'Tutti gli esercizi'}</span>
            <ChevronDown size={20} aria-hidden="true" />
            <select
              aria-label="Esercizio"
              id="ex-select"
              value={ex?.id ?? ''}
              onChange={(e) => openExercise(e.target.value || undefined)}
            >
              <option value="">Tutti gli esercizi</option>
              {day.exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>

          {ex ? (
            <ExerciseProgress
              ex={ex}
              sessions={sessions}
              view={view}
              range={range}
              part={ex.parts ? part : 0}
            >
              {rangeSeg}
              <Seg label="Metrica" value={view} onChange={setView} options={VIEWS} />
              {ex.parts && view !== 'progresso' && (
                <Seg
                  quiet
                  label="Parte del superset"
                  value={String(part)}
                  onChange={(v) => setPart(Number(v))}
                  options={ex.parts.map((name, i) => ({ value: String(i), label: name }))}
                />
              )}
            </ExerciseProgress>
          ) : (
            <DayProgress day={day} sessions={sessions} range={range} onOpen={openExercise}>
              {rangeSeg}
            </DayProgress>
          )}
        </>
      )}
    </main>
  )
}

// Niente da mostrare: mai registrato, fuori dal periodo, oppure una volta sola
function NoProgress({ view, lastDate, once }: { view: View; lastDate?: string; once: boolean }) {
  const [title, text] = !lastDate
    ? ['Ancora nessun dato', NO_DATA[view]]
    : once
      ? ['Serve un altro allenamento', 'Dal secondo vedi qui quanto sei migliorato.']
      : ['Nessun allenamento nel periodo', `L’ultimo è di ${relDay(lastDate)}.`]
  return (
    <section className="empty">
      <TrendingUp size={32} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  )
}

// Un esercizio. children = i controlli sotto il grafico
function ExerciseProgress({
  ex,
  sessions,
  view,
  range,
  part,
  children,
}: {
  ex: Exercise
  sessions: Session[]
  view: View
  range: Range
  part: number
  children: ReactNode
}) {
  const from = rangeStart(range)
  const strength = useMemo(() => strengthSeries(ex, sessions), [ex, sessions])
  const all = useMemo<Point[]>(
    () => (view === 'progresso' ? strengthPoints(strength) : progressSeries(sessions, ex.id, view, part)),
    [strength, sessions, ex, view, part],
  )
  const points = useMemo(
    () => (view === 'progresso' ? strengthPoints(inRange(strength, from)) : inRange(all, from)),
    [strength, all, view, from],
  )

  const pct = view === 'progresso'
  const unit = pct ? '' : UNIT[view]
  const fmt = pct ? fmtPct : (v: number) => `${fmtNum(v)} ${unit}`
  const current = points[points.length - 1]
  const delta = current ? current.value - points[0].value : 0
  const best = all.reduce((m, p) => Math.max(m, p.value), 0)
  const setsOf = new Map(strength.map((p) => [p.sessionId, p.sets]))
  // Il progresso e' un confronto: con un allenamento solo non c'e' ancora
  const once = pct && points.length === 1

  return (
    <>
      <div className="progress-summary">
        {current && !once ? (
          <>
            <div className="stat-line num">
              <strong className="stat-now">
                {pct ? fmtPct(current.value) : <>{fmtNum(current.value)}<small>{unit}</small></>}
              </strong>
              {points.length > 1 && (
                <span className="stat-delta">
                  {pct
                    ? cap(SPAN[range])
                    : delta === 0
                      ? `Stabile ${SPAN[range]}`
                      : `${delta > 0 ? '+' : '−'}${fmtNum(Math.abs(delta))} ${unit} ${SPAN[range]}`}
                </span>
              )}
            </div>
            <p className="stat-sub num">
              {pct
                ? `Ultima volta ${fmtSet(topSet(ex, strength[strength.length - 1].sets))}`
                : `Record ${fmt(best)}`}
            </p>
            <Chart points={points} fmt={fmt} name={VIEWS.find((v) => v.value === view)!.label} signed={pct} />
          </>
        ) : (
          <NoProgress view={view} lastDate={all[all.length - 1]?.date} once={once} />
        )}
      </div>

      <div className="controls">{children}</div>

      {current && (
        <>
          <h2 className="section-title">Allenamenti <small>{points.length}</small></h2>
          <div className="group">
            {[...points].reverse().map((p) => (
              <div key={p.sessionId} className="row table-row">
                <span>
                  {fmtDate(p.date)}
                  {p.note && <span className="muted"> · dalle note</span>}
                  {pct && <span className="row-sub num">{fmtSets(setsOf.get(p.sessionId)!)}</span>}
                </span>
                {!once && <span className="num">{fmt(p.value)}</span>}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// Tutto il giorno: la media degli esercizi, poi ognuno con il suo andamento
function DayProgress({
  day,
  sessions,
  range,
  onOpen,
  children,
}: {
  day: Day
  sessions: Session[]
  range: Range
  onOpen: (exId: string) => void
  children: ReactNode
}) {
  const from = rangeStart(range)
  const { points, exercises, lastDate } = useMemo(
    () => dayProgress(day, sessions, from),
    [day, sessions, from],
  )
  const current = points[points.length - 1]
  const compared = exercises.filter((t) => t.change != null)
  const up = compared.filter((t) => t.change! > 0).length

  return (
    <>
      <div className="progress-summary">
        {current ? (
          <>
            <div className="stat-line num">
              <strong className="stat-now">{fmtPct(current.value)}</strong>
              <span className="stat-delta">Media {SPAN[range]}</span>
            </div>
            <p className="stat-sub num">
              {up === 0
                ? 'Nessun esercizio in crescita'
                : `${up} ${up === 1 ? 'esercizio' : 'esercizi'} su ${compared.length} in crescita`}
            </p>
            <Chart points={points} fmt={fmtPct} name={`Progresso ${day.name}`} signed />
          </>
        ) : (
          <NoProgress
            view="progresso"
            lastDate={lastDate}
            once={exercises.some((t) => t.points.length > 0)}
          />
        )}
      </div>

      <div className="controls">{children}</div>

      <h2 className="section-title">Esercizi <small>{exercises.length}</small></h2>
      <div className="group">
        {exercises.map((t) => (
          <button key={t.ex.id} type="button" className="row" onClick={() => onOpen(t.ex.id)}>
            <span className="row-main">
              <span className="row-title">{t.ex.name}</span>
              <span className="row-sub num">{t.top ? fmtSet(t.top) : 'Nessun dato'}</span>
            </span>
            {t.change != null && (
              <>
                <Spark line={t.points.map((p) => p.value)} />
                <span className={`trend num${t.change === 0 ? ' is-flat' : ''}`}>{fmtPct(t.change)}</span>
              </>
            )}
            <ChevronRight className="row-end" size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  )
}

// La linea in miniatura accanto all'esercizio: solo la forma, i valori sono scritti a fianco
function Spark({ line }: { line: number[] }) {
  const W = 52
  const H = 24
  const lo = Math.min(...line)
  const span = Math.max(...line) - lo
  const x = (i: number) => 4 + ((W - 8) * i) / (line.length - 1)
  const y = (v: number) => (span ? H - 4 - ((v - lo) / span) * (H - 8) : H / 2)
  const last = line.length - 1
  return (
    <svg className="spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polyline points={line.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
      <circle cx={x(last)} cy={y(line[last])} r={3} />
    </svg>
  )
}

// Tacche dell'asse Y su numeri tondi. I pesi non scendono sotto zero, le variazioni si'
function niceScale(min: number, max: number, signed: boolean, count = 4) {
  if (min === max) {
    min -= Math.max(1, Math.abs(min) * 0.1)
    max += Math.max(1, Math.abs(max) * 0.1)
  }
  const pad = (max - min) * 0.15
  const lo0 = signed ? min - pad : Math.max(0, min - pad)
  const hi0 = max + pad
  // Il passo tondo piu' piccolo che sta in "count" intervalli
  const mag = 10 ** Math.floor(Math.log10((hi0 - lo0) / count))
  const step =
    [1, 2, 2.5, 5, 10, 20]
      .map((m) => m * mag)
      .find((s) => Math.ceil(hi0 / s) - Math.floor(lo0 / s) <= count) ?? 20 * mag
  const lo = Math.floor(lo0 / step) * step
  const hi = Math.ceil(hi0 / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return { lo, hi, ticks }
}

function Chart({
  points,
  fmt,
  name,
  signed = false,
}: {
  points: Point[]
  fmt: (v: number) => string
  name: string
  // Variazioni in %, anche negative
  signed?: boolean
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(340)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    setActive(null)
  }, [points])

  const H = 210
  const pad = { l: 44, r: 16, t: 12, b: 28 }
  const iw = Math.max(10, width - pad.l - pad.r)
  const ih = H - pad.t - pad.b

  const times = points.map((p) => new Date(p.date).getTime())
  const t0 = times[0]
  const t1 = times[times.length - 1]
  // Se le date coincidono (es. note e primo allenamento lo stesso giorno) si usa l'ordine
  const byIndex = t1 - t0 < 36e5
  const xAt = (i: number) =>
    points.length === 1
      ? pad.l + iw / 2
      : pad.l + (byIndex ? (iw * i) / (points.length - 1) : (iw * (times[i] - t0)) / (t1 - t0))

  const values = points.map((p) => p.value)
  const { lo, hi, ticks } = niceScale(Math.min(...values), Math.max(...values), signed)
  const yAt = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(p.value).toFixed(1)}`).join('')

  const nearest = (clientX: number) => {
    const rect = boxRef.current!.getBoundingClientRect()
    const x = clientX - rect.left
    let best = 0
    for (let i = 1; i < points.length; i++)
      if (Math.abs(xAt(i) - x) < Math.abs(xAt(best) - x)) best = i
    return best
  }

  const onPointer = (e: PointerEvent<HTMLDivElement>) => setActive(nearest(e.clientX))

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const cur = active ?? points.length - 1
    setActive(Math.min(points.length - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1))))
  }

  const last = points.length - 1
  const a = active != null ? points[active] : null
  const first = points[0]
  const lastP = points[last]
  const label = points.length === 1
    ? `${name}, ${fmt(first.value)}, 1 allenamento`
    : `${name}, da ${fmt(first.value)} a ${fmt(lastP.value)}, ${points.length} allenamenti. Usa le frecce per leggere i valori.`

  return (
    <div
      ref={boxRef}
      className="chart"
      role="group"
      aria-label={label}
      tabIndex={0}
      onPointerDown={onPointer}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? onPointer(e) : undefined)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
      onKeyDown={onKey}
      onBlur={() => setActive(null)}
    >
      <svg viewBox={`0 0 ${width} ${H}`} height={H} aria-hidden="true">
        <g className="grid">
          {ticks.map((t) => (
            <line key={t} x1={pad.l} x2={width - pad.r} y1={yAt(t)} y2={yAt(t)} />
          ))}
        </g>
        <g className="axis">
          {ticks.map((t) => (
            <text key={t} x={pad.l - 8} y={yAt(t) + 4} textAnchor="end">
              {signed ? fmt(t) : fmtNum(t)}
            </text>
          ))}
          <text x={xAt(0)} y={H - 6} textAnchor={last === 0 ? 'middle' : 'start'}>
            {fmtShortDate(first.date)}
          </text>
          {fmtShortDate(lastP.date) !== fmtShortDate(first.date) && (
            <text x={xAt(last)} y={H - 6} textAnchor="end">
              {fmtShortDate(lastP.date)}
            </text>
          )}
        </g>
        <path className="line" d={line} />
        {a && active != null && (
          <line className="cross" x1={xAt(active)} x2={xAt(active)} y1={pad.t} y2={pad.t + ih} />
        )}
        {points.map((p, i) => (
          <circle
            key={p.sessionId}
            className={`pt${p.note ? ' is-note' : ''}`}
            cx={xAt(i)}
            cy={yAt(p.value)}
            r={i === active ? 6 : 4.5}
          />
        ))}
      </svg>
      <span className="sr-only" role="status">
        {a && `${fmtDate(a.date)}, ${fmt(a.value)}${a.note ? ', dalle note' : ''}`}
      </span>
      {a && active != null && (
        <div
          className="tip"
          aria-hidden="true"
          style={{ left: Math.min(Math.max(xAt(active), 70), width - 70) }}
        >
          <strong>{fmt(a.value)}</strong>
          <span>
            {fmtDate(a.date)}
            {a.note ? ' · dalle note' : ''}
          </span>
        </div>
      )}
    </div>
  )
}
