import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { canUploadHeavyMedia, heavyMediaForbidden } from "@/lib/catalog-guard"
import { isHttpsUrl, isSafeId, removeImage, removeProject, saveImage, updateProject, videoToUnpublish } from "@/lib/catalog"
import { deleteReleaseAsset, uploadReleaseAsset } from "@/lib/github-release"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  const form = await request.formData()
  const title = String(form.get("title") ?? "")
  const videoFile = form.get("video")
  const videoUrl = String(form.get("videoUrl") ?? "")
  const poster = form.get("poster")
  let posterPath: string | undefined
  try {
    let video = ""
    if (videoFile instanceof File && videoFile.size > 0) {
      if (!canUploadHeavyMedia()) return heavyMediaForbidden()
      video = await uploadReleaseAsset(videoFile)
    } else if (isHttpsUrl(videoUrl.trim())) {
      video = videoUrl.trim()
    } else {
      return NextResponse.json(
        { error: "Colle un lien YouTube / release, ou envoie un fichier (local)." },
        { status: 400 }
      )
    }
    if (poster instanceof File && poster.size > 0) {
      posterPath = await saveImage(poster, "poster")
    }
    const project = await updateProject(id, {
      title,
      video,
      ...(posterPath !== undefined ? { poster: posterPath } : {}),
    })
    return NextResponse.json({ project })
  } catch (error) {
    if (posterPath) await removeImage(posterPath)
    const message = error instanceof Error ? error.message : "Modification impossible."
    const status = message === "Film introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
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
