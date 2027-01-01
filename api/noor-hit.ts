// ─────────────────────────────────────────────────────────────────────────────
// Noor — public visit counter (beacon target)
// ─────────────────────────────────────────────────────────────────────────────
// GET|POST /api/noor-hit?v=<random visitor id>
//
// Records one page load for today and refreshes a presence row so the widget
// can show "online now". Always answers 204: a broken counter must never
// affect a visitor's page load.
//
// No cookies, no IPs, no user agents, no paths. The visitor id is a random
// string the browser keeps in sessionStorage and drops when the tab closes.
// Needs the same env vars the main function already uses:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (see supabase-analytics.sql)
// ─────────────────────────────────────────────────────────────────────────────

type Req = {
  method?: string
  url?: string
  query?: Record<string, string | string[] | undefined>
}

type Res = {
  statusCode: number
  setHeader(name: string, value: string): void
  end(body?: string): void
}

function env(name: string): string | undefined {
  const v = (globalThis as any)?.process?.env?.[name]
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

async function supabaseRpc(fn: string, args: Record<string, unknown>): Promise<void> {
  const url = env('SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL') || env('VITE_PUBLIC_SUPABASE_URL')
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Supabase is not configured')
  if (!/^https:\/\//i.test(url)) throw new Error('SUPABASE_URL must start with https://')

  const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw new Error(`${fn} failed (${res.status})`)
}

function readVisitor(req: Req): string | null {
  const fromQuery = req.query?.v
  const raw = Array.isArray(fromQuery) ? fromQuery[0] : fromQuery
  const fromUrl = (() => {
    try {
      return new URL(req.url || '', 'https://noor.local').searchParams.get('v') || ''
    } catch {
      return ''
    }
  })()
  const v = (raw || fromUrl || '').toString().trim().slice(0, 64)
  return v.length >= 6 ? v : null
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
  res.setHeader('CDN-Cache-Control', 'no-store')
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')

  try {
    await supabaseRpc('noor_hit', { p_visitor: readVisitor(req) })
  } catch {
    /* swallow: counting is best-effort */
  }

  res.statusCode = 204
  res.end()
}
