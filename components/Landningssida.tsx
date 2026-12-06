'use client'

import { useEffect } from 'react'
import { noteraLandningssida } from '@/lib/landningssida'

/** Noterar besökets första sida (lib/landningssida.ts). Ligger i rotlayouten. */
export function Landningssida() {
  useEffect(() => {
    noteraLandningssida(window.location.pathname)
  }, [])
  return null
}
