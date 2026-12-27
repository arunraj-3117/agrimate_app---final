import * as Dialog from '@radix-ui/react-dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { AlertTriangle, FileText, Loader2, Sprout, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import type { Source } from '../../lib/api'

export const cn = (...a: Parameters<typeof clsx>) => twMerge(clsx(a))

const button = cva('inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 cursor-pointer', {
  variants: {
    variant: {
      primary: 'bg-emerald-700 text-white shadow-md hover:bg-emerald-800',
      outline: 'border border-emerald-800/30 bg-white/60 hover:bg-white dark:bg-white/5 dark:border-emerald-100/20 dark:hover:bg-white/10',
      ghost: 'hover:bg-emerald-900/10 dark:hover:bg-white/10',
      danger: 'bg-red-700 text-white hover:bg-red-800',
    },
    size: { md: 'min-h-11 px-4 text-sm', sm: 'min-h-9 px-3 text-xs', icon: 'size-11 shrink-0' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
})

export function Button({ className, variant, size, loading, children, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button> & { loading?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || loading} className={cn(button({ variant, size }), className)}>
      {loading && <Loader2 className="size-4 animate-spin" />}{children}
    </button>
  )
}

export const Card = ({ className, children }: { className?: string; children: ReactNode }) =>
  <section className={cn('glass p-4 sm:p-6', className)}>{children}</section>

export const Title = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) =>
  <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Icon className="size-5 text-emerald-600" />{children}</h2>

export const Field = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) =>
  <label className={cn('block text-sm font-semibold', className)}><span className="mb-1 block">{label}</span>{children}</label>

export const Skeleton = ({ lines = 4 }: { lines?: number }) => (
  <Card><div className="animate-pulse space-y-3" aria-label="Loading">
    {Array.from({ length: lines }, (_, i) => <div key={i} className="h-4 rounded bg-emerald-900/15 dark:bg-white/10" style={{ width: `${95 - (i % 3) * 18}%` }} />)}
  </div></Card>
)

export const Empty = ({ icon: Icon = Sprout, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) => (
  <Card className="text-center">
    <Icon className="mx-auto mb-3 size-12 text-emerald-600" />
    <h3 className="font-bold">{title}</h3>
    <div className="mx-auto mt-1 max-w-md text-sm opacity-80">{children}</div>
  </Card>
)

export const Warning = ({ children, tone = 'amber' }: { children: ReactNode; tone?: 'amber' | 'red' }) => (
  <div role="alert" className={cn('flex gap-3 rounded-2xl border-2 p-4 text-sm font-medium backdrop-blur-md',
    tone === 'red' ? 'border-red-500 bg-red-50/95 text-red-900 dark:bg-red-950/90 dark:text-red-100'
      : 'border-amber-500 bg-amber-50/95 text-amber-950 dark:bg-amber-950/90 dark:text-amber-100')}>
    <AlertTriangle className="size-5 shrink-0" /><div className="min-w-0">{children}</div>
  </div>
)

export const Sources = ({ list }: { list: Source[] }) => !list?.length ? null : (
  <div className="mt-2 flex flex-wrap gap-1.5">
    {list.filter(s => s.filename).map(s => (
      <a key={s.filename + s.page} href={`/api/knowledge-base/files/${encodeURIComponent(s.filename)}#page=${s.page}`} target="_blank" rel="noreferrer"
        className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-700/10 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-700/20 dark:text-emerald-300">
        <FileText className="size-3 shrink-0" /><span className="truncate">{s.filename}</span><span className="shrink-0">· p.{s.page}</span>
      </a>
    ))}
  </div>
)

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={o => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        <Dialog.Content aria-describedby={undefined} className="glass fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-6 text-stone-800 !bg-white dark:text-stone-100 dark:!bg-[#12261c]">
          <Dialog.Title className="mb-4 text-lg font-bold">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
