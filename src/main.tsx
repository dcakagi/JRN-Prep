import { createRoot } from 'react-dom/client'
import App from './ui/App.tsx'
import './ui/style.css'
import { applyTheme, loadTheme } from './ui/theme.ts'
import { startUpdates } from './pwa/update.ts'

applyTheme(loadTheme())  // before the first paint

createRoot(document.getElementById('root')!).render(<App />)
startUpdates()
