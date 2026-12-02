import { NextResponse } from "next/server"
import { createSessionToken, passwordMatches, setSessionCookie } from "@/lib/admin-session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  let password = ""
  try {
    const body = (await request.json()) as { password?: string }
    password = body.password ?? ""
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 })
  }
  try {
    if (!passwordMatches(password)) {
      return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 401 })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connexion impossible."
    return NextResponse.json({ error: message }, { status: 500 })
  }
  const response = NextResponse.json({ ok: true })
  setSessionCookie(response, createSessionToken())
  return response
}
