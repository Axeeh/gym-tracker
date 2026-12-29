import { useRef } from 'react'
import { ArrowRight, ChevronRight, Share, SquarePlus } from 'lucide-react'
import { replaceState, startFromTemplate } from '../store'
import { readBackup } from '../backup'
import { installHint } from '../device'
import { toast } from '../flash'
import { setLang, useI18n } from '../i18n'
import { Seg } from '../ui'

// First launch screen: choose how to start
export function Welcome() {
  const { lang, t } = useI18n()
  const hint = installHint()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <main className="screen welcome">
      <header className="head">
        <div className="head-row">
          <h1>Rep</h1>
          <Seg
            quiet
            label={t.common.language}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'it', label: 'IT' },
              { value: 'en', label: 'EN' },
            ]}
          />
        </div>
        <p>{t.welcome.subtitle}</p>
      </header>

      {hint === 'ios' && (
        <div className="install">
          <p>
            <strong>{t.welcome.iosLead}</strong> {t.welcome.iosTouch}{' '}
            <Share size={17} aria-label={t.welcome.iosShareLabel} /> {t.welcome.iosThen}{' '}
            <SquarePlus size={17} aria-hidden="true" />. {t.welcome.iosEnd}
          </p>
        </div>
      )}
      {hint === 'android' && (
        <div className="install">
          <p>
            {t.welcome.androidBefore} <strong>{t.welcome.androidStrong}</strong>{' '}
            {t.welcome.androidAfter}
          </p>
        </div>
      )}

      <div className="welcome-choices">
        <button
          type="button"
          className="btn btn-primary btn-block choice"
          onClick={() => {
            startFromTemplate()
            toast(t.welcome.templateReady)
          }}
        >
          {t.welcome.useTemplate}
          <ArrowRight size={24} aria-hidden="true" />
        </button>
        <div className="group">
          <a className="row choice" href="#/crea">
            {t.welcome.createPlan}
            <ChevronRight className="row-end" size={22} aria-hidden="true" />
          </a>
          <button type="button" className="row choice" onClick={() => fileRef.current?.click()}>
            {t.welcome.restoreBackup}
            <ChevronRight className="row-end" size={22} aria-hidden="true" />
          </button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const next = await readBackup(e.target.files?.[0])
          e.target.value = ''
          if (!next) return toast(t.welcome.invalidBackup)
          replaceState(next)
          toast(t.welcome.backupRestored)
        }}
      />
    </main>
  )
}
