import { Bug, Droplets, Eye, FlaskConical, HeartPulse, NotebookPen, Pencil, Save, Trash2, Tractor } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Empty, Field, Modal, Skeleton, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import { useProfile } from '../lib/useProfile'

const TYPES: Record<string, any> = { Irrigation: Droplets, 'Fertilizer Application': FlaskConical, 'Pesticide Application': Bug, 'Crop Observation': Eye, 'Plant Health': HeartPulse, Other: Tractor }
const today = () => new Date().toLocaleDateString('en-CA')
const blank = (crop = '') => ({ entry_date: today(), activity_type: 'Irrigation', crop, notes: '' })

export default function Diary() {
  const { toast } = useApp()
  const [entries, setEntries] = useState<any[] | null>(null)
  const [form, setForm] = useState(blank())
  const [editing, setEditing] = useState<number | null>(null)
  const [remove, setRemove] = useState<number | null>(null)
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = () => api<any[]>('/diary').then(e => { setEntries(e); setError('') }).catch(e => setError(e.message))
  useEffect(() => { load() }, [])
  useProfile(p => setForm(f => ({ ...f, crop: f.crop || p.current_crop || '' })))
  const bind = (k: keyof ReturnType<typeof blank>) => ({ className: 'field', value: form[k], required: true, onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) })
  const reset = () => { setEditing(null); setForm(blank(form.crop)) }

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      await api(editing ? `/diary/${editing}` : '/diary', { json: form, method: editing ? 'PUT' : 'POST' })
      toast(editing ? 'Entry updated' : 'Entry saved'); reset(); await load()
    } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }
  const shown = entries?.filter(e => !filter || e.activity_type === filter)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[340px_1fr]">
      <Card>
        <Title icon={NotebookPen}>{editing ? 'Edit entry' : 'New entry'}</Title>
        <form onSubmit={save} className="space-y-3">
          <Field label="Date"><input type="date" {...bind('entry_date')} /></Field>
          <Field label="Activity type"><select {...bind('activity_type')}>{Object.keys(TYPES).map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Crop"><input {...bind('crop')} minLength={2} /></Field>
          <Field label="Notes"><textarea {...bind('notes')} rows={4} maxLength={2000} /></Field>
          <div className="flex gap-2"><Button type="submit" loading={busy}><Save className="size-4" /> Save entry</Button>{editing && <Button variant="outline" onClick={reset}>Cancel</Button>}</div>
        </form>
      </Card>
      <div className="min-w-0 space-y-3">
        {error && <Warning tone="red">{error}</Warning>}
        {!entries && !error && <Skeleton />}
        {entries && entries.length > 0 && (
          <select aria-label="Filter by activity" className="field" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All activities ({entries.length})</option>{Object.keys(TYPES).map(t => <option key={t}>{t}</option>)}</select>
        )}
        {shown?.length === 0 && <Empty icon={NotebookPen} title="Nothing recorded yet">Your irrigation, spraying and observations will appear here as a timeline.</Empty>}
        <ol className="space-y-3">
          {shown?.map(e => {
            const Icon = TYPES[e.activity_type] ?? Tractor
            return (
              <li key={e.id} className="glass flex gap-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><Icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{new Date(e.entry_date + 'T00:00').toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
                  <h3 className="font-bold">{e.activity_type} · {e.crop}</h3>
                  <p className="whitespace-pre-line break-words text-sm">{e.notes}</p>
                  <div className="mt-2 flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(e.id); setForm({ entry_date: e.entry_date, activity_type: e.activity_type, crop: e.crop, notes: e.notes }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><Pencil className="size-4" /> Edit</Button>
                    <Button variant="ghost" size="sm" onClick={() => setRemove(e.id)}><Trash2 className="size-4" /> Delete</Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
      <Modal open={remove !== null} onClose={() => setRemove(null)} title="Delete this diary entry?">
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemove(null)}>Keep</Button>
          <Button variant="danger" onClick={async () => { const id = remove; setRemove(null); try { await api(`/diary/${id}`, { method: 'DELETE' }); if (id === editing) reset(); await load(); toast('Entry deleted') } catch (e: any) { toast(e.message, false) } }}>Delete</Button></div>
      </Modal>
    </div>
  )
}
