import { NextResponse } from "next/server"

/** Upload vidéo fichier lourd : local seulement (limites Vercel). */
export function canUploadHeavyMedia(): boolean {
  return process.env.VERCEL !== "1"
}

export function heavyMediaForbidden(): NextResponse {
  return NextResponse.json(
    { error: "L’upload de fichier vidéo se fait uniquement en local. En prod, utilise un lien YouTube ou de release." },
    { status: 403 }
  )
}
