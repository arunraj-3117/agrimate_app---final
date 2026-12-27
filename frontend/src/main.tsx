import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/manrope'
import '@fontsource-variable/noto-sans-tamil'
import './index.css'
import App from './App'
import { AppProvider } from './lib/app'

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AppProvider><App /></AppProvider></BrowserRouter></StrictMode>,
)
