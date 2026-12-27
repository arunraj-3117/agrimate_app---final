import { GitCompare, Sprout, Timer, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import Markdown from 'react-markdown'
import { Button, Card, Field, Skeleton, Sources, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

export default function Compare() {
  const { toast, lang } = useApp()
  const [crops, setCrops] = useState(['', '', ''])
  const [result, setResult] = useState<any>(null)
  const [busy, setBusy] = useState(false)

  async function run(e: FormEvent) {
    e.preventDefault()
    const chosen = crops.map(c => c.trim()).filter(Boolean)
    if (chosen.length < 2) return toast('Enter at least two crops.', false)
    setBusy(true); setResult(null)
    try { setResult(await api('/crop-comparison', { json: { crops: chosen, language: lang } })) }
    catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }
  const timed = result?.crops.filter((c: any) => c.duration_days) ?? []
  const max = Math.max(1, ...timed.map((c: any) => c.duration_days[1]))
  const na = <span className="italic opacity-60">Not in the PDFs</span>

  return (
    <>
      <Card>
        <form onSubmit={run} className="grid gap-3 sm:grid-cols-3">
          {crops.map((c, i) => <Field key={i} label={`Crop ${i + 1}${i === 2 ? ' (optional)' : ''}`}><input className="field" value={c} required={i < 2} onChange={e => setCrops(crops.map((x, j) => j === i ? e.target.value : x))} /></Field>)}
          <Button type="submit" loading={busy} className="sm:col-span-3"><GitCompare className="size-4" /> Compare Crops</Button>
        </form>
      </Card>
      {busy && <Skeleton lines={7} />}
      {result && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {result.crops.map((c: any) => (
              <Card key={c.crop}><Sprout className="size-8 text-emerald-600" /><h3 className="mt-2 text-lg font-extrabold capitalize">{c.crop}</h3>
                <p className="text-sm">{c.found ? `${Object.values(c.values).filter(Boolean).length} of ${Object.keys(result.fields).length} details found` : 'Not found in your PDFs'}</p></Card>
            ))}
          </div>
          <Card className="!p-0 sm:!p-4">
            {/* table on wide screens, stacked cards on phones so nothing scrolls sideways */}
            <table className="hidden w-full table-fixed border-collapse text-sm md:table">
              <thead><tr><th className="w-40 p-3 text-left">Detail</th>{result.crops.map((c: any) => <th key={c.crop} className="p-3 text-left capitalize">{c.crop}</th>)}</tr></thead>
              <tbody>{Object.entries(result.fields).map(([k, label]) => (
                <tr key={k} className="border-t border-emerald-900/15 align-top dark:border-white/10"><th className="p-3 text-left">{label as string}</th>
                  {result.crops.map((c: any) => <td key={c.crop} className="break-words p-3">{c.values[k] ? <>{c.values[k].value}<Sources list={[c.values[k]]} /></> : na}</td>)}</tr>
              ))}</tbody>
            </table>
            <div className="space-y-4 p-4 md:hidden">{Object.entries(result.fields).map(([k, label]) => (
              <div key={k}><h3 className="font-bold">{label as string}</h3>{result.crops.map((c: any) => <div key={c.crop} className="mt-1 rounded-xl bg-emerald-800/10 p-2 text-sm"><b className="capitalize">{c.crop}: </b>{c.values[k] ? <>{c.values[k].value}<Sources list={[c.values[k]]} /></> : na}</div>)}</div>
            ))}</div>
          </Card>
          {timed.length > 0 && (
            <Card><Title icon={Timer}>Growing duration (days, from your PDFs)</Title>
              {timed.map((c: any) => (
                <div key={c.crop} className="mb-3"><div className="flex justify-between text-sm font-semibold"><span className="capitalize">{c.crop}</span><span>{c.duration_days[0] === c.duration_days[1] ? c.duration_days[0] : c.duration_days.join('–')}</span></div>
                  <div className="h-3 rounded-full bg-emerald-900/10 dark:bg-white/10"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${c.duration_days[1] / max * 100}%` }} /></div></div>
              ))}
            </Card>
          )}
          {result.recommendation
            ? <Card><Title icon={UserRound}>For your farm</Title><div className="prose-agri"><Markdown>{result.recommendation}</Markdown></div></Card>
            : <Warning>Save your <a className="underline" href="/memory">farm profile</a> to get a recommendation for your land.</Warning>}
        </>
      )}
    </>
  )
}
