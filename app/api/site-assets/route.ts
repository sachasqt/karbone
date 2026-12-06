import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import {
  getSiteAssets,
  isSiteAssetKey,
  removeImage,
  saveImage,
  updateSiteAsset,
} from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const siteAssets = await getSiteAssets()
    return NextResponse.json({ siteAssets })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lecture impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  if (!readSession(request)) return unauthorized()
  const form = await request.formData()
  const key = String(form.get("key") ?? "")
  const image = form.get("image")
  if (!isSiteAssetKey(key)) {
    return NextResponse.json({ error: "Image vitrine invalide." }, { status: 400 })
  }
  if (!(image instanceof File) || image.size <= 0) {
    return NextResponse.json({ error: "Choisis une image (max 4 Mo)." }, { status: 400 })
  }
  let imagePath = ""
  try {
    imagePath = await saveImage(image, "poster")
    const siteAssets = await updateSiteAsset(key, imagePath)
    return NextResponse.json({ siteAssets })
  } catch (error) {
    if (imagePath) await removeImage(imagePath)
    const message = error instanceof Error ? error.message : "Mise à jour impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
