import { randomBytes } from "node:crypto"
import { readFile, unlink } from "node:fs/promises"
import path from "node:path"
import {
  deleteReleaseAsset,
  readCatalogAsset,
  releaseAssetName,
  uploadCatalogImage,
  writeCatalogAsset,
} from "@/lib/github-release"
import {
  normalizeSiteAssets,
  type SiteAssetKey,
  type SiteAssets,
} from "@/lib/site-assets"

export type { SiteAssetKey, SiteAssets }
export {
  DEFAULT_SITE_ASSETS,
  isSiteAssetKey,
  SITE_ASSET_LABELS,
} from "@/lib/site-assets"

export type Category = {
  id: string
  title: string
  cardText: string
  slideTitle: string
  description: string
  image: string
}

export type Project = {
  id: string
  categoryId: string
  title: string
  video: string
  poster: string
}

export type Catalog = {
  categories: Category[]
  projects: Project[]
  siteAssets: SiteAssets
}

export type PublicCategory = Category & { projects: Project[] }

const FILE = path.join(process.cwd(), "data", "catalog.json")
const UPLOADS = path.join(process.cwd(), "public", "uploads")

let queue: Promise<unknown> = Promise.resolve()
let seedPromise: Promise<Catalog> | null = null

function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

function slugId(label: string): string {
  const base = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
  return `${base || "item"}-${randomBytes(2).toString("hex")}`
}

export function isSafeId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id)
}

export function hasCategory(id: string): Promise<boolean> {
  return locked(async () => {
    const data = await readCatalog()
    return data.categories.some((category) => category.id === id)
  })
}

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
}

function parseCatalog(raw: string): Catalog {
  const parsed = JSON.parse(raw) as Partial<Catalog>
  return {
    categories: Array.isArray(parsed.categories) ? parsed.categories : [],
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    siteAssets: normalizeSiteAssets(parsed.siteAssets),
  }
}

async function readSeedCatalog(): Promise<Catalog> {
  const raw = await readFile(FILE, "utf8")
  return parseCatalog(raw)
}

async function readCatalog(): Promise<Catalog> {
  const remote = await readCatalogAsset()
  if (remote) return parseCatalog(remote)
  // Migration unique : seed depuis le fichier repo vers la release GitHub.
  if (!seedPromise) {
    seedPromise = (async () => {
      const again = await readCatalogAsset()
      if (again) return parseCatalog(again)
      const seeded = await readSeedCatalog()
      await writeCatalogAsset(
        JSON.stringify(
          {
            categories: seeded.categories,
            projects: seeded.projects,
            siteAssets: seeded.siteAssets,
          },
          null,
          2
        )
      )
      return seeded
    })().finally(() => {
      seedPromise = null
    })
  }
  return seedPromise
}

async function writeCatalog(data: Catalog): Promise<void> {
  await writeCatalogAsset(
    JSON.stringify(
      {
        categories: data.categories,
        projects: data.projects,
        siteAssets: normalizeSiteAssets(data.siteAssets),
      },
      null,
      2
    )
  )
}

export async function getPublicCatalog(): Promise<PublicCategory[]> {
  const data = await readCatalog()
  return data.categories.map((category) => ({
    ...category,
    projects: data.projects.filter((project) => project.categoryId === category.id),
  }))
}

export async function getSiteAssets(): Promise<SiteAssets> {
  const data = await readCatalog()
  return data.siteAssets
}

export function updateSiteAsset(key: SiteAssetKey, imageUrl: string): Promise<SiteAssets> {
  return locked(async () => {
    const data = await readCatalog()
    const previous = data.siteAssets[key]
    data.siteAssets = { ...data.siteAssets, [key]: imageUrl }
    await writeCatalog(data)
    if (previous && previous !== imageUrl) {
      await removeManagedIfUnused(data, previous)
    }
    return data.siteAssets
  })
}

