import { useMemo, useRef, useState } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import {
  CATALOG,
  GROUPS,
  catalogName,
  groupLabel,
  searchCatalog,
  suggestedGroups,
  type CatalogItem,
  type Group,
} from '../catalog'
import { nSets } from '../format'
import { guessIcon } from '../icons'
import { useI18n } from '../i18n'
import { Pictogram } from '../ui'

export type Custom = { id: string; name: string }

type Filter = 'suggested' | 'all' | Group

// Selectable list of catalog exercises with live search and muscle-group filter chips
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
  // Catalog exercise IDs already present in this day
  present?: Set<string>
  customs: Custom[]
  onAddCustom: (name: string) => void
  onRemoveCustom: (id: string) => void
}) {
  const { lang, t } = useI18n()
  const suggested = useMemo(() => suggestedGroups(dayName), [dayName])
  const [filter, setFilter] = useState<Filter>(suggested.length ? 'suggested' : 'all')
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
    const q = query.trim()
    if (q) {
      const hits = searchCatalog(q, lang)
      return [{ title: hits.length ? t.picker.results : '', items: hits }]
    }
    const groups: readonly Group[] =
      filter === 'suggested' ? suggested : filter === 'all' ? GROUPS : [filter]
    return groups.map((g) => ({
      title: groupLabel(g, lang),
      items: CATALOG.filter((c) => c.group === g),
    }))
  }, [query, filter, suggested, lang, t])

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
          <span className="row-title">{catalogName(item, lang)}</span>
          <span className="row-sub">
            {searching && `${groupLabel(item.group, lang)} · `}
            {isPresent ? t.picker.alreadyInPlan : nSets(item.sets, lang)}
          </span>
        </span>
        <span className="pick-mark" aria-hidden="true">
          {order >= 0 ? (
            <span className="num">{order + 1}</span>
          ) : isPresent ? (
            <Check size={18} />
          ) : (
            <Plus size={18} />
          )}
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
            placeholder={t.picker.searchPlaceholder}
            aria-label={t.picker.searchLabel}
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
            aria-label={t.picker.createLabel}
            aria-expanded={customName !== null}
            onClick={() => (customName === null ? startCustom() : setCustomName(null))}
          >
            <Plus size={18} aria-hidden="true" />
            {t.picker.create}
          </button>
        </div>
        <div className="chips" role="group" aria-label={t.picker.musclesLabel}>
          {suggested.length > 0 && (
            <button
              type="button"
              aria-pressed={!searching && filter === 'suggested'}
              onClick={() => chooseFilter('suggested')}
            >
              {t.picker.suggested}
            </button>
          )}
          <button
            type="button"
            aria-pressed={!searching && filter === 'all'}
            onClick={() => chooseFilter('all')}
          >
            {t.picker.all}
          </button>
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={!searching && filter === g}
              onClick={() => chooseFilter(g)}
            >
              {groupLabel(g, lang)}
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
            placeholder={t.picker.customPlaceholder}
            aria-label={t.picker.customLabel}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!customName.trim()}>
            {t.picker.add}
          </button>
          <button
            type="button"
            className="icon-btn plain"
            aria-label={t.picker.cancelCreateLabel}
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
          <h2 className="month">{t.picker.yourExercises}</h2>
          <div className="group">
            {customs.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="row pick-row"
                aria-label={t.picker.removeCustomLabel(c.name)}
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
              <h2>{t.picker.noResults}</h2>
              <button type="button" className="btn btn-secondary" onClick={startCustom}>
                {t.picker.createNamed(query.trim())}
              </button>
            </div>
          )
        ),
      )}
    </div>
  )
}
