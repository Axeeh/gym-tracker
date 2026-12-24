import { useRef } from 'react'
import { ArrowRight, ChevronRight, Share, SquarePlus } from 'lucide-react'
import { replaceState, startFromTemplate } from '../store'
import { readBackup } from '../backup'
import { installHint } from '../device'
import { toast } from '../flash'

// Primo avvio: si sceglie da dove partire
export function Welcome() {
  const hint = installHint()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <main className="screen welcome">
      <header className="head">
        <h1>Scheda</h1>
        <p>I dati restano su questo telefono</p>
      </header>

      {hint === 'ios' && (
        <div className="install">
          <p>
            <strong>I dati di Safari non passano all’app.</strong> Tocca <Share size={17} aria-label="Condividi" />{' '}
            e poi «Aggiungi alla schermata Home» <SquarePlus size={17} aria-hidden="true" />.
            Apri Scheda dall’icona prima di iniziare.
          </p>
        </div>
      )}
      {hint === 'android' && (
        <div className="install">
          <p>
            Nel menu del browser scegli <strong>«Installa app»</strong> o «Aggiungi a schermata Home».
            Apri Scheda dall’icona prima di iniziare.
          </p>
        </div>
      )}

      <div className="welcome-choices">
        <button
          type="button"
          className="btn btn-primary btn-block choice"
          onClick={() => {
            startFromTemplate()
            toast('Scheda pronta, buon allenamento')
          }}
        >
          Usa Push, Pull, Legs
          <ArrowRight size={24} aria-hidden="true" />
        </button>
        <div className="group">
          <a className="row choice" href="#/crea">
            Crea la tua scheda
            <ChevronRight className="row-end" size={22} aria-hidden="true" />
          </a>
          <button type="button" className="row choice" onClick={() => fileRef.current?.click()}>
            Ripristina un backup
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
          if (!next) return toast('Questo file non è un backup di Scheda')
          replaceState(next)
          toast('Backup ripristinato')
        }}
      />
    </main>
  )
}
