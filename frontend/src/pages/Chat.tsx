import { motion } from 'framer-motion'
import { Bot, CalendarDays, Camera, Copy, GitCompare, Leaf, Mic, NotebookPen, RefreshCw, Send, ShieldCheck, Sprout, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { Link, useSearchParams } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import { Button, Sources, cn } from '../components/ui'
import { api, type Source } from '../lib/api'
import { store, stored, useApp } from '../lib/app'

type Msg = { role: 'user' | 'assistant'; content: string; external?: string | null; mode?: string; sources?: Source[] }
// Show only the reply itself, including for older saved chats that carried source labels.
const plain = (m: Msg) => [m.mode === 'external' && m.external ? '' : m.content, m.external].filter(Boolean).join('\n\n')
  .replace(/^.*🌐.*(External AI|AI general).*\n?/gm, '')
  .replace(/\*\*(Not in your PDFs|PDF-களில் இல்லாதது):\*\*/g, '').trim()
const Md = ({ children }: { children: string }) => <div className="prose-agri break-words"><Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown></div>

export default function Chat() {
  const { t, lang, toast } = useApp()
  const [params, setParams] = useSearchParams()
  const chatId = params.get('c')
  const [messages, setMessages] = useState<Msg[]>([])
  const [loading, setLoading] = useState(false)
  const [text, setText] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState<number | null>(null)
  const current = useRef<string | null>(null)                    // chat on screen
  const pending = useRef<{ id: string; messages: Msg[] } | null>(null) // chat still being answered
  const abort = useRef<AbortController | null>(null)
  const recorder = useRef<any>(null)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const busy = !!chatId && busyId === chatId

  useEffect(() => () => { speechSynthesis?.cancel(); recorder.current?.abort?.() }, [])

  // open the chat named in the address bar
  useEffect(() => {
    if (current.current === chatId && chatId) return
    current.current = chatId
    speechSynthesis?.cancel(); setSpeaking(null)
    if (!chatId) { setMessages([]); setLoading(false); input.current?.focus(); return }
    if (pending.current?.id === chatId) { setMessages(pending.current.messages); return }
    setMessages([]); setLoading(true)
    api<Msg[]>(`/chat/${chatId}`)
      .then(m => current.current === chatId && setMessages(m))
      .catch(e => toast(e.message, false))
      .finally(() => current.current === chatId && setLoading(false))
  }, [chatId])

  useEffect(() => {
    const focus = () => { setText(''); requestAnimationFrame(() => input.current?.focus()) }
    window.addEventListener('new-chat', focus)
    return () => window.removeEventListener('new-chat', focus)
  }, [])
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: 'end' }) }, [messages])
  useEffect(() => { // the box grows with the text
    const el = input.current
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 160)}px` }
  }, [text])

  async function ask(question: string, regenerate = false) {
    question = question.trim()
    if (!question) return
    if (busyId) return toast('Please wait for the current answer to finish.', false)
    const id = chatId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
    const before = messages
    const base: Msg[] = regenerate ? before.slice(0, -1) : [...before, { role: 'user', content: question }]
    const show = (list: Msg[]) => {
      pending.current = { id, messages: list }
      if (current.current === id) setMessages(list)
    }
    current.current = id
    setBusyId(id); setText(''); show(base)
    if (!chatId) setParams({ c: id })
    abort.current = new AbortController()
    let answer = ''
    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.current.signal,
        body: JSON.stringify({ message: question, conversation_id: id, language: lang, regenerate }),
      })
      if (!res.ok || !res.body) throw new Error(`Server error (${res.status}). Is the backend running?`)
      const reader = res.body.getReader(), decoder = new TextDecoder()
      let buffer = '', finished = false
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()!
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line)
          if (event.error) throw new Error(event.error)
          if (event.delta) { answer += event.delta; show([...base, { role: 'assistant', content: answer }]) }
          if (event.done) {
            finished = true
            show([...base, { role: 'assistant', ...event.done, content: event.done.answer }])
            window.dispatchEvent(new Event('chats-changed'))
          }
        }
      }
      if (!finished) throw new Error('The answer was cut off. Please try again.')
    } catch (e: any) {
      if (e.name === 'AbortError') show([...base, { role: 'assistant', content: answer || '_Stopped._' }])
      else {
        show(before); toast(e.message, false)
        if (!regenerate && current.current === id) setText(question)
      }
    } finally {
      pending.current = null; setBusyId(null)
    }
  }

  // Browser speech recognition where available; otherwise record and let the server transcribe.
  async function mic() {
    if (listening) { recorder.current?.stop(); return }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (SR) {
      const rec = new SR()
      rec.lang = lang === 'ta' ? 'ta-IN' : 'en-IN'
      rec.onresult = (e: any) => setText(e.results[0][0].transcript)
      rec.onerror = (e: any) => e.error !== 'aborted' && toast(e.error === 'not-allowed' ? 'Microphone permission was denied.' : `Voice input failed: ${e.error}`, false)
      rec.onend = () => setListening(false)
      recorder.current = rec; rec.start(); setListening(true)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      const parts: Blob[] = []
      rec.ondataavailable = e => parts.push(e.data)
      rec.onstop = async () => {
        stream.getTracks().forEach(x => x.stop()); setListening(false)
        const form = new FormData()
        form.append('audio', new Blob(parts, { type: rec.mimeType }), 'voice'); form.append('language', lang)
        try { setText((await api('/voice', { method: 'POST', body: form })).text) } catch (e: any) { toast(e.message, false) }
      }
      recorder.current = rec; rec.start(); setListening(true)
    } catch { toast('Microphone is not available.', false) }
  }

  function speak(i: number, content: string) {
    if (!('speechSynthesis' in window)) return toast('This browser cannot read text aloud.', false)
    speechSynthesis.cancel()
    if (speaking === i) return setSpeaking(null)
    const u = new SpeechSynthesisUtterance(content.replace(/[#*_>|`\p{Extended_Pictographic}-]/gu, ' '))
    u.lang = /[\u0B80-\u0BFF]/.test(content) ? 'ta-IN' : 'en-IN'
    const voice = speechSynthesis.getVoices().find(v => v.lang.startsWith(u.lang.slice(0, 2)))
    if (voice) u.voice = voice
    else if (u.lang === 'ta-IN') toast('No Tamil voice is installed on this device.', false)
    u.onend = u.onerror = () => setSpeaking(null)
    setSpeaking(i); speechSynthesis.speak(u)
  }

  const actions = [
    { label: 'Identify Plant Problems', icon: Camera, to: '/plant' }, { label: 'Compare Crops', icon: GitCompare, to: '/compare' },
    { label: 'Create Crop Schedule', icon: CalendarDays, to: '/scheduler' }, { label: 'Check Pesticide Safety', icon: ShieldCheck, to: '/safety' },
    { label: 'View Farming Diary', icon: NotebookPen, to: '/diary' }, { label: 'Ask AgriMate AI', icon: Bot },
  ]
  const started = messages.length > 0 || loading

  const composer = (
    <form onSubmit={e => { e.preventDefault(); ask(text) }} className="flex w-full items-end gap-1 rounded-[28px] border border-emerald-900/15 bg-white py-1.5 pl-5 pr-1.5 shadow-xl focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-500/20 dark:border-white/15 dark:bg-[#14281d]">
      <textarea ref={input} rows={1} value={text} onChange={e => setText(e.target.value)} maxLength={2000} aria-label="Your question"
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text) } }}
        placeholder={listening ? 'Listening…' : t('Type your question here...')} className="min-h-11 min-w-0 flex-1 resize-none self-center bg-transparent py-2.5 text-base outline-none" />
      <Button variant="ghost" size="icon" className={cn('!rounded-full', listening && 'animate-pulse !bg-red-600 !text-white')} aria-label={listening ? 'Stop recording' : 'Speak your question'} onClick={mic}>
        {listening ? <Square className="size-5" /> : <Mic className="size-5" />}
      </Button>
      {busy
        ? <Button size="icon" className="!rounded-full" aria-label="Stop answering" onClick={() => abort.current?.abort()}><Square className="size-4 fill-current" /></Button>
        : <Button type="submit" size="icon" className="!rounded-full" aria-label="Send" disabled={!text.trim()}><Send className="size-5" /></Button>}
    </form>
  )

  if (!started) return (
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] max-w-3xl flex-col items-center justify-center gap-5 text-center">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4 rounded-3xl bg-white/70 px-4 py-3 backdrop-blur-md dark:bg-black/55 sm:px-7">
        <Leaf className="hidden size-16 shrink-0 text-emerald-700 dark:text-emerald-400 sm:block" />
        <div className="sm:border-l-2 sm:border-emerald-700 sm:pl-5">
          <h1 className="text-3xl font-extrabold text-emerald-900 dark:text-white sm:text-4xl">{t('Smart Agriculture Assistant')}</h1>
          <p className="mt-1 text-lg font-semibold italic text-emerald-800 dark:text-emerald-300 sm:text-xl">{t('Grow Smart. Farm Better.')}</p>
        </div>
      </motion.div>
      {composer}
      <p className="glass flex items-center gap-2 px-5 py-2.5 text-sm font-bold italic text-emerald-900 dark:text-emerald-100">
        <Sprout className="size-5 shrink-0 text-emerald-600" />“Healthy Soil, Happy Plants, A Prosperous Farmer.”
      </p>
      <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
        {actions.map(a => {
          const body = <><a.icon className="size-6 text-emerald-600" /><span className="text-sm font-bold">{t(a.label)}</span></>
          const cls = 'glass flex min-h-20 cursor-pointer flex-col items-start justify-between gap-2 p-3.5 text-left transition hover:-translate-y-1 hover:shadow-xl'
          return a.to ? <Link key={a.label} to={a.to} className={cls}>{body}</Link>
            : <button key={a.label} className={cls} onClick={() => input.current?.focus()}>{body}</button>
        })}
      </div>
    </div>
  )

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] max-w-3xl flex-col">
      <div className="flex-1 space-y-5 pb-4">
        {loading && <div className="glass h-28 animate-pulse" aria-label="Loading chat" />}
        {messages.map((m, i) => m.role === 'user' ? (
          <div key={i} className="flex justify-end">
            <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-md bg-emerald-700 px-4 py-2.5 text-white shadow-md">{m.content}</p>
          </div>
        ) : (
          <div key={i} className="flex gap-3">
            <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-emerald-700 text-white shadow-md sm:grid"><Leaf className="size-5" /></span>
            <div className="min-w-0 flex-1 rounded-2xl bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md dark:bg-[#11241a]/95">
              <Md>{plain(m)}</Md>
              <Sources list={m.sources ?? []} />
              {!(busy && i === messages.length - 1) && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {(() => { const full = plain(m); return <>
                    <Button variant="ghost" size="sm" onClick={() => navigator.clipboard.writeText(full).then(() => toast('Answer copied'), () => toast('Copy is blocked by the browser.', false))}><Copy className="size-4" /> Copy</Button>
                    <Button variant="ghost" size="sm" onClick={() => speak(i, full)}>{speaking === i ? <Square className="size-4" /> : <Volume2 className="size-4" />} {speaking === i ? 'Stop' : 'Listen'}</Button>
                  </> })()}
                  {i === messages.length - 1 && messages[i - 1] && <Button variant="ghost" size="sm" disabled={!!busyId} onClick={() => ask(messages[i - 1].content, true)}><RefreshCw className="size-4" /> Regenerate</Button>}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && messages.at(-1)?.role === 'user' && (
          <div className="flex w-fit gap-1.5 rounded-2xl bg-white px-4 py-4 shadow-lg sm:ml-12 dark:bg-[#11241a]" aria-label="AgriMate is typing">
            {[0, 1, 2].map(i => <span key={i} className="size-2 animate-bounce rounded-full bg-emerald-600" style={{ animationDelay: `${i * .15}s` }} />)}
          </div>
        )}
        <div ref={end} className="scroll-mb-32" />
      </div>
      <div className="sticky bottom-0 z-20 -mx-1 px-1 pb-3 pt-2">
        {composer}
        <p className="mx-auto mt-1.5 w-fit rounded-full bg-black/55 px-3 py-0.5 text-center text-[11px] text-white">AgriMate AI can make mistakes. Check important farming advice with an expert.</p>
      </div>
    </div>
  )
}