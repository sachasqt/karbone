import { readFileSync } from "node:fs"

const REPO = "sachasqt/karbone"
const TAG = "v1.0"
const MAX_BYTES = 250 * 1024 * 1024

const VIDEO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
}

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

// Aligné sur la limite body Vercel Functions (~4,5 Mo), avec marge pour le multipart.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024

function token(): string {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  const file = process.env.GITHUB_TOKEN_FILE
  if (file) {
    try {
      const value = readFileSync(file, "utf8").trim()
      if (value) return value
    } catch {
      // Le fichier indiqué n'est pas lisible.
    }
  }
  throw new Error("Le serveur local n'a pas de jeton GitHub. Colle le lien de la release en attendant.")
}

function assetName(file: File): string {
  const original = file.name.split(/[/\\]/).pop() ?? ""
  const extFromType = VIDEO_EXT[file.type]
  const extFromName = original.split(".").pop()?.toLowerCase()
  const ext = extFromType || (extFromName && ["mp4", "webm", "mov"].includes(extFromName) ? extFromName : "")
  if (!ext) throw new Error("Vidéo acceptée : mp4, webm ou mov.")
  const base = original
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
  const stamp = Date.now().toString(36)
  return `${base || "film"}-${stamp}.${ext}`
}

async function github(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token()}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.headers ?? {}),
    },
  })
}

type ReleaseFile = {
  id: number
  name: string
  created_at?: string
  browser_download_url?: string
}

const DRAFT_ASSET = /^karbone-drafts-[a-z0-9]+\.json$/
const CATALOG_ASSET = /^karbone-catalog-[a-z0-9]+\.json$/

// Les quatre films d'origine sont encore publiés sous l'ancien nom du dépôt.
const RELEASE_DOWNLOAD =
  /^https:\/\/github\.com\/(?:sachasqt|achassqt)\/karbone\/releases\/download\/v1\.0\/([^/?#]+)\/?$/i

export function releaseAssetName(url: string): string | null {
  const match = url.trim().match(RELEASE_DOWNLOAD)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return null
  }
}

async function loadRelease(): Promise<{ id: number; assets: ReleaseFile[] } | null> {
  const existing = await github(`/repos/${REPO}/releases/tags/${TAG}`)
  if (existing.status === 404) return null
  if (existing.status === 401 || existing.status === 403) throw new Error("Le jeton GitHub est refusé.")
  if (!existing.ok) throw new Error("Impossible de lire la release GitHub.")
  const body = (await existing.json()) as { id?: number; assets?: ReleaseFile[] }
  if (!body.id) throw new Error("Release GitHub introuvable.")
  return { id: body.id, assets: body.assets ?? [] }
}

async function releaseId(): Promise<number> {
  const existing = await loadRelease()
  if (existing) return existing.id
  const created = await github(`/repos/${REPO}/releases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tag_name: TAG,
      name: "Films",
      draft: false,
      prerelease: false,
    }),
  })
  if (created.status === 401) throw new Error("Le jeton GitHub est refusé.")
  if (!created.ok) throw new Error("Ce jeton ne peut pas publier sur sachasqt/karbone.")
  const body = (await created.json()) as { id?: number }
  if (!body.id) throw new Error("GitHub n'a pas créé la release.")
  return body.id
}

async function uploadReleaseFile(file: File, name: string): Promise<string> {
  const id = await releaseId()
  const response = await fetch(
    `https://uploads.github.com/repos/${REPO}/releases/${id}/assets?name=${encodeURIComponent(name)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token()}`,
        Accept: "application/vnd.github+json",
        "Content-Type": file.type || "application/octet-stream",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: file,
    }
  )
  if (response.status === 401) throw new Error("Le jeton GitHub est refusé.")
  if (!response.ok) throw new Error("GitHub n'a pas accepté le fichier.")
  const body = (await response.json()) as { browser_download_url?: string }
  if (!body.browser_download_url) throw new Error("GitHub n'a pas renvoyé le lien.")
  return body.browser_download_url
}

export async function uploadReleaseAsset(file: File): Promise<string> {
  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw new Error("Fichier trop lourd pour l'envoi depuis l'admin (250 Mo). Colle le lien de la release.")
  }
  return uploadReleaseFile(file, assetName(file))
}

