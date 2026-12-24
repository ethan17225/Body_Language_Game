import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Strict Mode's dev remount restarts the turn clock and the 3-2-1.
createRoot(document.getElementById('root')!).render(<App />)
