import { useEffect, useRef } from 'react'
import { ClipboardList, Dumbbell, FileDown, History as HistoryIcon, TrendingUp } from 'lucide-react'
import {
  closeStaleDraft,
  didSaveFail,
  getState,
  reopenDraft,
  replacePlan,
  restorePlan,
  useAppState,
} from './store'
import { go, parseHash, replaceRoute, useRoute, type Route } from './device'
import { getResult, showImport, showResult, toast, useImportNotice, useResult } from './flash'
import { sessionSetCount, sessionVolume, staleSessions } from './logic'
import { fmtKg, fmtNum, nDays, nEx, relDay } from './format'
import { realCount } from './backup'
import { decodePlan, extractShareToken, linkImportedPlan, plansEqual } from './share'
import { exportSessionPdf } from './pdf'
import { Sheet, Toaster } from './ui'
import { Home } from './screens/Home'
import { Workout } from './screens/Workout'
import { History } from './screens/History'
import { Progress } from './screens/Progress'
import { Plan, PlanDay } from './screens/Plan'
import { Welcome } from './screens/Welcome'
import { Builder } from './screens/Builder'
import { AddExercises } from './screens/AddExercises'

const TABS = [
  { href: '#/', name: 'home', label: 'Allenamento', Icon: Dumbbell },
  { href: '#/progressi', name: 'progress', label: 'Progressi', Icon: TrendingUp },
  { href: '#/storico', name: 'history', label: 'Storico', Icon: HistoryIcon },
  { href: '#/scheda', name: 'plan', label: 'Scheda', Icon: ClipboardList },
] as const

export default function App() {
  const state = useAppState()
  const route = useRoute()
  const importingRef = useRef<string | null>(null)
  const shareToken = route.name === 'import' ? route.token : extractShareToken(location)

  useAutoClose(shareToken !== null, route.name)

  useEffect(() => {
    if (shareToken === null) {
      importingRef.current = null
      return
    }
    if (importingRef.current === shareToken) return
    importingRef.current = shareToken

    void (async () => {
      const imported = shareToken ? await decodePlan(shareToken) : null
      if (!imported) {
        replaceRoute('/')
        toast('Questo link non contiene una scheda valida')
        return
      }
      const prev = getState()
      const hadPlan = prev.onboarded && prev.days.length > 0
      const prevPlan = hadPlan
        ? { days: structuredClone(prev.days), drafts: structuredClone(prev.drafts) }
        : null
      const linked = linkImportedPlan(imported, prev)
      const changed = !prevPlan || !plansEqual(prevPlan.days, linked)

      replacePlan(linked)
      replaceRoute('/')
      showImport({
        days: linked,
        previous: prevPlan && changed ? prevPlan : null,
        hadSessions: realCount(prev) > 0,
      })
    })()
  }, [shareToken])

  // Al primo avvio si sceglie da dove partire (costruttore e import da link restano raggiungibili)
  const showWelcome = !state.onboarded && route.name !== 'builder' && shareToken === null
  const fullScreen =
    showWelcome ||
    route.name === 'workout' ||
    route.name === 'builder' ||
    route.name === 'add' ||
    shareToken !== null

  return (
    <>
      {didSaveFail() && (
        <p className="save-warning" role="alert">
          Non riesco a salvare i dati su questo telefono. Libera un po' di spazio o esporta un backup.
        </p>
      )}
      {shareToken !== null ? (
        <main className="screen" aria-busy="true" />
      ) : showWelcome ? (
        <Welcome />
      ) : (
        screen(route)
      )}
      {!fullScreen && (
        <nav className="tabbar" aria-label="Sezioni">
          {TABS.map(({ href, name, label, Icon }) => {
            const current = route.name === name || (name === 'plan' && route.name === 'planDay')
            return (
              <a key={name} className="tab" href={href} aria-current={current ? 'page' : undefined}>
                <Icon size={24} strokeWidth={current ? 2.4 : 1.8} aria-hidden="true" />
                {label}
              </a>
            )
          })}
        </nav>
      )}
      <ResultSheet days={state.days} />
      <ImportSheet />
      <Toaster />
    </>
  )

  // Funzione e non componente: cosi' i campi non perdono il fuoco a ogni modifica
  function screen(route: Route) {
    switch (route.name) {
      case 'workout':
        return <Workout key={route.dayId} state={state} dayId={route.dayId} />
      case 'progress':
        return <Progress state={state} />
      case 'history':
        return <History state={state} />
      case 'plan':
        return <Plan state={state} />
      case 'planDay':
        return <PlanDay key={route.dayId} state={state} dayId={route.dayId} />
      case 'builder':
        return <Builder state={state} />
      case 'add':
        return <AddExercises key={route.dayId} state={state} dayId={route.dayId} />
      default:
        return <Home state={state} />
    }
  }
}

