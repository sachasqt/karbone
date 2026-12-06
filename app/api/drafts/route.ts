import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { isSafeId } from "@/lib/catalog"
import { addDraft, listDrafts } from "@/lib/drafts"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  if (!readSession(request)) return unauthorized()
  try {
    const drafts = await listDrafts()
    return NextResponse.json({ drafts })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lecture impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function POST(request: Request) {
  if (!readSession(request)) return unauthorized()
  const form = await request.formData()
  const categoryId = String(form.get("categoryId") ?? "")
  if (!isSafeId(categoryId)) return NextResponse.json({ error: "Choisis une catégorie." }, { status: 400 })
  const poster = form.get("poster")
  try {
    const draft = await addDraft({
      categoryId,
      title: String(form.get("title") ?? ""),
      folderUrl: String(form.get("folderUrl") ?? ""),
      posterFile: poster instanceof File ? poster : null,
    })
    return NextResponse.json({ draft })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Brouillon impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
