import * as Dialog from '@radix-ui/react-dialog'
import { motion } from 'framer-motion'
import { Bot, BookOpen, CalendarDays, Camera, GitCompare, Leaf, Menu, Moon, NotebookPen, PanelLeftClose, Pencil, Search, ShieldCheck, SquarePen, Sun, Trash2, TrendingUp, UserRound, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { Button, Modal, cn } from './components/ui'
import { api } from './lib/api'
import { useApp, stored, store, type Lang } from './lib/app'
import Chat from './pages/Chat'
import Knowledge from './pages/Knowledge'
import Memory from './pages/Memory'
import Scheduler from './pages/Scheduler'
import Compare from './pages/Compare'
import Growth from './pages/Growth'
import Pesticide from './pages/Pesticide'
import Diary from './pages/Diary'
import PlantImage from './pages/PlantImage'

// To use your own photographs, put them in public/backgrounds and change the file name here.
export const NAV = [
  { path: '/', label: 'AI Chat & Voice', icon: Bot, bg: 'chat.svg', page: Chat },
  { path: '/knowledge', label: 'PDF Knowledge Base', icon: BookOpen, bg: 'knowledge.svg', page: Knowledge },
  { path: '/memory', label: 'Personal Farm Memory', icon: UserRound, bg: 'memory.svg', page: Memory },
  { path: '/scheduler', label: 'Crop Scheduler', icon: CalendarDays, bg: 'scheduler.svg', page: Scheduler },
  { path: '/compare', label: 'Crop Comparison', icon: GitCompare, bg: 'compare.svg', page: Compare },
  { path: '/growth', label: 'Growth Stage Assistant', icon: TrendingUp, bg: 'growth.svg', page: Growth },
  { path: '/safety', label: 'Pesticide Safety', icon: ShieldCheck, bg: 'safety.svg', page: Pesticide },
  { path: '/diary', label: 'Farmer Decision Diary', icon: NotebookPen, bg: 'diary.svg', page: Diary },
  { path: '/plant', label: 'Plant Image Assistance', icon: Camera, bg: 'plant.svg', page: PlantImage },
]

type ChatItem = { id: string; title: string; updated: string }

function History({ onPick }: { onPick?: () => void }) {
  const { toast } = useApp()
  const navigate = useNavigate()
  const active = new URLSearchParams(useLocation().search).get('c')
  const [chats, setChats] = useState<ChatItem[] | null>(null)
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<ChatItem | null>(null)
  const [removing, setRemoving] = useState<ChatItem | null>(null)

  const load = () => api<ChatItem[]>('/conversations').then(setChats).catch(() => setChats([]))
  useEffect(() => {
    load()
    window.addEventListener('chats-changed', load)
    return () => window.removeEventListener('chats-changed', load)
  }, [])

  async function rename(e: FormEvent) {
    e.preventDefault()
    try { await api(`/conversations/${renaming!.id}`, { method: 'PATCH', json: { title: renaming!.title } }); setRenaming(null); load() }
    catch (e: any) { toast(e.message, false) }
  }
  async function remove() {
    const { id } = removing!
    setRemoving(null)
    try { await api(`/chat/${id}`, { method: 'DELETE' }); if (id === active) navigate('/'); load(); toast('Chat deleted') }
    catch (e: any) { toast(e.message, false) }
  }

  const day = (d: string) => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000)
  const shown = (chats ?? []).filter(c => c.title?.toLowerCase().includes(query.toLowerCase()))
  const groups = [['Today', shown.filter(c => day(c.updated) <= 0)], ['Yesterday', shown.filter(c => day(c.updated) === 1)],
    ['Earlier', shown.filter(c => day(c.updated) > 1)]] as const

  return (
    <div className="border-t border-emerald-900/10 pt-3 dark:border-white/10">
      {!!chats?.length && (
        <label className="mb-2 flex items-center gap-2 rounded-lg bg-emerald-900/5 px-2.5 dark:bg-white/5">
          <Search className="size-4 opacity-60" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="min-h-9 w-full min-w-0 bg-transparent text-sm outline-none" />
        </label>
      )}
      {chats?.length === 0 && <p className="px-3 text-xs opacity-60">Your chats will appear here.</p>}
      {groups.map(([label, list]) => list.length > 0 && (
        <div key={label} className="mb-2">
          <h3 className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider opacity-50">{label}</h3>
          {list.map(c => (
            <div key={c.id} className={cn('group flex items-center rounded-lg hover:bg-emerald-800/10 dark:hover:bg-white/10', c.id === active && 'bg-emerald-800/15 font-semibold dark:bg-white/15')}>
              <Link to={`/?c=${c.id}`} onClick={onPick} title={c.title} className="min-w-0 flex-1 truncate px-3 py-2 text-sm">{c.title}</Link>
              <div className={cn('flex shrink-0 md:hidden md:group-focus-within:flex md:group-hover:flex', c.id === active && 'md:flex')}>
                <button aria-label={`Rename ${c.title}`} onClick={() => setRenaming(c)} className="cursor-pointer p-2 opacity-60 hover:opacity-100"><Pencil className="size-3.5" /></button>
                <button aria-label={`Delete ${c.title}`} onClick={() => setRemoving(c)} className="cursor-pointer p-2 opacity-60 hover:text-red-600 hover:opacity-100"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      ))}
      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename chat">
        <form onSubmit={rename} className="space-y-3">
          <input autoFocus required maxLength={60} aria-label="Chat name" className="field" value={renaming?.title ?? ''} onChange={e => setRenaming({ ...renaming!, title: e.target.value })} />
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Delete this chat?">
        <p className="mb-4 break-words text-sm">"{removing?.title}" will be removed permanently.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemoving(null)}>Keep</Button><Button variant="danger" onClick={remove}>Delete</Button></div>
      </Modal>
    </div>
  )
}

function NewChat({ collapsed, onPick }: { collapsed?: boolean; onPick?: () => void }) {
  return (
    <Link to="/" onClick={() => { onPick?.(); window.dispatchEvent(new Event('new-chat')) }} title="New chat" aria-label="New chat"
      className={cn('flex min-h-11 shrink-0 items-center gap-3 rounded-xl border border-emerald-800/25 px-3 text-sm font-bold transition hover:bg-emerald-800 hover:text-white dark:border-white/20', collapsed && 'justify-center')}>
      <SquarePen className="size-5 shrink-0" />{!collapsed && 'New chat'}
    </Link>
  )
}

function Menu_({ collapsed, onPick }: { collapsed?: boolean; onPick?: () => void }) {
  const { t } = useApp()
  return (
    <nav className="space-y-0.5" aria-label="Main">
      {NAV.map(n => (
        <NavLink key={n.path} to={n.path} end onClick={onPick} title={t(n.label)}
          className={({ isActive }) => cn('flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition',
            isActive ? 'bg-emerald-800 text-white shadow-md' : 'hover:bg-emerald-800/10 dark:hover:bg-white/10', collapsed && 'justify-center')}>
          <n.icon className="size-5 shrink-0" />{!collapsed && <span>{t(n.label)}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

const Brand = ({ small }: { small?: boolean }) => (
  <Link to="/" className="flex min-w-0 items-center gap-2">
    <Leaf className="hidden size-8 shrink-0 text-emerald-600 min-[420px]:block" />
    {!small && <span className="min-w-0 leading-tight">
      <b className="block truncate text-base sm:text-lg text-emerald-900 dark:text-emerald-200">AgriMate AI</b>
      <span className="hidden truncate text-[11px] font-semibold opacity-70 sm:block">Smart Agriculture Assistant</span>
    </span>}
  </Link>
)

export default function App() {
  const { pathname, search } = useLocation()
  const { t, lang, setLang, dark, toggleDark } = useApp()
  const [drawer, setDrawer] = useState(false)
  const [collapsed, setCollapsed] = useState(stored('collapsed') ? stored('collapsed') === '1' : window.innerWidth < 1200)
  const current = NAV.find(n => n.path === pathname) ?? NAV[0]
  useEffect(() => { setDrawer(false); window.scrollTo(0, 0) }, [pathname, search])
  const side = 'bg-white/95 dark:bg-[#0d1c14]/95 text-stone-800 dark:text-stone-100 backdrop-blur-md'

  return (
    <div className="flex min-h-dvh">
      {/* background picture + overlay */}
      <div className="fixed inset-0 -z-10">
        <motion.div key={current.bg} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .5 }}
          className="absolute inset-0 bg-cover bg-bottom" style={{ backgroundImage: `url(/backgrounds/${current.bg})` }} />
        <div className="absolute inset-0 bg-gradient-to-b from-white/25 via-white/10 to-emerald-900/25 dark:from-[#06110b]/75 dark:via-[#06110b]/65 dark:to-[#06110b]/80" />
      </div>

      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 overflow-y-auto p-3 shadow-xl transition-[width] md:flex', side, collapsed ? 'w-[72px]' : 'w-64')}>
        <div className={cn('flex items-center justify-between', collapsed && 'justify-center')}>
          {!collapsed && <Brand />}
          <Button variant="ghost" size="icon" aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
            onClick={() => { setCollapsed(!collapsed); store('collapsed', collapsed ? '0' : '1') }}>
            {collapsed ? <Menu className="size-5" /> : <PanelLeftClose className="size-5" />}
          </Button>
        </div>
        <NewChat collapsed={collapsed} />
        <Menu_ collapsed={collapsed} />
        {!collapsed && <History />}
      </aside>

      <Dialog.Root open={drawer} onOpenChange={setDrawer}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45 md:hidden" />
          <Dialog.Content aria-describedby={undefined} className={cn('fixed inset-y-0 left-0 z-50 w-72 max-w-[85%] overflow-y-auto p-3 shadow-2xl md:hidden', side)}>
            <div className="mb-3 flex items-center justify-between">
              <Dialog.Title asChild><div><Brand /></div></Dialog.Title>
              <Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setDrawer(false)}><X /></Button>
            </div>
            <div className="space-y-3">
              <NewChat onPick={() => setDrawer(false)} />
              <Menu_ onPick={() => setDrawer(false)} />
              <History onPick={() => setDrawer(false)} />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-white/40 bg-white/75 px-3 py-2 backdrop-blur-md dark:border-white/10 dark:bg-[#0d1c14]/80">
          <Button variant="ghost" size="icon" className="!size-9 md:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu /></Button>
          <div className={cn('min-w-0', !collapsed && 'md:hidden')}><Brand /></div>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/" onClick={() => window.dispatchEvent(new Event('new-chat'))} aria-label="New chat" title="New chat" className="grid size-9 shrink-0 place-items-center rounded-xl hover:bg-emerald-900/10 md:hidden dark:hover:bg-white/10"><SquarePen className="size-5" /></Link>
            <select aria-label="Language" className="field !w-auto !px-1 !text-xs font-semibold sm:!px-2 sm:!text-sm" value={lang} onChange={e => setLang(e.target.value as Lang)}>
              <option value="en">English</option><option value="ta">தமிழ்</option>
            </select>
            <Button variant="ghost" size="icon" className="!size-9 sm:!size-11" aria-label={dark ? 'Light mode' : 'Dark mode'} onClick={toggleDark}>{dark ? <Sun /> : <Moon />}</Button>
            <Link to="/memory" aria-label="Farm profile" className="grid size-9 shrink-0 place-items-center rounded-full sm:size-11 bg-emerald-700 text-white"><UserRound className="size-5" /></Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-3 sm:p-6">
          <motion.div key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            {pathname !== '/' && (
              <div className="glass flex items-center gap-3 !rounded-2xl p-4">
                <current.icon className="size-7 shrink-0 text-emerald-600" />
                <h1 className="text-xl font-extrabold sm:text-2xl">{t(current.label)}</h1>
              </div>
            )}
            <Routes>
              {NAV.map(n => <Route key={n.path} path={n.path} element={<n.page />} />)}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </main>
      </div>
    </div>
  )
}