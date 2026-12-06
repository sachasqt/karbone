import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { isSafeId, moveProject } from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  let direction: "up" | "down" = "up"
  try {
    const body = (await request.json()) as { direction?: string }
    if (body.direction === "down") direction = "down"
    else if (body.direction !== "up") return NextResponse.json({ error: "Sens invalide." }, { status: 400 })
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }
  try {
    await moveProject(id, direction)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Déplacement impossible."
    const status = message === "Film introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