// Un allenamento dimenticato aperto si salva da solo. Da chiusa l'app non puo' fare niente: si
// controlla all'apertura, quando torna in primo piano e ogni minuto mentre resta aperta
function useAutoClose(importing: boolean, screenName: Route['name']) {
  const result = useResult()

  useEffect(() => {
    // Una scheda importata sostituisce le bozze: prima si mettono in salvo, senza riepilogo
    if (importing) {
      while (closeStaleDraft());
      return
    }
    const check = () => {
      if (document.visibilityState !== 'visible' || getResult()) return
      const route = parseHash(location.hash)
      // Mai due fogli aperti. Quelli dell'allenamento spariscono con la sua schermata
      if (route.name !== 'workout' && document.querySelector('dialog[open]')) return
      // Se ti stai allenando, un altro giorno rimasto aperto aspetta che tu esca
      if (route.name === 'workout' && !staleSessions(getState()).some((s) => s.dayId === route.dayId)) return
      const closed = closeStaleDraft()
      if (!closed) return
      if (route.name === 'workout') replaceRoute('/')
      showResult(closed)
    }
    check()
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
    // anche quando chiudi il riepilogo o cambi schermata: potrebbe essercene un altro
  }, [importing, result, screenName])
}

// Conferma mostrata dopo l'importazione automatica di una scheda da link
function ImportSheet() {
  const imp = useImportNotice()
  const close = () => showImport(null)
  const totalEx = imp ? imp.days.reduce((n, d) => n + d.exercises.length, 0) : 0

  return (
    <Sheet open={!!imp} onClose={close} labelledBy="import-title">
      {imp && (
        <>
          <h2 id="import-title">Scheda importata</h2>
          <p>
            {nDays(imp.days.length)} e {nEx(totalEx)} pronti per l'allenamento.
            {imp.hadSessions ? ' Lo storico dei tuoi allenamenti è rimasto intatto.' : ''}
          </p>
          <ul className="share-days" aria-label="Giorni importati">
            {imp.days.map((d) => (
              <li key={d.id} data-color={d.color}>
                <span className="share-day-name">
                  <span className="dot" aria-hidden="true" />
                  {d.name}
                </span>
                <span>{nEx(d.exercises.length)}</span>
              </li>
            ))}
          </ul>
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary" onClick={close}>
              {imp.previous ? 'Usa questa scheda' : 'Inizia'}
            </button>
            {imp.previous && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  restorePlan(imp.previous!.days, imp.previous!.drafts)
                  close()
                  toast('Scheda precedente ripristinata')
                }}
              >
                Ripristina la tua scheda
              </button>
            )}
          </div>
        </>
      )}
    </Sheet>
  )
}

// Riepilogo mostrato appena salvi un allenamento
function ResultSheet({ days }: { days: ReturnType<typeof useAppState>['days'] }) {
  const result = useResult()
  const close = () => showResult(null)
  const s = result?.session
  const volume = s ? sessionVolume(s) : 0

  return (
    <div data-color={s?.color}>
      <Sheet open={!!result} onClose={close} labelledBy="result-title">
        {s && result && (
          <>
            <h2 id="result-title">{s.dayName} salvato</h2>
            {result.draft && <p>Era rimasto aperto. Ultima serie: {relDay(s.date)}.</p>}
            <dl className="sheet-stats">
              <div>
                <dt>serie</dt>
                <dd>{sessionSetCount(s)}</dd>
              </div>
              {s.durationMin != null && (
                <div>
                  <dt>minuti</dt>
                  <dd>{s.durationMin}</dd>
                </div>
              )}
              {volume > 0 && (
                <div>
                  <dt>kg sollevati</dt>
                  <dd>{fmtNum(Math.round(volume))}</dd>
                </div>
              )}
            </dl>
            {result.records.length > 0 && (
              <>
                <h3 className="records-title">Nuovi record</h3>
                <ul className="records">
                  {result.records.map((r) => (
                    <li key={`${r.name}-${r.part ?? ''}`}>
                      <span>{r.part ?? r.name}</span>
                      <span>
                        {fmtKg(r.w)} <span className="muted">(era {fmtNum(r.prev)})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="sheet-actions">
              <button type="button" className="btn btn-primary" onClick={close}>
                Chiudi
              </button>
              {result.draft && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    reopenDraft(s, result.draft!)
                    close()
                    go(`/allenamento/${encodeURIComponent(s.dayId)}`)
                  }}
                >
                  Riapri allenamento
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportSessionPdf(s, { days, records: result.records })}
              >
                <FileDown size={18} aria-hidden="true" />
                Esporta PDF
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  )
}
