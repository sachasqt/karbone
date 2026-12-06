import { NextResponse } from "next/server"

/** Sur Vercel le filesystem est éphémère : le catalogue ne se modifie qu'en local. */
export function canWriteCatalog(): boolean {
  return process.env.VERCEL !== "1"
}

export function catalogWriteForbidden(): NextResponse {
  return NextResponse.json(
    { error: "Les modifications du catalogue se font uniquement en local." },
    { status: 403 }
  )
}
