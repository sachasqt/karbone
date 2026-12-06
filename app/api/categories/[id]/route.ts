import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { isHttpsUrl, isSafeId, removeCategory, removeImage, saveImage, updateCategory, videosToUnpublish } from "@/lib/catalog"
import { deleteReleaseAsset } from "@/lib/github-release"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function isAllowedImageRef(value: string): boolean {
  if (value.startsWith("/") && !value.startsWith("//")) return true
  return isHttpsUrl(value)
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  const form = await request.formData()
  const title = String(form.get("title") ?? "")
  const cardText = String(form.get("cardText") ?? "")
  const slideTitle = String(form.get("slideTitle") ?? "")
  const description = String(form.get("description") ?? "")
  const imageUrl = String(form.get("imageUrl") ?? "").trim()
  const image = form.get("image")
  let imagePath = ""
  try {
    if (image instanceof File && image.size > 0) {
      imagePath = await saveImage(image, "category")
    } else if (imageUrl) {
      if (!isAllowedImageRef(imageUrl)) {
        return NextResponse.json({ error: "Image de catégorie invalide." }, { status: 400 })
      }
      imagePath = imageUrl
    }
    const category = await updateCategory(id, {
      title,
      cardText,
      slideTitle,
      description,
      image: imagePath || undefined,
    })
    return NextResponse.json({ category })
  } catch (error) {
    if (imagePath && image instanceof File && image.size > 0) await removeImage(imagePath)
    const message = error instanceof Error ? error.message : "Enregistrement impossible."
    const status = message === "Catégorie introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!readSession(request)) return unauthorized()
  const { id } = await context.params
  if (!isSafeId(id)) return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 })
  try {
    const videos = await videosToUnpublish(id)
    for (const video of videos) await deleteReleaseAsset(video)
    await removeCategory(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Suppression impossible."
    const status = message === "Catégorie introuvable." ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
