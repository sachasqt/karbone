import { NextResponse } from "next/server"
import { readSession, unauthorized } from "@/lib/admin-session"
import { canWriteCatalog } from "@/lib/catalog-guard"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  if (!readSession(request)) return unauthorized()
  return NextResponse.json({ ok: true, catalogWritable: canWriteCatalog() })
}