function managedFile(publicPath: string): string | null {
  if (!publicPath.startsWith("/uploads/")) return null
  const full = path.resolve(process.cwd(), "public", publicPath.slice(1))
  const root = path.resolve(UPLOADS)
  if (!full.startsWith(`${root}${path.sep}`)) return null
  return full
}

function imageStillUsed(data: Catalog, url: string): boolean {
  return (
    data.categories.some((category) => category.image === url) ||
    data.projects.some((project) => project.poster === url) ||
    Object.values(data.siteAssets).includes(url)
  )
}

async function removeManagedIfUnused(data: Catalog, publicPath: string): Promise<void> {
  if (!publicPath) return
  if (imageStillUsed(data, publicPath)) return
  if (publicPath.startsWith("/uploads/")) {
    const file = managedFile(publicPath)
    if (file) await unlink(file).catch(() => undefined)
    return
  }
  if (releaseAssetName(publicPath)) {
    await deleteReleaseAsset(publicPath).catch(() => undefined)
  }
}

export async function saveImage(file: File, kind: "poster" | "category" = "poster"): Promise<string> {
  return uploadCatalogImage(file, kind)
}

export async function removeImage(url: string): Promise<void> {
  if (!url) return
  if (url.startsWith("/uploads/")) {
    const file = managedFile(url)
    if (file) await unlink(file).catch(() => undefined)
    return
  }
  if (releaseAssetName(url)) await deleteReleaseAsset(url).catch(() => undefined)
}

type NewCategory = {
  title: string
  cardText: string
  slideTitle: string
  description: string
  image: string
}

export function addCategory(input: NewCategory): Promise<Category> {
  return locked(async () => {
    const data = await readCatalog()
    const category: Category = {
      id: slugId(input.title),
      title: input.title.trim(),
      cardText: input.cardText.trim(),
      slideTitle: (input.slideTitle.trim() || input.title.trim()).slice(0, 80),
      description: input.description.trim(),
      image: input.image,
    }
    if (!category.title || !category.cardText || !category.description) {
      throw new Error("Le nom, le texte de carte et la description sont obligatoires.")
    }
    data.categories.push(category)
    await writeCatalog(data)
    return category
  })
}

type CategoryUpdate = {
  title: string
  cardText: string
  slideTitle: string
  description: string
  image?: string
}

export function updateCategory(id: string, input: CategoryUpdate): Promise<Category> {
  return locked(async () => {
    const data = await readCatalog()
    const category = data.categories.find((item) => item.id === id)
    if (!category) throw new Error("Catégorie introuvable.")
    // L'identifiant ne change pas : les films restent rattachés à la catégorie.
    const previousImage = category.image
    const title = input.title.trim()
    category.title = title
    category.cardText = input.cardText.trim()
    category.slideTitle = (input.slideTitle.trim() || title).slice(0, 80)
    category.description = input.description.trim()
    if (input.image) category.image = input.image
    if (!category.title || !category.cardText || !category.description) {
      throw new Error("Le nom, le texte de carte et la description sont obligatoires.")
    }
    await writeCatalog(data)
    if (input.image && input.image !== previousImage) {
      await removeManagedIfUnused(data, previousImage)
    }
    return category
  })
}

export function videosToUnpublish(categoryId: string): Promise<string[]> {
  return locked(async () => {
    const data = await readCatalog()
    if (!data.categories.some((item) => item.id === categoryId)) {
      throw new Error("Catégorie introuvable.")
    }
    const removing = data.projects.filter((project) => project.categoryId === categoryId)
    const kept = data.projects.filter((project) => project.categoryId !== categoryId)
    const urls = new Set<string>()
    for (const project of removing) {
      if (kept.some((item) => item.video === project.video)) continue
      urls.add(project.video)
    }
    return [...urls]
  })
}

export function videoToUnpublish(projectId: string): Promise<string | null> {
  return locked(async () => {
    const data = await readCatalog()
    const project = data.projects.find((item) => item.id === projectId)
    if (!project) throw new Error("Film introuvable.")
    const shared = data.projects.some((item) => item.id !== projectId && item.video === project.video)
    return shared ? null : project.video
  })
}

