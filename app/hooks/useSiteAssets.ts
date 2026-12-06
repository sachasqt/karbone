'use client'

import { useEffect, useState } from 'react'
import { DEFAULT_SITE_ASSETS, type SiteAssets } from '@/lib/site-assets'

export function useSiteAssets() {
  const [siteAssets, setSiteAssets] = useState<SiteAssets>(DEFAULT_SITE_ASSETS)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/site-assets', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Assets indisponibles.')
        return response.json() as Promise<{ siteAssets?: SiteAssets }>
      })
      .then((body) => {
        if (!cancelled && body.siteAssets) setSiteAssets({ ...DEFAULT_SITE_ASSETS, ...body.siteAssets })
      })
      .catch(() => {
        // Fallback sur les images publiques par défaut.
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { siteAssets, ready }
}
