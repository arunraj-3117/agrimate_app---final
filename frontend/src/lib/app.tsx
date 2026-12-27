import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { api } from './api'

export type Lang = 'en' | 'ta'

const TA: Record<string, string> = {
  'AI Chat & Voice': 'AI உரையாடல் & குரல்', 'PDF Knowledge Base': 'PDF அறிவுத் தளம்',
  'Personal Farm Memory': 'என் பண்ணை விவரம்', 'Crop Scheduler': 'பயிர் அட்டவணை', 'Crop Comparison': 'பயிர் ஒப்பீடு',
  'Growth Stage Assistant': 'வளர்ச்சி நிலை உதவி', 'Pesticide Safety': 'பூச்சிமருந்து பாதுகாப்பு',
  'Farmer Decision Diary': 'விவசாயி நாட்குறிப்பு', 'Plant Image Assistance': 'தாவரப் பட உதவி',
  'Smart Agriculture Assistant': 'ஸ்மார்ட் விவசாய உதவியாளர்', 'Grow Smart. Farm Better.': 'அறிவோடு வளர். சிறப்பாய் விளை.',
  'Your Smart Farming Companion': 'உங்கள் ஸ்மார்ட் விவசாயத் தோழன்',
  'Type your question here...': 'உங்கள் கேள்வியை இங்கே எழுதுங்கள்...',
  'Ask AgriMate AI': 'AgriMate AI-யிடம் கேளுங்கள்', 'Identify Plant Problems': 'தாவரப் பிரச்சினைகளைக் கண்டறிய',
  'Compare Crops': 'பயிர்களை ஒப்பிடு', 'Create Crop Schedule': 'பயிர் அட்டவணை உருவாக்கு',
  'Check Pesticide Safety': 'பூச்சிமருந்து பாதுகாப்பைப் பார்', 'View Farming Diary': 'நாட்குறிப்பைப் பார்',
}

type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (s: string) => string
  dark: boolean; toggleDark: () => void
  toast: (msg: string, ok?: boolean) => void
}
const AppContext = createContext<Ctx>(null!)
export const useApp = () => useContext(AppContext)

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
export const store = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
export const stored = read

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>((read('lang') as Lang) || 'en')
  const [dark, setDark] = useState(read('theme') ? read('theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
  const [toasts, setToasts] = useState<{ id: number; msg: string; ok: boolean }[]>([])

  useEffect(() => { document.documentElement.classList.toggle('dark', dark); store('theme', dark ? 'dark' : 'light') }, [dark])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => {
    if (!read('lang')) api('/farm-profile').then(r => r.profile && setLangState(r.profile.preferred_language)).catch(() => {})
  }, [])

  const toast = useCallback((msg: string, ok = true) => {
    const id = Date.now() + Math.random()
    setToasts(x => [...x, { id, msg, ok }])
    setTimeout(() => setToasts(x => x.filter(y => y.id !== id)), ok ? 3000 : 6000)
  }, [])

  return (
    <AppContext.Provider value={{
      lang, setLang: l => { setLangState(l); store('lang', l) }, t: s => (lang === 'ta' && TA[s]) || s,
      dark, toggleDark: () => setDark(d => !d), toast,
    }}>
      {children}
      <div aria-live="polite" className="fixed inset-x-3 bottom-3 z-[60] flex flex-col items-end gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map(x => (
            <motion.div key={x.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`pointer-events-auto flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl ${x.ok ? 'bg-emerald-700' : 'bg-red-700'}`}>
              {x.ok ? <CheckCircle2 className="size-5 shrink-0" /> : <AlertCircle className="size-5 shrink-0" />}{x.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  )
}
