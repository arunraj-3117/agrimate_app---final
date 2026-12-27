import { Droplets, FlaskConical, HeartHandshake, TrendingUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, Empty, Field, Skeleton, Sources, Warning, cn } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import { useProfile } from '../lib/useProfile'

/** Plant illustration that grows with the stage position (0..1). */
function Plant({ t }: { t: number }) {
  const h = 14 + t * 62, leaves = 1 + Math.round(t * 3)
  return (
    <svg viewBox="0 0 80 100" className="mx-auto h-24 w-20" aria-hidden>
      <ellipse cx="40" cy="90" rx="30" ry="7" fill="#7a5433" />
      <path d={`M40 90 V${90 - h}`} stroke="#3f7f2c" strokeWidth={2 + t * 3} />
      {Array.from({ length: leaves }, (_, i) => {
        const y = 90 - h * (i + 1) / leaves, s = .6 + t * .5
        return <g key={i} transform={`translate(40 ${y}) scale(${s})`} fill="#5ea637"><path d="M0 0C6-12 20-12 26-6C18 4 8 4 0 0Z" /><path d="M0 0C-6-12-20-12-26-6C-18 4-8 4 0 0Z" /></g>
      })}
      {t > .75 && <g fill="#e0952b"><circle cx="30" cy={90 - h * .55} r="5" /><circle cx="51" cy={90 - h * .8} r="5" /></g>}
    </svg>
  )
}

export default function Growth() {
  const { toast, lang } = useApp()
  const [form, setForm] = useState({ crop: '', variety: '', sowing_date: '' })
  const [result, setResult] = useState<any>(null)
  const [open, setOpen] = useState(0)
  const [busy, setBusy] = useState(false)
  useProfile(p => setForm(f => ({ ...f, crop: f.crop || p.current_crop || '', sowing_date: f.sowing_date || p.sowing_date || '' })))
  const bind = (k: keyof typeof form) => ({ className: 'field', value: form[k], onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) })

  async function run(e: FormEvent) {
    e.preventDefault(); setBusy(true); setResult(null)
    try { const r = await api('/growth-stage', { json: { ...form, language: lang } }); setResult(r); setOpen(r.current_index ?? 0) }
    catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }
  const stage = result?.stages[open]
  const next = result && result.current_index !== null ? result.stages[result.current_index + 1] : null

  return (
    <>
      <Card>
        <form onSubmit={run} className="grid gap-3 sm:grid-cols-3">
          <Field label="Crop Name"><input {...bind('crop')} required minLength={2} /></Field>
          <Field label="Variety"><input {...bind('variety')} /></Field>
          <Field label="Sowing Date"><input type="date" {...bind('sowing_date')} max={new Date().toLocaleDateString('en-CA')} required /></Field>
          <Button type="submit" loading={busy} className="sm:col-span-3"><TrendingUp className="size-4" /> Show Growth Stages</Button>
        </form>
      </Card>
      {busy && <Skeleton lines={5} />}
      {!result && !busy && <Empty icon={TrendingUp} title="Track your crop">Enter the crop and sowing date to see its stages.</Empty>}
      {result && (
        <>
          <Warning>{result.note}</Warning>
          <Card>
            <p className="font-bold">Day {result.days_since_sowing} after sowing · {result.current_index !== null ? `Estimated stage: ${result.stages[result.current_index].name}` : 'Current stage cannot be estimated from your PDFs'}</p>
            {next && <p className="text-sm">Next expected: <b>{next.name}</b>{next.start_day !== null && ` (around day ${next.start_day})`}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {result.stages.map((s: any, i: number) => (
                <button key={i} onClick={() => setOpen(i)} aria-pressed={open === i}
                  className={cn('cursor-pointer rounded-2xl border-2 p-2 text-center transition hover:-translate-y-1', open === i ? 'border-emerald-600 bg-emerald-600/15' : 'border-transparent bg-white/70 dark:bg-white/5')}>
                  <Plant t={result.stages.length > 1 ? i / (result.stages.length - 1) : 1} />
                  <span className="block text-sm font-bold">{s.name}</span>
                  <span className="text-xs opacity-70">{s.start_day !== null ? `Day ${s.start_day}–${s.end_day}` : 'Days not stated'}</span>
                  {result.current_index === i && <span className="mt-1 block rounded-full bg-amber-500 text-xs font-bold text-black">You may be here</span>}
                </button>
              ))}
            </div>
          </Card>
          <div className="grid gap-3 md:grid-cols-3">
            {([['Recommended care', stage.care, HeartHandshake], ['Irrigation', stage.irrigation, Droplets], ['Nutrient management', stage.nutrients, FlaskConical]] as const).map(([title, value, Icon]) => (
              <Card key={title}><Icon className="size-6 text-emerald-600" /><h3 className="mt-2 font-bold">{title}</h3><p className="whitespace-pre-line text-sm">{value || 'Not covered in your PDFs.'}</p></Card>
            ))}
          </div>
          <Card><b className="text-sm">Source for {stage.name}</b><Sources list={stage.sources} /></Card>
        </>
      )}
    </>
  )
}
