import { NextResponse } from "next/server"
import { getPublicCatalog } from "@/lib/catalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const categories = await getPublicCatalog()
  return NextResponse.json({ categories })
}
