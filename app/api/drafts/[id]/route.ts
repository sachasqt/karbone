import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { isSafeId } from "@/lib/catalog"
import { removeDraft, updateDraft } from "@/lib/drafts"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  const form = await request.formData()
  const poster = form.get("poster")
  try {
    const draft = await updateDraft(id, {
      title: String(form.get("title") ?? ""),
      folderUrl: String(form.get("folderUrl") ?? ""),
      posterFile: poster instanceof File ? poster : null,
    })
    return NextResponse.json({ draft })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Modification impossible."
    const status = message === "Brouillon introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  try {
    await removeDraft(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Suppression impossible."
    const status = message === "Brouillon introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
