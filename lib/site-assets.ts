export type SiteAssetKey = "logo" | "brand1" | "brand2" | "brand3" | "team"

export type SiteAssets = Record<SiteAssetKey, string>

export const DEFAULT_SITE_ASSETS: SiteAssets = {
  logo: "/karbone.png",
  brand1: "/img1.jpg",
  brand2: "/ysl.jpg",
  brand3: "/img3.jpg",
  team: "/equipe.jpeg",
}

export const SITE_ASSET_LABELS: Record<SiteAssetKey, string> = {
  logo: "Logo",
  brand1: "Marque — image 1",
  brand2: "Marque — image 2",
  brand3: "Marque — image 3",
  team: "Contact — équipe",
}

const SITE_ASSET_KEYS: SiteAssetKey[] = ["logo", "brand1", "brand2", "brand3", "team"]

export function isSiteAssetKey(value: string): value is SiteAssetKey {
  return SITE_ASSET_KEYS.includes(value as SiteAssetKey)
}

export function normalizeSiteAssets(value: Partial<SiteAssets> | undefined): SiteAssets {
  return {
    logo: value?.logo?.trim() || DEFAULT_SITE_ASSETS.logo,
    brand1: value?.brand1?.trim() || DEFAULT_SITE_ASSETS.brand1,
    brand2: value?.brand2?.trim() || DEFAULT_SITE_ASSETS.brand2,
    brand3: value?.brand3?.trim() || DEFAULT_SITE_ASSETS.brand3,
    team: value?.team?.trim() || DEFAULT_SITE_ASSETS.team,
  }
}
