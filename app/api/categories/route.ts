import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { canWriteCatalog, catalogWriteForbidden } from "@/lib/catalog-guard"
import { addCategory, removeImage, saveImage } from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  if (!readSession(request)) return unauthorized()
  if (!canWriteCatalog()) return catalogWriteForbidden()
  const form = await request.formData()
  const title = String(form.get("title") ?? "")
  const cardText = String(form.get("cardText") ?? "")
  const slideTitle = String(form.get("slideTitle") ?? "")
  const description = String(form.get("description") ?? "")
  const image = form.get("image")
  if (!(image instanceof File) || image.size === 0) {
    return NextResponse.json({ error: "L’image de la catégorie est obligatoire." }, { status: 400 })
  }
  let imagePath = ""
  try {
    imagePath = await saveImage(image)
    const category = await addCategory({ title, cardText, slideTitle, description, image: imagePath })
    return NextResponse.json({ category })
  } catch (error) {
    if (imagePath) await removeImage(imagePath)
    const message = error instanceof Error ? error.message : "Création impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
