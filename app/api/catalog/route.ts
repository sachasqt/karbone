import { NextResponse } from "next/server"
import { getPublicCatalog, getSiteAssets } from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const [categories, siteAssets] = await Promise.all([getPublicCatalog(), getSiteAssets()])
  return NextResponse.json({ categories, siteAssets })
}
