import { randomBytes } from "node:crypto"
import { hasCategory, isHttpsUrl } from "@/lib/catalog"
import {
  clearDraftAssets,
  deleteReleaseAsset,
  readDraftAsset,
  uploadDraftPoster,
  writeDraftAsset,
} from "@/lib/github-release"

export type Draft = {
  id: string
  categoryId: string
  title: string
  folderUrl: string
  poster: string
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
    poster: (item.poster || "").trim(),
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

async function posterFromFile(file: File | null | undefined): Promise<string> {
  if (!(file instanceof File) || file.size <= 0) return ""
  return uploadDraftPoster(file)
}

type NewDraft = {
  categoryId: string
  title: string
  folderUrl: string
  posterFile?: File | null
}

export async function addDraft(input: NewDraft): Promise<Draft> {
  if (!(await hasCategory(input.categoryId))) throw new Error("Choisis une catégorie.")
  const title = input.title.trim()
  if (!title) throw new Error("Le nom du film est obligatoire.")
  const folderUrl = input.folderUrl.trim()
  if (!isHttpsUrl(folderUrl)) throw new Error("Le lien doit commencer par https://.")
  const poster = await posterFromFile(input.posterFile)
  const draft: Draft = {
    id: randomBytes(4).toString("hex"),
    categoryId: input.categoryId,
    title: title.slice(0, 120),
    folderUrl,
    poster,
    createdAt: new Date().toISOString(),
  }
  const drafts = await readDrafts()
  drafts.push(draft)
  await saveDrafts(drafts)
  return draft
}

type DraftUpdate = {
  title: string
  folderUrl: string
  posterFile?: File | null
}

export async function updateDraft(id: string, input: DraftUpdate): Promise<Draft> {
  const drafts = await readDrafts()
  const index = drafts.findIndex((draft) => draft.id === id)
  if (index < 0) throw new Error("Brouillon introuvable.")
  const title = input.title.trim()
  if (!title) throw new Error("Le nom du film est obligatoire.")
  const folderUrl = input.folderUrl.trim()
  if (!isHttpsUrl(folderUrl)) throw new Error("Le lien doit commencer par https://.")
  const previous = drafts[index]
  let poster = previous.poster
  const hasNewPoster = input.posterFile instanceof File && input.posterFile.size > 0
  if (hasNewPoster) {
    poster = await posterFromFile(input.posterFile)
    if (previous.poster && previous.poster !== poster) {
      await deleteReleaseAsset(previous.poster).catch(() => undefined)
    }
  }
  const next: Draft = {
    ...previous,
    title: title.slice(0, 120),
    folderUrl,
    poster,
  }
  drafts[index] = next
  await saveDrafts(drafts)
  return next
}

export async function removeDraft(id: string): Promise<void> {
  const drafts = await readDrafts()
  const target = drafts.find((draft) => draft.id === id)
  if (!target) throw new Error("Brouillon introuvable.")
  const next = drafts.filter((draft) => draft.id !== id)
  await saveDrafts(next)
  if (target.poster) await deleteReleaseAsset(target.poster).catch(() => undefined)
}
