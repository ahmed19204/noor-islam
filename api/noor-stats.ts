// ─────────────────────────────────────────────────────────────────────────────
// Noor — public stats endpoint (what the iPhone widget reads)
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/noor-stats  →  JSON, no auth, no secrets:
//
//   {
//     "ok": true,
//     "today": 12,                 // page loads today (Europe/Moscow day)
//     "online": 2,                 // visitors active in the last 5 minutes
//     "total": 431,                // all-time page loads
//     "days": [{ "d": "2026-12-26", "v": 7 }, … 7 entries, oldest → today],
//     "updated": "2027-01-01T10:05"
//   }
//
// Backed by the noor_stats() RPC in supabase-analytics.sql. Nothing personal
// is stored or exposed: only counters.
// ─────────────────────────────────────────────────────────────────────────────

type Res = {
  statusCode: number
  setHeader(name: string, value: string): void
  end(body?: string): void
}

function env(name: string): string | undefined {
  const v = (globalThis as any)?.process?.env?.[name]
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

async function supabaseRpc(fn: string, args: Record<string, unknown>): Promise<any> {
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
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

export default async function handler(_req: unknown, res: Res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Access-Control-Allow-Origin', '*')
  // Keep it cheap: the widget is the only caller and 30s of caching is plenty.
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=30, stale-while-revalidate=60')

  try {
    const data = await supabaseRpc('noor_stats', {})
    res.statusCode = 200
    res.end(
      JSON.stringify({
        ok: true,
        today: Number(data?.today ?? 0),
        online: Number(data?.online ?? 0),
        total: Number(data?.total ?? 0),
        days: Array.isArray(data?.days) ? data.days : [],
        updated: typeof data?.updated === 'string' ? data.updated : null,
      })
    )
  } catch (e: any) {
    res.statusCode = 503
    res.end(JSON.stringify({ ok: false, error: 'stats unavailable' }))
  }
}
