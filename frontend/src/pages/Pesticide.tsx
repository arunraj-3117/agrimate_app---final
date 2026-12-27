import { CheckCircle2, ShieldCheck, ShieldAlert, XCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Skeleton, Sources, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

export default function Pesticide() {
  const { toast } = useApp()
  const [form, setForm] = useState({ crop: '', pest: '', product: '' })
  const [result, setResult] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const bind = (k: keyof typeof form) => ({ className: 'field', value: form[k], required: true, onChange: (e: any) => { setForm({ ...form, [k]: e.target.value }); setResult(null) } })

  async function run(e: FormEvent) {
    e.preventDefault(); setBusy(true); setResult(null)
    try { setResult(await api('/pesticide-check', { json: form })) } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }

  return (
    <>
      <Card>
        <form onSubmit={run} className="grid gap-3 sm:grid-cols-3">
          <Field label="Crop Name"><input {...bind('crop')} minLength={2} /></Field>
          <Field label="Pest or Disease"><input {...bind('pest')} minLength={2} /></Field>
          <Field label="Pesticide Product Name"><input {...bind('product')} minLength={3} /></Field>
          <Button type="submit" loading={busy} className="sm:col-span-3"><ShieldCheck className="size-4" /> Check Safety</Button>
        </form>
      </Card>
      {busy && <Skeleton />}
      {result && !result.verified && (
        <>
          <Warning tone="red">{result.warning}</Warning>
          {result.mentioned_on.length > 0 && <Card><p className="text-sm">The product name appears with this crop on these pages, but not as a verified label for this pest. Do not treat it as approval.</p><Sources list={result.mentioned_on} /></Card>}
        </>
      )}
      {result?.verified && (
        <>
          <Card>
            <Title icon={ShieldAlert}>Found in your official sources</Title>
            <ul className="grid gap-2 sm:grid-cols-3">{Object.entries(result.checks).map(([k, ok]) => (
              <li key={k} className={`flex items-center gap-2 rounded-xl p-3 text-sm font-semibold ${ok ? 'bg-emerald-600/15' : 'bg-amber-500/20'}`}>
                {ok ? <CheckCircle2 className="size-5 text-emerald-600" /> : <XCircle className="size-5 text-amber-600" />}{k}: {ok ? 'see text below' : 'not found'}</li>
            ))}</ul>
          </Card>
          <Warning>The text below is copied exactly from the PDF. Confirm it covers your crop and pest, and follow the label on your product pack.</Warning>
          {result.passages.map((p: any, i: number) => <Card key={i}><p className="whitespace-pre-line break-words text-sm">{p.text}</p><Sources list={[p]} /></Card>)}
        </>
      )}
      <Card><Title icon={ShieldCheck}>Before any spraying</Title>
        <ul className="list-disc space-y-1 pl-5 text-sm"><li>Read the whole product label.</li><li>Wear gloves, a mask and full clothing.</li><li>Do not spray against the wind.</li><li>Keep children and animals away, and store chemicals locked.</li></ul>
        <p className="mt-2 text-xs opacity-70">General safety habits, not product label instructions.</p>
      </Card>
    </>
  )
}
