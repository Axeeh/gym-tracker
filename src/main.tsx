import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './workout.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Funziona anche offline, dopo la prima apertura
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// Chiede al browser di non cancellare i dati per liberare spazio
navigator.storage?.persist?.().catch(() => {})
