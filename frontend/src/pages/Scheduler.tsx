import { Bug, CalendarDays, ChevronDown, Plus, Droplets, FlaskConical, Scissors, Shovel, Sprout, Trash2, Wheat, Leaf } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Empty, Field, Modal, Skeleton, Sources, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import { useProfile } from '../lib/useProfile'

const ICONS: Record<string, any> = { 'Land Preparation': Shovel, 'Seed Selection': Sprout, Sowing: Leaf, Irrigation: Droplets, 'Fertilizer Management': FlaskConical, 'Weed Management': Scissors, 'Pest Monitoring': Bug, Harvesting: Wheat }
const fmt = (d: string) => new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function Scheduler() {
  const { toast, lang } = useApp()
  const [form, setForm] = useState({ crop: '', variety: '', sowing_date: '', land_area: '', location: '' })
  const [list, setList] = useState<any[] | null>(null)
  const [selected, setSelected] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [remove, setRemove] = useState(false)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const load = () => api<any[]>('/schedule').then(l => { setList(l); setError('') }).catch(e => setError(e.message))
  useEffect(() => { load() }, [])
  useProfile(p => setForm(f => ({ ...f, crop: f.crop || p.current_crop || '', sowing_date: f.sowing_date || p.sowing_date || '', land_area: f.land_area || p.land_area, location: f.location || p.location })))

  async function create(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      const r = await api('/schedule', { json: { ...form, language: lang } })
      await load(); setSelected(r.id); setAdding(false); toast('Schedule created and saved')
    } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }
  async function status(id: number, value: string) {
    try { await api(`/schedule/activity/${id}`, { method: 'PATCH', json: { status: value } }); await load(); toast('Status updated') }
    catch (e: any) { toast(e.message, false) }
  }

  const current = list?.find(s => s.id === selected) ?? list?.[0]
  const today = new Date().toLocaleDateString('en-CA')
  const upcoming = (list ?? []).flatMap(s => s.activities.map((a: any) => ({ ...a, crop: s.crop })))
    .filter(a => a.start_date && !['completed', 'skipped'].includes(a.status) && (a.end_date ?? a.start_date) >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date)).slice(0, 5)
  const bind = (k: keyof typeof form) => ({ className: 'field', value: form[k], onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) })

  const showForm = adding || list?.length === 0
  const done = current?.activities.filter((a: any) => a.status === 'completed').length ?? 0
  const short = (d: string) => new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

  return (
    <>
      {showForm && (
        <Card className="!p-4">
          <form onSubmit={create} className="grid grid-cols-2 items-end gap-3 lg:grid-cols-6">
            <Field label="Crop Name"><input {...bind('crop')} required minLength={2} /></Field>
            <Field label="Variety"><input {...bind('variety')} /></Field>
            <Field label="Sowing Date"><input type="date" {...bind('sowing_date')} required /></Field>
            <Field label="Land Area"><input {...bind('land_area')} required placeholder="e.g. 1 acre" /></Field>
            <Field label="Location"><input {...bind('location')} required minLength={2} /></Field>
            <div className="flex gap-2">
              <Button type="submit" loading={busy} className="flex-1">Generate</Button>
              {!!list?.length && <Button variant="outline" onClick={() => setAdding(false)}>Close</Button>}
            </div>
          </form>
        </Card>
      )}
      {error && <Warning tone="red">{error}</Warning>}
      {busy && <Skeleton lines={3} />}
      {!list && !error && <Skeleton />}
      {list?.length === 0 && !busy && <Empty icon={CalendarDays} title="No schedules yet">Fill in the crop details above to build your first timeline.</Empty>}
      {current && (
        <Card className="!p-0 overflow-hidden">
          <div className="space-y-3 border-b border-emerald-900/10 p-4 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Saved schedules" className="field !min-h-10 !w-auto max-w-full font-bold capitalize" value={current.id} onChange={e => { setSelected(+e.target.value); setOpen(null) }}>
                {list!.map(s => <option key={s.id} value={s.id}>{s.crop} {s.variety && `(${s.variety})`} — sown {short(s.sowing_date)}</option>)}
              </select>
              <span className="text-sm font-semibold opacity-80">{done}/{current.activities.length} done</span>
              <div className="ml-auto flex gap-1">
                {!showForm && <Button size="sm" onClick={() => setAdding(true)}><Plus className="size-4" /> New schedule</Button>}
                <Button variant="ghost" size="sm" aria-label="Delete schedule" onClick={() => setRemove(true)}><Trash2 className="size-4" /></Button>
              </div>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-emerald-900/10 dark:bg-white/10"><div className="h-full bg-emerald-600 transition-all" style={{ width: `${done / current.activities.length * 100}%` }} /></div>
            {upcoming.length > 0 && <p className="truncate text-sm"><b>Next:</b> <span className="capitalize">{upcoming[0].crop}</span> · {upcoming[0].stage} on {fmt(upcoming[0].start_date)}</p>}
          </div>
          <ol className="divide-y divide-emerald-900/10 dark:divide-white/10">
            {current.activities.map((a: any) => {
              const Icon = ICONS[a.stage] ?? Sprout
              const expanded = open === a.id
              return (
                <li key={a.id} className={expanded ? 'bg-emerald-600/5' : ''}>
                  <div className="flex items-center gap-2 px-3 py-1.5 sm:px-4">
                    <button onClick={() => setOpen(expanded ? null : a.id)} aria-expanded={expanded} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                      <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-white ${a.status === 'completed' ? 'bg-emerald-600' : a.basis === 'unsupported' ? 'bg-stone-500' : 'bg-amber-600'}`}><Icon className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{a.stage}</span>
                        <span className="block truncate text-xs opacity-60">{a.details}</span>
                      </span>
                      <span className="hidden shrink-0 text-xs font-semibold text-emerald-700 sm:block dark:text-emerald-400">{a.start_date ? short(a.start_date) + (a.end_date !== a.start_date ? ` – ${short(a.end_date)}` : '') : '—'}</span>
                      <ChevronDown className={`size-4 shrink-0 opacity-50 transition ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    <select aria-label={`Status of ${a.stage}`} className="field !min-h-9 !w-28 shrink-0 !px-2 !py-1 !text-xs" value={a.status} onChange={e => status(a.id, e.target.value)}>
                      <option value="pending">Pending</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="skipped">Skipped</option>
                    </select>
                  </div>
                  {expanded && (
                    <div className="px-4 pb-3 text-sm sm:pl-[60px]">
                      <p className="whitespace-pre-line">{a.details}</p>
                      <p className="mt-1 text-xs font-semibold opacity-70">
                        {a.start_date ? `${fmt(a.start_date)}${a.basis === 'source' ? ' · estimated from PDF day counts' : ' · your sowing date'}` : 'Exact timing is not stated in your PDFs'}
                      </p>
                      <Sources list={a.sources} />
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </Card>
      )}
      <Modal open={remove} onClose={() => setRemove(false)} title="Delete this schedule?">
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemove(false)}>Keep</Button>
          <Button variant="danger" onClick={async () => { setRemove(false); try { await api(`/schedule/${current.id}`, { method: 'DELETE' }); await load(); toast('Schedule deleted') } catch (e: any) { toast(e.message, false) } }}>Delete</Button></div>
      </Modal>
    </>
  )
}