export function moveCategory(id: string, direction: "up" | "down"): Promise<void> {
  return locked(async () => {
    const data = await readCatalog()
    const index = data.categories.findIndex((item) => item.id === id)
    if (index < 0) throw new Error("Catégorie introuvable.")
    const target = direction === "up" ? index - 1 : index + 1
    if (target < 0 || target >= data.categories.length) return
    const [category] = data.categories.splice(index, 1)
    data.categories.splice(target, 0, category)
    await writeCatalog(data)
  })
}

export function moveProject(id: string, direction: "up" | "down"): Promise<void> {
  return locked(async () => {
    const data = await readCatalog()
    const project = data.projects.find((item) => item.id === id)
    if (!project) throw new Error("Film introuvable.")
    const siblings = data.projects
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.categoryId === project.categoryId)
    const pos = siblings.findIndex(({ item }) => item.id === id)
    if (pos < 0) throw new Error("Film introuvable.")
    const targetPos = direction === "up" ? pos - 1 : pos + 1
    if (targetPos < 0 || targetPos >= siblings.length) return
    const from = siblings[pos].index
    const to = siblings[targetPos].index
    const swap = data.projects[from]
    data.projects[from] = data.projects[to]
    data.projects[to] = swap
    await writeCatalog(data)
  })
}

export function removeCategory(id: string): Promise<void> {
  return locked(async () => {
    const data = await readCatalog()
    const category = data.categories.find((item) => item.id === id)
    if (!category) throw new Error("Catégorie introuvable.")
    const removedProjects = data.projects.filter((project) => project.categoryId === id)
    data.categories = data.categories.filter((item) => item.id !== id)
    data.projects = data.projects.filter((project) => project.categoryId !== id)
    await writeCatalog(data)
    await removeManagedIfUnused(data, category.image)
    for (const project of removedProjects) {
      await removeManagedIfUnused(data, project.poster)
    }
  })
}

type NewProject = {
  categoryId: string
  title: string
  video: string
  poster: string
}

export function addProject(input: NewProject): Promise<Project> {
  return locked(async () => {
    const data = await readCatalog()
    if (!data.categories.some((category) => category.id === input.categoryId)) {
      throw new Error("Choisis une catégorie.")
    }
    const title = input.title.trim()
    if (!title) throw new Error("Le nom du film est obligatoire.")
    if (!isHttpsUrl(input.video.trim())) throw new Error("Le lien vidéo doit commencer par https://.")
    const project: Project = {
      id: slugId(title),
      categoryId: input.categoryId,
      title,
      video: input.video.trim(),
      poster: input.poster,
    }
    data.projects.push(project)
    await writeCatalog(data)
    return project
  })
}

type ProjectUpdate = {
  title: string
  video: string
  poster?: string
}

export function updateProject(id: string, input: ProjectUpdate): Promise<Project> {
  return locked(async () => {
    const data = await readCatalog()
    const project = data.projects.find((item) => item.id === id)
    if (!project) throw new Error("Film introuvable.")
    const title = input.title.trim()
    if (!title) throw new Error("Le nom du film est obligatoire.")
    if (!isHttpsUrl(input.video.trim())) throw new Error("Le lien vidéo doit commencer par https://.")
    const previousPoster = project.poster
    project.title = title
    project.video = input.video.trim()
    if (input.poster !== undefined) project.poster = input.poster
    await writeCatalog(data)
    if (input.poster !== undefined && input.poster !== previousPoster) {
      await removeManagedIfUnused(data, previousPoster)
    }
    return project
  })
}

export function removeProject(id: string): Promise<void> {
  return locked(async () => {
    const data = await readCatalog()
    const project = data.projects.find((item) => item.id === id)
    if (!project) throw new Error("Film introuvable.")
    data.projects = data.projects.filter((item) => item.id !== id)
    await writeCatalog(data)
    await removeManagedIfUnused(data, project.poster)
  })
}
