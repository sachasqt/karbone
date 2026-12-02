import { randomBytes } from "node:crypto"
import { hasCategory, isHttpsUrl } from "@/lib/catalog"
import { clearDraftAssets, readDraftAsset, writeDraftAsset } from "@/lib/github-release"

export type Draft = {
  id: string
  categoryId: string
  title: string
  folderUrl: string
  createdAt: string
}

type StoredDraft = Partial<Draft> & { videoUrl?: string }

function asDraft(item: StoredDraft): Draft | null {
  const folderUrl = (item.folderUrl || item.videoUrl || "").trim()
  if (!item.id || !item.categoryId || !item.title || !folderUrl) return null
  return {
    id: item.id,
    categoryId: item.categoryId,
    title: item.title,
    folderUrl,
    createdAt: item.createdAt || new Date(0).toISOString(),
  }
}

async function readDrafts(): Promise<Draft[]> {
  const raw = await readDraftAsset()
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as { drafts?: StoredDraft[] }
    if (!Array.isArray(parsed.drafts)) return []
    return parsed.drafts.flatMap((item) => {
      const draft = asDraft(item)
      return draft ? [draft] : []
    })
  } catch {
    return []
  }
}

async function saveDrafts(drafts: Draft[]): Promise<void> {
  if (drafts.length === 0) {
    await clearDraftAssets()
    return
  }
  await writeDraftAsset(JSON.stringify({ drafts }))
}

export function listDrafts(): Promise<Draft[]> {
  return readDrafts()
}

type NewDraft = {
  categoryId: string
  title: string
  folderUrl: string
}

export async function addDraft(input: NewDraft): Promise<Draft> {
  if (!(await hasCategory(input.categoryId))) throw new Error("Choisis une catégorie.")
  const title = input.title.trim()
  if (!title) throw new Error("Le nom du film est obligatoire.")
  const folderUrl = input.folderUrl.trim()
  if (!isHttpsUrl(folderUrl)) throw new Error("Le lien du dossier doit commencer par https://.")
  const draft: Draft = {
    id: randomBytes(4).toString("hex"),
    categoryId: input.categoryId,
    title: title.slice(0, 120),
    folderUrl,
    createdAt: new Date().toISOString(),
  }
  const drafts = await readDrafts()
  drafts.push(draft)
  await saveDrafts(drafts)
  return draft
}

export async function removeDraft(id: string): Promise<void> {
  const drafts = await readDrafts()
  const next = drafts.filter((draft) => draft.id !== id)
  if (next.length === drafts.length) throw new Error("Brouillon introuvable.")
  await saveDrafts(next)
}

