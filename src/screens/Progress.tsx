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
import { fmtDate, fmtNum, fmtPart, fmtPct, fmtSet, fmtSets, fmtShortDate, relDay } from '../format'
import { exportDayProgressPdf } from '../pdf'
import { useI18n } from '../i18n'
import { Seg } from '../ui'

// "progress" combines weight and reps; the other views inspect one metric at a time
type View = 'progress' | Metric

// Remember selections across tab switches. When exId is unset, show the whole day
const memory: { dayId?: string; exId?: string; view: View; range: Range; part: number } = {
  view: 'progress',
  range: 'max',
  part: 0,
}

export function Progress({ state }: { state: AppState }) {
  const { lang, t } = useI18n()
  const { days, sessions } = state
  const [dayId, setDayId] = useState<string | undefined>(memory.dayId ?? days[0]?.id)
  const day = days.find((d) => d.id === dayId) ?? days[0]
  const [exId, setExId] = useState(memory.exId)
  const ex = day?.exercises.find((e) => e.id === exId)
  const [view, setView] = useState(memory.view)
  const [range, setRange] = useState(memory.range)
  const [part, setPart] = useState(memory.part)

  Object.assign(memory, { dayId: day?.id, exId: ex?.id, view, range, part })

  const views: { value: View; label: string }[] = [
    { value: 'progress', label: t.progress.views.progress },
    { value: 'weight', label: t.progress.views.weight },
    { value: 'reps', label: t.progress.views.reps },
  ]

  const ranges: { value: Range; label: string }[] = [
    { value: 'week', label: t.progress.ranges.week },
    { value: 'month', label: t.progress.ranges.month },
    { value: 'quarter', label: t.progress.ranges.quarter },
    { value: 'max', label: t.progress.ranges.max },
  ]

  const openExercise = (id: string | undefined) => {
    setExId(id)
    // Bodyweight exercises usually have no added weight logged
    if (view === 'weight' && day?.exercises.find((e) => e.id === id)?.bodyweight)
      setView('progress')
    window.scrollTo(0, 0)
  }

  const rangeSeg = (
    <Seg quiet label={t.progress.periodLabel} value={range} onChange={setRange} options={ranges} />
  )

  return (
    <main className="screen" data-color={day?.color}>
      <header className="head">
        <div className="head-row">
          <h1>{t.progress.title}</h1>
          {day && day.exercises.length > 0 && (
            <button
              type="button"
              className="btn btn-text"
              onClick={() =>
                exportDayProgressPdf(day, sessions, {
                  metric: view === 'progress' ? undefined : view,
                  lang,
                })
              }
              aria-label={t.progress.exportPdfLabel(day.name)}
            >
              <FileDown size={18} aria-hidden="true" />
              {t.common.exportPdf}
            </button>
          )}
        </div>
      </header>

      {day && (
        <Seg
          label={t.progress.dayLabel}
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
          <h2>{t.common.noExercises}</h2>
          <p>{t.progress.emptyBody}</p>
        </div>
      ) : (
        <>
          <div className="select">
            <span aria-hidden="true">{ex?.name ?? t.progress.allExercises}</span>
            <ChevronDown size={20} aria-hidden="true" />
            <select
              aria-label={t.progress.exerciseLabel}
              id="ex-select"
              value={ex?.id ?? ''}
              onChange={(e) => openExercise(e.target.value || undefined)}
            >
              <option value="">{t.progress.allExercises}</option>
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
              <Seg label={t.progress.metricLabel} value={view} onChange={setView} options={views} />
              {ex.parts && view !== 'progress' && (
                <Seg
                  quiet
                  label={t.progress.supersetPartLabel}
                  value={String(part)}
                  onChange={(v) => setPart(Number(v))}
                  options={ex.parts.map((name, i) => ({ value: String(i), label: fmtPart(name, i, lang) }))}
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

// Empty state: never logged, outside the selected period, or logged only once
function NoProgress({ view, lastDate, once }: { view: View; lastDate?: string; once: boolean }) {
  const { lang, t } = useI18n()
  const [title, text] = !lastDate
    ? [t.progress.noDataTitle, t.progress.noData[view]]
    : once
      ? [t.progress.needAnotherTitle, t.progress.needAnotherBody]
      : [t.progress.noneInPeriodTitle, t.progress.lastWas(relDay(lastDate, undefined, lang))]
  return (
    <section className="empty">
      <TrendingUp size={32} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  )
}

// Single-exercise progress view. children = controls placed beneath the chart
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
  const { lang, t } = useI18n()
  const from = rangeStart(range)
  const strength = useMemo(() => strengthSeries(ex, sessions), [ex, sessions])
  const all = useMemo<Point[]>(
    () => (view === 'progress' ? strengthPoints(strength) : progressSeries(sessions, ex.id, view, part)),
    [strength, sessions, ex, view, part],
  )
  const points = useMemo(
    () => (view === 'progress' ? strengthPoints(inRange(strength, from)) : inRange(all, from)),
    [strength, all, view, from],
  )

  const pct = view === 'progress'
  const unit = pct ? '' : view === 'weight' ? 'kg' : t.format.repsShort
  const fmt = pct ? (v: number) => fmtPct(v, lang) : (v: number) => `${fmtNum(v, lang)} ${unit}`
  const current = points[points.length - 1]
  const delta = current ? current.value - points[0].value : 0
  const best = all.reduce((m, p) => Math.max(m, p.value), 0)
  const setsOf = new Map(strength.map((p) => [p.sessionId, p.sets]))
  // Progress requires a comparison: a single workout cannot show a delta yet
  const once = pct && points.length === 1
  const span = t.progress.spans[range]

  return (
    <>
      <div className="progress-summary">
        {current && !once ? (
          <>
            <div className="stat-line num">
              <strong className="stat-now">
                {pct ? (
                  fmtPct(current.value, lang)
                ) : (
                  <>
                    {fmtNum(current.value, lang)}
                    <small>{unit}</small>
                  </>
                )}
              </strong>
              {points.length > 1 && (
                <span className="stat-delta">
                  {pct
                    ? cap(span)
                    : delta === 0
                      ? t.progress.steady(span)
                      : `${delta > 0 ? '+' : '−'}${fmtNum(Math.abs(delta), lang)} ${unit} ${span}`}
                </span>
              )}
            </div>
            <p className="stat-sub num">
              {pct
                ? t.progress.lastTime(fmtSet(topSet(ex, strength[strength.length - 1].sets), lang))
                : t.progress.best(fmt(best))}
            </p>
            <Chart points={points} fmt={fmt} name={t.progress.views[view]} signed={pct} />
          </>
        ) : (
          <NoProgress view={view} lastDate={all[all.length - 1]?.date} once={once} />
        )}
      </div>

      <div className="controls">{children}</div>

      {current && (
        <>
          <h2 className="section-title">
            {t.progress.workoutsTitle} <small>{points.length}</small>
          </h2>
          <div className="group">
            {[...points].reverse().map((p) => (
              <div key={p.sessionId} className="row table-row">
                <span>
                  {fmtDate(p.date, lang)}
                  {p.note && <span className="muted">{t.progress.fromNotesSuffix}</span>}
                  {pct && <span className="row-sub num">{fmtSets(setsOf.get(p.sessionId)!, lang)}</span>}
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

// Whole-day overview: equal-weighted average across exercises, followed by per-exercise trends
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
  const { lang, t } = useI18n()
  const from = rangeStart(range)
  const { points, exercises, lastDate } = useMemo(
    () => dayProgress(day, sessions, from),
    [day, sessions, from],
  )
  const current = points[points.length - 1]
  const compared = exercises.filter((tr) => tr.change != null)
  const up = compared.filter((tr) => tr.change! > 0).length
  const fmt = (v: number) => fmtPct(v, lang)

  return (
    <>
      <div className="progress-summary">
        {current ? (
          <>
            <div className="stat-line num">
              <strong className="stat-now">{fmtPct(current.value, lang)}</strong>
              <span className="stat-delta">{t.progress.average(t.progress.spans[range])}</span>
            </div>
            <p className="stat-sub num">
              {up === 0 ? t.progress.noneTrendingUp : t.progress.trendingUp(up, compared.length)}
            </p>
            <Chart points={points} fmt={fmt} name={t.progress.dayChartName(day.name)} signed />
          </>
        ) : (
          <NoProgress
            view="progress"
            lastDate={lastDate}
            once={exercises.some((tr) => tr.points.length > 0)}
          />
        )}
      </div>

      <div className="controls">{children}</div>

      <h2 className="section-title">
        {t.progress.exercisesTitle} <small>{exercises.length}</small>
      </h2>
      <div className="group">
        {exercises.map((tr) => (
          <button key={tr.ex.id} type="button" className="row" onClick={() => onOpen(tr.ex.id)}>
            <span className="row-main">
              <span className="row-title">{tr.ex.name}</span>
              <span className="row-sub num">
                {tr.top ? fmtSet(tr.top, lang) : t.progress.noExerciseData}
              </span>
            </span>
            {tr.change != null && (
              <>
                <Spark line={tr.points.map((p) => p.value)} />
                <span className={`trend num${tr.change === 0 ? ' is-flat' : ''}`}>
                  {fmtPct(tr.change, lang)}
                </span>
              </>
            )}
            <ChevronRight className="row-end" size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  )
}

// Inline sparkline beside each exercise row: shows trend shape, numeric delta sits next to it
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

// Nice rounded Y-axis ticks. Absolute weights clamp at 0; signed percentage deltas can go negative
function niceScale(min: number, max: number, signed: boolean, count = 4) {
  if (min === max) {
    min -= Math.max(1, Math.abs(min) * 0.1)
    max += Math.max(1, Math.abs(max) * 0.1)
  }
  const pad = (max - min) * 0.15
  const lo0 = signed ? min - pad : Math.max(0, min - pad)
  const hi0 = max + pad
  // Smallest clean step that fits within `count` intervals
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
  // Percentage changes can be negative
  signed?: boolean
}) {
  const { lang, t } = useI18n()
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
  // When timestamps coincide (e.g. imported notes and first workout on the same day), space evenly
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
  const label =
    points.length === 1
      ? t.progress.chartSingle(name, fmt(first.value))
      : t.progress.chartMulti(name, fmt(first.value), fmt(lastP.value), points.length)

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
          {ticks.map((tk) => (
            <line key={tk} x1={pad.l} x2={width - pad.r} y1={yAt(tk)} y2={yAt(tk)} />
          ))}
        </g>
        <g className="axis">
          {ticks.map((tk) => (
            <text key={tk} x={pad.l - 8} y={yAt(tk) + 4} textAnchor="end">
              {signed ? fmt(tk) : fmtNum(tk, lang)}
            </text>
          ))}
          <text x={xAt(0)} y={H - 6} textAnchor={last === 0 ? 'middle' : 'start'}>
            {fmtShortDate(first.date, lang)}
          </text>
          {fmtShortDate(lastP.date, lang) !== fmtShortDate(first.date, lang) && (
            <text x={xAt(last)} y={H - 6} textAnchor="end">
              {fmtShortDate(lastP.date, lang)}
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
        {a && `${fmtDate(a.date, lang)}, ${fmt(a.value)}${a.note ? t.progress.fromNotesComma : ''}`}
      </span>
      {a && active != null && (
        <div
          className="tip"
          aria-hidden="true"
          style={{ left: Math.min(Math.max(xAt(active), 70), width - 70) }}
        >
          <strong>{fmt(a.value)}</strong>
          <span>
            {fmtDate(a.date, lang)}
            {a.note ? t.progress.fromNotesSuffix : ''}
          </span>
        </div>
      )}
    </div>
  )
}
