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
  let body: { categoryId?: string; title?: string; folderUrl?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }
  const categoryId = String(body.categoryId ?? "")
  if (!isSafeId(categoryId)) return NextResponse.json({ error: "Choisis une catégorie." }, { status: 400 })
  try {
    const draft = await addDraft({
      categoryId,
      title: String(body.title ?? ""),
      folderUrl: String(body.folderUrl ?? ""),
    })
    return NextResponse.json({ draft })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Brouillon impossible."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
