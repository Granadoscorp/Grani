import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from '@grani/ui'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
