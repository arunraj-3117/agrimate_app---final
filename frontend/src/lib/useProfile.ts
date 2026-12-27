import { useEffect, useState } from 'react'
import { api } from './api'

/** Calls back once with the saved farm profile so forms can be pre-filled. */
export function useProfile(fill: (p: any) => void) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (done) return
    api('/farm-profile').then(r => { if (r.profile) fill(r.profile); setDone(true) }).catch(() => {})
  }, [])
}
