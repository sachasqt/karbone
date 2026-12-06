/** Détection des sources vidéo (YouTube, release GitHub, autre HTTPS). */

export type HttpsUrlKind = "youtube" | "github-release" | "other"

// Même motif que lib/github-release.ts, dupliqué pour rester utilisable côté client.
const RELEASE_DOWNLOAD =
  /^https:\/\/github\.com\/(?:sachasqt|achassqt)\/karbone\/releases\/download\/v1\.0\/([^/?#]+)\/?$/i

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"])

export function parseYoutubeId(url: string): string | null {
  const trimmed = url.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (!YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) return null
    const host = parsed.hostname.toLowerCase()
    if (host === "youtu.be" || host === "www.youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0] ?? ""
      return isYoutubeId(id) ? id : null
    }
    const path = parsed.pathname
    if (path === "/watch") {
      const id = parsed.searchParams.get("v") ?? ""
      return isYoutubeId(id) ? id : null
    }
    const embed = path.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)
    if (embed && isYoutubeId(embed[1])) return embed[1]
    return null
  } catch {
    return null
  }
}

function isYoutubeId(value: string): boolean {
  return /^[\w-]{11}$/.test(value)
}

export function youtubeEmbedUrl(id: string, autoplay = false): string {
  const params = new URLSearchParams({ rel: "0" })
  if (autoplay) params.set("autoplay", "1")
  return `https://www.youtube.com/embed/${id}?${params.toString()}`
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
}

export function isGithubReleaseUrl(url: string): boolean {
  return RELEASE_DOWNLOAD.test(url.trim())
}

export function classifyHttpsUrl(url: string): HttpsUrlKind {
  const trimmed = url.trim()
  if (!trimmed) return "other"
  if (parseYoutubeId(trimmed)) return "youtube"
  if (isGithubReleaseUrl(trimmed)) return "github-release"
  return "other"
}
