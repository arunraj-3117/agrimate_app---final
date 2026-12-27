import { Camera, ImagePlus, Leaf, ScanSearch } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import Markdown from 'react-markdown'
import { Button, Card, Field, Skeleton, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

export default function PlantImage() {
  const { toast, lang } = useApp()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (!file) return setUrl(''); const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])

  function pick(f?: File) {
    if (!f) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast('Choose a JPG, PNG or WebP photo.', false)
    if (f.size > 8 * 1048576) return toast('Photo must be under 8 MB.', false)
    setFile(f); setResult(null)
  }
  async function run(e: FormEvent) {
    e.preventDefault()
    if (!file) return toast('Upload a photo first.', false)
    setBusy(true); setResult(null)
    const form = new FormData(); form.append('image', file); form.append('question', question); form.append('language', lang)
    try { setResult(await api('/plant-image', { method: 'POST', body: form })) } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <Title icon={Camera}>Upload a plant photo</Title>
        <form onSubmit={run} className="space-y-3">
          <label onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files[0]) }}
            className="grid min-h-56 cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-emerald-600/60 bg-white/50 p-2 text-center focus-within:ring-2 focus-within:ring-emerald-500 dark:bg-white/5">
            {url ? <img src={url} alt="Your uploaded plant" className="max-h-80 rounded-xl object-contain" />
              : <span className="text-sm font-semibold"><ImagePlus className="mx-auto mb-2 size-10 text-emerald-600" />Tap to choose or drop a photo</span>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => pick(e.target.files?.[0])} />
          </label>
          <Field label="Your question (optional)"><textarea className="field" rows={3} maxLength={1000} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Why are the leaves turning yellow?" /></Field>
          <Button type="submit" loading={busy} disabled={!file}><ScanSearch className="size-4" /> Analyze photo</Button>
        </form>
      </Card>
      <div className="min-w-0 space-y-3">
        <Warning>Visual AI analysis is preliminary. A photo alone cannot confirm a disease. Please verify with an agriculture expert.</Warning>
        {busy && <Skeleton lines={6} />}
        {result && <Card><Title icon={Leaf}>Observations</Title><div className="prose-agri"><Markdown>{result.analysis}</Markdown></div><p className="mt-3 text-xs font-semibold opacity-70">{result.disclaimer}</p></Card>}
      </div>
    </div>
  )
}
