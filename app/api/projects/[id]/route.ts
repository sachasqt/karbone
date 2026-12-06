import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { canWriteCatalog, catalogWriteForbidden } from "@/lib/catalog-guard"
import { isSafeId, removeProject, videoToUnpublish } from "@/lib/catalog"
import { deleteReleaseAsset } from "@/lib/github-release"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  if (!canWriteCatalog()) return catalogWriteForbidden()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  try {
    const video = await videoToUnpublish(id)
    if (video) await deleteReleaseAsset(video)
    await removeProject(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Suppression impossible."
    const status = message === "Film introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
