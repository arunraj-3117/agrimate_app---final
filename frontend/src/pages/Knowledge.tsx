import { CheckCircle2, Database, ExternalLink, FileText, Layers, RefreshCw, Trash2, Upload, XCircle, ScrollText, Activity, Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Card, Empty, Modal, Skeleton, Title, Warning } from '../components/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

export default function Knowledge() {
  const { toast } = useApp()
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [trusted, setTrusted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState('')
  const file = useRef<HTMLInputElement>(null)

  const load = () => api('/knowledge-base/status').then(d => { setData(d); setError('') }).catch(e => setError(e.message))
  useEffect(() => { load() }, [])
  const running = data?.job.state === 'running'
  useEffect(() => { if (!running) return; const id = setInterval(load, 1000); return () => clearInterval(id) }, [running])

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true)
    try { await fn(); toast(done); await load() } catch (e: any) { toast(e.message, false) } finally { setBusy(false) }
  }
  async function upload(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      const form = new FormData(); form.append('file', f); form.append('trusted', String(trusted))
      await act(() => api('/knowledge-base/upload', { method: 'POST', body: form }), `${f.name} uploaded`)
    }
    if (file.current) file.current.value = ''
  }

  if (error) return <Warning tone="red">{error} <button className="underline" onClick={load}>Retry</button></Warning>
  if (!data) return <Skeleton />
  const stats = [
    ['PDF files', data.total_files, FileText], ['Pages processed', data.total_pages, ScrollText], ['Indexed chunks', data.total_chunks, Layers],
    ['Status', running ? 'Indexing…' : data.status, Activity], ['Last indexed', data.last_indexed ? new Date(data.last_indexed).toLocaleString() : 'Never', Clock],
  ] as const

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map(([label, value, Icon], i) => (
          <Card key={label} className={i === 4 ? 'col-span-2 lg:col-span-1' : ''}>
            <Icon className="size-6 text-emerald-600" />
            <p className="mt-2 text-xs font-semibold opacity-70">{label}</p>
            <p className={i < 3 ? 'text-2xl font-extrabold' : 'font-bold'}>{value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <Title icon={Upload}>Add your crop PDFs</Title>
        <label className="mb-3 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-emerald-700" checked={trusted} onChange={e => setTrusted(e.target.checked)} />
          <span><b>This is an official pesticide label or government source.</b> Only these files can show pesticide information as verified.</span>
        </label>
        <input ref={file} type="file" accept="application/pdf" multiple hidden onChange={e => upload(e.target.files)} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => file.current?.click()} loading={busy}><Upload className="size-4" /> Upload PDF</Button>
          <Button variant="outline" disabled={running || !data.total_files} onClick={() => act(() => api('/knowledge-base/build', { method: 'POST' }), 'Indexing started')}><Database className="size-4" /> Build Knowledge Base</Button>
          <Button variant="outline" disabled={running || !data.total_files} onClick={() => act(() => api('/knowledge-base/build?rebuild=true', { method: 'POST' }), 'Rebuild started')}><RefreshCw className="size-4" /> Rebuild</Button>
        </div>
        {data.job.state !== 'idle' && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between gap-2 text-sm font-semibold"><span>{data.job.message}</span><span>{data.job.progress}%</span></div>
            <div role="progressbar" aria-valuenow={data.job.progress} className="h-3 overflow-hidden rounded-full bg-emerald-900/15 dark:bg-white/10">
              <div className={`h-full transition-all ${data.job.state === 'failed' ? 'bg-red-600' : 'bg-emerald-600'}`} style={{ width: `${data.job.progress}%` }} />
            </div>
          </div>
        )}
      </Card>

      {!data.documents.length ? <Empty icon={FileText} title="No PDFs yet">Upload your two agriculture PDFs, then press Build Knowledge Base.</Empty> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.documents.map((d: any) => (
            <Card key={d.filename}>
              <div className="flex items-start gap-3">
                <FileText className="size-8 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-bold">{d.filename}</h3>
                  <p className="text-sm opacity-75">{(d.size / 1048576).toFixed(1)} MB · {d.pages} pages · {d.chunks} chunks{d.trusted && ' · official source'}</p>
                </div>
                <span className={`flex shrink-0 items-center gap-1 text-sm font-bold ${d.status === 'failed' ? 'text-red-600' : d.status === 'indexed' ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {d.status === 'failed' ? <XCircle className="size-4" /> : d.status === 'indexed' && <CheckCircle2 className="size-4" />}{d.status}
                </span>
              </div>
              {d.error && <p className="mt-2 text-sm text-red-600">{d.error}</p>}
              {d.empty_pages > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{d.empty_pages} page(s) had no selectable text.</p>}
              {d.crops.length > 0 && <p className="mt-2 text-sm"><b>Crops found in headings:</b> {d.crops.join(', ')}</p>}
              <div className="mt-3 flex gap-2">
                <a href={`/api/knowledge-base/files/${encodeURIComponent(d.filename)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 text-xs font-semibold hover:bg-emerald-900/10"><ExternalLink className="size-4" /> View</a>
                <Button variant="ghost" size="sm" disabled={running} onClick={() => setRemove(d.filename)}><Trash2 className="size-4" /> Remove</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!remove} onClose={() => setRemove('')} title="Remove this PDF?">
        <p className="mb-4 break-words text-sm">{remove} and its indexed text will be deleted.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemove('')}>Keep</Button>
          <Button variant="danger" onClick={() => { const n = remove; setRemove(''); act(() => api(`/knowledge-base/files/${encodeURIComponent(n)}`, { method: 'DELETE' }), 'PDF removed') }}>Remove</Button></div>
      </Modal>
    </>
  )
}
