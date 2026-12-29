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

// Enable offline support after the first load
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// Ask the browser not to evict local storage under storage pressure
navigator.storage?.persist?.().catch(() => {})
