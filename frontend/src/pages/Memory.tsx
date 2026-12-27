import { Pencil, Save, Tractor, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Field, Skeleton, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

const BLANK = { farmer_name: '', location: '', soil_type: '', water_availability: '', land_area: '', preferred_language: 'en', current_crop: '', sowing_date: '' }
const LABELS: Record<string, string> = { farmer_name: 'Farmer Name', location: 'Location', soil_type: 'Soil Type', water_availability: 'Water Availability', land_area: 'Land Area', preferred_language: 'Preferred Language', current_crop: 'Current Crop', sowing_date: 'Sowing Date' }
const OPTIONS: Record<string, string[]> = {
  soil_type: ['Red soil', 'Black soil', 'Alluvial soil', 'Sandy loam', 'Clay', 'Laterite', 'Not sure'],
  water_availability: ['Borewell', 'Open well', 'Canal', 'Rainfed only', 'Drip system', 'Limited'],
}

export default function Memory() {
  const { toast, setLang } = useApp()
  const [saved, setSaved] = useState<any>(undefined)
  const [form, setForm] = useState<any>(BLANK)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = () => api('/farm-profile').then(r => { setSaved(r.profile); setEditing(!r.profile); setError('') }).catch(e => setError(e.message))
  useEffect(() => { load() }, [])

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      const r = await api('/farm-profile', { json: { ...form, sowing_date: form.sowing_date || null } })
      setSaved(r.profile); setEditing(false); setLang(r.profile.preferred_language); toast('Profile saved')
    } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }

  if (error) return <Warning tone="red">{error} <button className="underline" onClick={load}>Retry</button></Warning>
  if (saved === undefined) return <Skeleton />
  const bind = (k: string) => ({ className: 'field', value: form[k] ?? '', onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) })

  if (!editing) return (
    <Card className="max-w-3xl">
      <Title icon={Tractor}>{saved.farmer_name}'s farm</Title>
      <dl className="grid gap-3 sm:grid-cols-2">
        {Object.entries(LABELS).map(([k, label]) => (
          <div key={k} className="rounded-xl bg-emerald-800/10 p-3"><dt className="text-xs font-semibold opacity-70">{label}</dt>
            <dd className="break-words font-bold">{k === 'preferred_language' ? (saved[k] === 'ta' ? 'தமிழ்' : 'English') : saved[k] || '—'}</dd></div>
        ))}
      </dl>
      <Button className="mt-4" onClick={() => { setForm({ ...BLANK, ...saved, sowing_date: saved.sowing_date ?? '' }); setEditing(true) }}><Pencil className="size-4" /> Edit Profile</Button>
    </Card>
  )

  return (
    <Card className="max-w-3xl">
      <Title icon={UserRound}>Tell AgriMate about your farm</Title>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label={LABELS.farmer_name}><input {...bind('farmer_name')} required minLength={2} maxLength={60} /></Field>
        <Field label={LABELS.location}><input {...bind('location')} required minLength={2} maxLength={60} placeholder="Village or district" /></Field>
        {Object.entries(OPTIONS).map(([k, list]) => (
          <Field key={k} label={LABELS[k]}><select {...bind(k)} required><option value="">Choose…</option>{list.map(o => <option key={o}>{o}</option>)}</select></Field>
        ))}
        <Field label={LABELS.land_area}><input {...bind('land_area')} required maxLength={40} placeholder="e.g. 2 acres" /></Field>
        <Field label={LABELS.preferred_language}><select {...bind('preferred_language')}><option value="en">English</option><option value="ta">தமிழ்</option></select></Field>
        <Field label={LABELS.current_crop}><input {...bind('current_crop')} maxLength={60} /></Field>
        <Field label={LABELS.sowing_date}><input type="date" {...bind('sowing_date')} /></Field>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" loading={busy}><Save className="size-4" /> Save Profile</Button>
          {saved && <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>}
        </div>
      </form>
    </Card>
  )
}
