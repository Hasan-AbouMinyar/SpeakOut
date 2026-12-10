import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { Boundary } from './shell/Boundary'

// No StrictMode: its double-run effects would open the microphone twice.
// The outer boundary catches what the per-screen ones cannot (the Shell, WordSheet, App itself): reload starts clean.
createRoot(document.getElementById('root')!).render(<Boundary where="root" onBack={() => location.reload()}><App /></Boundary>)

// Housekeeping when the browser is idle: drop expired AI answers.
const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000))
idle(() => { import('./lib/aicache').then(m => m.pruneCache()).catch(() => { /* offline: prune next time */ }) })