/** Image catalogue / brouillon stockée sur la release (persistant en local et en prod). */
export async function uploadCatalogImage(file: File, kind: "poster" | "draft-poster" | "category" = "poster"): Promise<string> {
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error("L’image doit faire entre 1 octet et 4 Mo (limite Vercel).")
  }
  const extFromType = IMAGE_EXT[file.type]
  const nameExt = file.name.split(".").pop()?.toLowerCase()
  const extFromName = nameExt === "jpeg" ? "jpg" : nameExt
  const ext = extFromType || (extFromName && ["jpg", "png", "webp"].includes(extFromName) ? extFromName : "")
  if (!ext) throw new Error("Image acceptée : jpg, png ou webp.")
  const prefix =
    kind === "draft-poster" ? "karbone-draft-poster" : kind === "category" ? "karbone-category" : "karbone-poster"
  const name = `${prefix}-${Date.now().toString(36)}.${ext}`
  return uploadReleaseFile(file, name)
}

export async function uploadDraftPoster(file: File): Promise<string> {
  return uploadCatalogImage(file, "draft-poster")
}

async function uploadBytes(release: number, name: string, bytes: Uint8Array, contentType: string): Promise<void> {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const response = await fetch(
    `https://uploads.github.com/repos/${REPO}/releases/${release}/assets?name=${encodeURIComponent(name)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token()}`,
        Accept: "application/vnd.github+json",
        "Content-Type": contentType,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: new Blob([copy]),
    }
  )
  if (response.status === 401 || response.status === 403) throw new Error("Le jeton GitHub est refusé.")
  if (!response.ok) throw new Error("GitHub n'a pas accepté le fichier.")
}

async function readJsonAsset(pattern: RegExp, errorLabel: string): Promise<string | null> {
  const release = await loadRelease()
  if (!release) return null
  const files = release.assets
    .filter((asset) => pattern.test(asset.name) && asset.browser_download_url)
    .sort((left, right) => (right.created_at ?? "").localeCompare(left.created_at ?? ""))
  const latest = files[0]
  if (!latest?.browser_download_url) return null
  const response = await fetch(latest.browser_download_url, { cache: "no-store" })
  if (!response.ok) throw new Error(`Impossible de lire ${errorLabel}.`)
  return response.text()
}

export async function readDraftAsset(): Promise<string | null> {
  return readJsonAsset(DRAFT_ASSET, "les brouillons")
}

export async function readCatalogAsset(): Promise<string | null> {
  return readJsonAsset(CATALOG_ASSET, "le catalogue")
}

async function deleteAsset(id: number): Promise<void> {
  const response = await github(`/repos/${REPO}/releases/assets/${id}`, { method: "DELETE" })
  if (response.status === 404 || response.ok) return
  if (response.status === 401 || response.status === 403) throw new Error("Le jeton GitHub est refusé.")
  throw new Error("GitHub n'a pas supprimé le fichier.")
}

export async function clearDraftAssets(): Promise<void> {
  const release = await loadRelease()
  if (!release) return
  for (const asset of release.assets) {
    if (!DRAFT_ASSET.test(asset.name)) continue
    await deleteAsset(asset.id)
  }
}

async function writeJsonAsset(prefix: string, pattern: RegExp, json: string): Promise<void> {
  const release = await loadRelease()
  if (!release) throw new Error("Release GitHub introuvable.")
  const name = `${prefix}-${Date.now().toString(36)}.json`
  await uploadBytes(release.id, name, new TextEncoder().encode(json), "application/json")
  for (const asset of release.assets) {
    if (!pattern.test(asset.name)) continue
    await deleteAsset(asset.id)
  }
}

export async function writeDraftAsset(json: string): Promise<void> {
  await writeJsonAsset("karbone-drafts", DRAFT_ASSET, json)
}

export async function writeCatalogAsset(json: string): Promise<void> {
  await writeJsonAsset("karbone-catalog", CATALOG_ASSET, json)
}

export async function deleteReleaseAsset(url: string): Promise<void> {
  const name = releaseAssetName(url)
  if (!name) return
  const release = await loadRelease()
  if (!release) return
  const matches = release.assets.filter((asset) => asset.name === name)
  for (const asset of matches) await deleteAsset(asset.id)
}
