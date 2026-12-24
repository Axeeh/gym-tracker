import { useMemo, useRef, useState } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { CATALOG, GROUPS, suggestedGroups, type CatalogItem, type Group } from '../catalog'
import { guessIcon } from '../icons'
import { Pictogram } from '../ui'

export type Custom = { id: string; name: string }

type Filter = 'consigliati' | 'tutti' | Group

const groupLabel = (g: Group) => GROUPS.find((x) => x.key === g)!.label

// Elenco degli esercizi del catalogo da spuntare, con ricerca e filtro per muscolo
export function ExercisePicker({
  dayName,
  picked,
  onToggle,
  present,
  customs,
  onAddCustom,
  onRemoveCustom,
}: {
  dayName: string
  picked: string[]
  onToggle: (id: string) => void
  // Esercizi del catalogo gia' presenti nel giorno
  present?: Set<string>
  customs: Custom[]
  onAddCustom: (name: string) => void
  onRemoveCustom: (id: string) => void
}) {
  const suggested = useMemo(() => suggestedGroups(dayName), [dayName])
  const [filter, setFilter] = useState<Filter>(suggested.length ? 'consigliati' : 'tutti')
  const [query, setQuery] = useState('')
  const [customName, setCustomName] = useState<string | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const searching = !!query.trim()

  const showResults = () => {
    const list = picker.current
    const tools = list?.querySelector('.picker-tools')
    if (!list || !tools) return
    const offset = list.getBoundingClientRect().top - tools.getBoundingClientRect().top
    if (offset < 0) window.scrollBy(0, offset)
  }

  const chooseFilter = (value: Filter) => {
    setQuery('')
    setFilter(value)
    setCustomName(null)
    showResults()
  }

  const startCustom = () => {
    showResults()
    setCustomName(query.trim())
  }

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) {
      const hits = CATALOG.filter((c) => c.name.toLowerCase().includes(q))
      return [{ title: hits.length ? 'Risultati' : '', items: hits }]
    }
    const groups: Group[] =
      filter === 'consigliati'
        ? suggested
        : filter === 'tutti'
          ? GROUPS.map((g) => g.key)
          : [filter]
    return groups.map((g) => ({ title: groupLabel(g), items: CATALOG.filter((c) => c.group === g) }))
  }, [query, filter, suggested])

  const addCustom = () => {
    const name = customName?.trim()
    if (!name) return
    onAddCustom(name)
    setCustomName(null)
    setQuery('')
    showResults()
  }

  const row = (item: CatalogItem) => {
    const order = picked.indexOf(item.id)
    const isPresent = present?.has(item.id) ?? false
    return (
      <button
        key={item.id}
        type="button"
        className="row pick-row"
        aria-pressed={order >= 0}
        disabled={isPresent}
        onClick={() => onToggle(item.id)}
      >
        <span className="ex-icon">
          <Pictogram icon={item.icon} size={30} />
        </span>
        <span className="row-main">
          <span className="row-title">{item.name}</span>
          <span className="row-sub">
            {searching && `${groupLabel(item.group)} · `}
            {isPresent ? 'Già nella scheda' : `${item.sets} serie`}
          </span>
        </span>
        <span className="pick-mark" aria-hidden="true">
          {order >= 0 ? <span className="num">{order + 1}</span> : isPresent ? <Check size={18} /> : <Plus size={18} />}
        </span>
      </button>
    )
  }

  return (
    <div className="picker" ref={picker}>
      <div className="picker-tools">
        <div className="search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            className="text-input"
            placeholder="Cerca esercizio"
            aria-label="Cerca un esercizio"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCustomName(null)
              showResults()
            }}
          />
          <button
            type="button"
            className="btn btn-text"
            aria-label="Crea esercizio"
            aria-expanded={customName !== null}
            onClick={() => customName === null ? startCustom() : setCustomName(null)}
          >
            <Plus size={18} aria-hidden="true" />
            Crea
          </button>
        </div>
        <div className="chips" role="group" aria-label="Muscoli">
          {suggested.length > 0 && (
            <button type="button" aria-pressed={!searching && filter === 'consigliati'} onClick={() => chooseFilter('consigliati')}>
              Consigliati
            </button>
          )}
          <button type="button" aria-pressed={!searching && filter === 'tutti'} onClick={() => chooseFilter('tutti')}>
            Tutti
          </button>
          {GROUPS.map((g) => (
            <button key={g.key} type="button" aria-pressed={!searching && filter === g.key} onClick={() => chooseFilter(g.key)}>
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {customName !== null && (
        <form
          className="custom-row"
          onSubmit={(e) => {
            e.preventDefault()
            addCustom()
          }}
        >
          <input
            autoFocus
            className="text-input"
            placeholder="Nome esercizio"
            aria-label="Nome del nuovo esercizio"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!customName.trim()}>
            Aggiungi
          </button>
          <button
            type="button"
            className="icon-btn plain"
            aria-label="Annulla creazione"
            onClick={() => {
              setCustomName(null)
              requestAnimationFrame(() => search.current?.focus())
            }}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </form>
      )}

      {customs.length > 0 && !searching && (
        <section>
          <h2 className="month">I tuoi esercizi</h2>
          <div className="group">
            {customs.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="row pick-row"
                aria-label={`Togli ${c.name}`}
                onClick={() => onRemoveCustom(c.id)}
              >
                <span className="ex-icon">
                  <Pictogram icon={guessIcon(c.name)} />
                </span>
                <span className="row-main row-title">{c.name}</span>
                <span className="num">{picked.length + i + 1}</span>
                <X size={20} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}

      {sections.map((sec) =>
        sec.items.length ? (
          <section key={sec.title} aria-label={sec.title}>
            <h2 className="month">{sec.title}</h2>
            <div className="group">{sec.items.map(row)}</div>
          </section>
        ) : (
          customName === null && (
            <div key="none" className="empty">
              <h2>Nessun risultato</h2>
              <button type="button" className="btn btn-secondary" onClick={startCustom}>
                Crea “{query.trim()}”
              </button>
            </div>
          )
        ),
      )}
    </div>
  )
}
