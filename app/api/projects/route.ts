import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { canWriteCatalog, catalogWriteForbidden } from "@/lib/catalog-guard"
import { uploadReleaseAsset } from "@/lib/github-release"
import { addProject, isHttpsUrl, isSafeId, removeImage, saveImage } from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!readSession(request)) return unauthorized()
  if (!canWriteCatalog()) return catalogWriteForbidden()
  const form = await request.formData()
  const categoryId = String(form.get("categoryId") ?? "")
  const title = String(form.get("title") ?? "")
  const videoFile = form.get("video")
  const videoUrl = String(form.get("videoUrl") ?? "")
  const poster = form.get("poster")
  if (!isSafeId(categoryId)) {
    return NextResponse.json({ error: "Choisis une catégorie." }, { status: 400 })
  }
  let posterPath = ""
  try {
    let video = ""
    if (videoFile instanceof File && videoFile.size > 0) {
      video = await uploadReleaseAsset(videoFile)
    } else if (isHttpsUrl(videoUrl.trim())) {
      video = videoUrl.trim()
    } else {
      return NextResponse.json(
        { error: "Envoie un fichier, ou colle le lien https de la release." },
        { status: 400 }
      )
    }
    if (poster instanceof File && poster.size > 0) {
      posterPath = await saveImage(poster)
    }
    const project = await addProject({ categoryId, title, video, poster: posterPath })
    return NextResponse.json({ project })
  } catch (error) {
    if (posterPath) await removeImage(posterPath)
    const message = error instanceof Error ? error.message : "Ajout impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
