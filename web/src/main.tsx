import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Open with ?parity to check the browser model against Python's reference outputs.
if (new URLSearchParams(location.search).has('parity')) {
  import('./whatif').then(async ({ parityCheck }) => {
    const rows = await parityCheck()
    console.table(rows)
    const worst = Math.max(...rows.flatMap((r) => [r.handMaxDiff, r.probDiff, r.attnMaxDiff]))
    console.log(`parity: worst abs diff ${worst.toExponential(2)} -> ${worst < 1e-4 ? 'PASS' : 'FAIL'}`)
  })
}
