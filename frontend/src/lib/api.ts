export class ApiError extends Error {}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init
  if (json !== undefined) {
    rest.body = JSON.stringify(json)
    rest.headers = { 'Content-Type': 'application/json' }
    rest.method ??= 'POST'
  }
  let res: Response
  try {
    res = await fetch(`/api${path}`, rest)
  } catch {
    throw new ApiError('Cannot reach the AgriMate server. Is the backend running?')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const d = data?.detail
    throw new ApiError(
      typeof d === 'string' ? d
        : Array.isArray(d) ? d.map((e: any) => `${String(e.loc.at(-1)).replace(/_/g, ' ')}: ${e.msg}`).join('; ')
        : `Server error (${res.status}). Is the backend running?`,
    )
  }
  return data as T
}

export type Source = { filename: string; page: number }
