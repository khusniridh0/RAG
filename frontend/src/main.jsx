import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './assets/css/global.css'
import { disableInspect } from '@/lib/disable-inspect'
import Route from './route.jsx'

disableInspect(false)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Route />
  </StrictMode>
)
