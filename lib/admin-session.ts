import { createHmac, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"

const COOKIE = "karbone_admin"
const WEEK = 60 * 60 * 24 * 7

function secret(): string {
  const value = process.env.ADMIN_SECRET
  if (!value) throw new Error("ADMIN_SECRET manquant dans .env.local.")
  return value
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url")
}

export function createSessionToken(): string {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + WEEK * 1000 })).toString("base64url")
  return `${payload}.${sign(payload)}`
}

export function readSession(request: Request): boolean {
  const header = request.headers.get("cookie") ?? ""
  const pair = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
  if (!pair) return false
  const token = decodeURIComponent(pair.slice(COOKIE.length + 1))
  const [payload, signature] = token.split(".")
  if (!payload || !signature) return false
  const expected = sign(payload)
  const left = Buffer.from(signature)
  const right = Buffer.from(expected)
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false
  try {
    const body = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp?: number }
    return typeof body.exp === "number" && body.exp > Date.now()
  } catch {
    return false
  }
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Non connecté." }, { status: 401 })
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  })
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export function passwordMatches(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) throw new Error("ADMIN_PASSWORD manquant dans .env.local.")
  const left = Buffer.from(password)
  const right = Buffer.from(expected)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}
