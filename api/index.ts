// ─────────────────────────────────────────────────────────────────────────────
// Noor Prayer Times — Vercel Function Entry (self-contained, zero-config)
// ─────────────────────────────────────────────────────────────────────────────
//
// ARCHITECTURE (final, production-grade):
//
//   • Single self-contained Vercel Function at `api/index.ts`.
//   • Zero cross-directory imports (no `../src/...`) → eliminates the TS5097
//     and ERR_MODULE_NOT_FOUND class of bugs entirely.
//   • Zero `includeFiles` hacks in vercel.json → no fragile bundling.
//   • Runtime: Vercel Node.js Serverless (NOT Edge). Required because Hono's
//     `c.req.formData()` on a `multipart/form-data` upload uses the Web
//     standard `FormData` parser which is fully supported on Vercel Node 20+.
//   • Hono is exported as the DEFAULT EXPORT, the way Vercel's native Hono
//     detector expects (https://vercel.com/docs/frameworks/backend/hono).
//     We do NOT wrap with `handle()` and we do NOT use `(req, res) =>`. The
//     Vercel runtime calls `app.fetch(request)` directly. This eliminates the
//     `default export returned a Response` and `(req, res) => void` warnings.
//   • `vercel.json` rewrites every non-asset path to `/api`, so the Hono app
//     serves both the HTML pages (`/`, `/home`, `/schedule`, `/admin`, …)
//     and the JSON endpoints (`/api/*`).
//
// ENVIRONMENT VARIABLES (set in Vercel → Project → Settings → Environment
// Variables, scope: Production + Preview + Development):
//
//   SUPABASE_URL                 https://<project-ref>.supabase.co   (required)
//   SUPABASE_SERVICE_ROLE_KEY    eyJ...   service_role JWT           (required)
//   ADMIN_PASSWORD               strong password for /admin          (required)
//
// SUPABASE_URL MUST start with `https://`. If a publishable key
// (`sb_publishable_…`) or the service-role JWT is pasted here by mistake,
// `assertHttpsUrl()` throws a loud, descriptive error instead of leaking
// ERR_INVALID_URL out of `fetch()`.
//
// SUPABASE TABLE (run once in Supabase SQL Editor — see supabase-schema.sql):
//
//   create table prayer_times (
//     id          bigserial primary key,
//     date        date        not null,
//     fajr        text        not null,
//     dhuhr       text        not null,
//     asr         text        not null,
//     maghrib     text        not null,
//     isha        text        not null,
//     city        text        not null,
//     created_at  timestamptz default now(),
//     updated_at  timestamptz default now(),
//     unique (date, city)
//   );
// ─────────────────────────────────────────────────────────────────────────────

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { SignJWT, jwtVerify } from 'jose'

// ─────────────────────────────────────────────────────────────────────────────
// Bindings & env helpers
// ─────────────────────────────────────────────────────────────────────────────
type Bindings = {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  ADMIN_PASSWORD?: string
  // Accepted legacy aliases — value still validated by assertHttpsUrl().
  VITE_PUBLIC_SUPABASE_URL?: string
  VITE_PUBLIC_SUPABASE_ANON_KEY?: string
  NEXT_PUBLIC_SUPABASE_URL?: string
}

function readEnv(env: Bindings, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const fromBindings = (env as Record<string, unknown>)?.[k]
    if (typeof fromBindings === 'string' && fromBindings.trim()) return fromBindings.trim()
    const fromProcess =
      typeof process !== 'undefined' && process?.env
        ? (process.env as Record<string, string | undefined>)[k]
        : undefined
    if (typeof fromProcess === 'string' && fromProcess.trim()) return fromProcess.trim()
  }
  return undefined
}

/**
 * Hard validation: Supabase project URL must be a real `https://` URL.
 *
 * The most common production foot-gun is pasting a publishable key
 * (`sb_publishable_…`) or the service-role JWT itself into SUPABASE_URL.
 * The previous version did `new URL(maybeJwt + '/rest/v1')` → ERR_INVALID_URL
 * deep inside `fetch()`, which crashed the function with no useful message.
 * We surface the real cause here instead.
 */
function assertHttpsUrl(value: string, label: string): string {
  const v = value.trim()
  if (!v) {
    throw new Error(
      `${label} is empty. Set it in Vercel → Project → Settings → Environment Variables.`
    )
  }
  if (!/^https:\/\//i.test(v)) {
    throw new Error(
      `${label} must start with "https://". Got: "${v.slice(0, 32)}…". ` +
        `It should look like https://<project-ref>.supabase.co — NOT a "sb_publishable_…" key, ` +
        `NOT the service-role JWT.`
    )
  }
  try {
    // eslint-disable-next-line no-new
    new URL(v)
  } catch {
    throw new Error(`${label} is not a valid URL: "${v.slice(0, 64)}".`)
  }
  return v.replace(/\/+$/, '')
}

// ─────────────────────────────────────────────────────────────────────────────
// Tiny PostgREST client
// (We deliberately do not use `@supabase/supabase-js`: its top-level
//  `createClient` instantiates a Realtime WebSocket client, which adds ~250 KB
//  to the bundle and historically broke on Node 20 / Edge runtimes.)
// ─────────────────────────────────────────────────────────────────────────────
type SupabaseRest = {
  url: string
  key: string
  from(table: string): SupabaseTable
}

type SupabaseTable = {
  select(columns?: string): SupabaseQuery
  insert(rows: unknown[] | unknown): Promise<{ data: unknown[] | null; error: { message: string } | null }>
  upsert(
    rows: unknown[] | unknown,
    opts?: { onConflict?: string; ignoreDuplicates?: boolean }
  ): Promise<{ data: unknown[] | null; error: { message: string } | null }>
  update(values: Record<string, unknown>): SupabaseMutateQuery
  delete(opts?: { count?: 'exact' | 'planned' | 'estimated' }): SupabaseMutateQuery
}

type SupabaseQuery = {
  eq(col: string, val: unknown): SupabaseQuery
  gte(col: string, val: unknown): SupabaseQuery
  lte(col: string, val: unknown): SupabaseQuery
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }): SupabaseQuery
  limit(n: number): SupabaseQuery
  maybeSingle(): Promise<{ data: any | null; error: { message: string } | null }>
  then<T1, T2 = never>(
    resolve?: (v: { data: any[] | null; error: { message: string } | null }) => T1 | PromiseLike<T1>,
    reject?: (e: unknown) => T2 | PromiseLike<T2>
  ): Promise<T1 | T2>
}

type SupabaseMutateQuery = SupabaseQuery & {
  then<T1, T2 = never>(
    resolve?: (v: {
      data: any[] | null
      count: number | null
      error: { message: string } | null
    }) => T1 | PromiseLike<T1>,
    reject?: (e: unknown) => T2 | PromiseLike<T2>
  ): Promise<T1 | T2>
}

function buildSupabaseClient(url: string, key: string): SupabaseRest {
  const base = url.replace(/\/+$/, '') + '/rest/v1'

  // PostgREST filter value formatter.
  //
  // IMPORTANT: do NOT call encodeURIComponent here.
  // We append filters via URLSearchParams.append(col, `${op}.${val}`), and
  // URLSearchParams.toString() already percent-encodes the value. Pre-encoding
  // causes DOUBLE encoding: `"Nizhny Novgorod"` → `"Nizhny%20Novgorod"` →
  // `"Nizhny%2520Novgorod"`, which PostgREST then reads as the literal string
  // `"Nizhny%20Novgorod"` — so `city=eq.Nizhny Novgorod` silently matches zero
  // rows. Returning the raw string fixes today / tomorrow / monthly / delete
  // endpoints in one shot.
  function encodeOp(val: unknown): string {
    if (val === null || val === undefined) return 'null'
    return String(val)
  }

  function buildQuery(table: string, method: 'GET', config: { select?: string }): SupabaseQuery {
    type Filter = { col: string; op: string; val: unknown }
    const filters: Filter[] = []
    let orderClause: string | undefined
    let limitClause: number | undefined

    function toQuery() {
      const params = new URLSearchParams()
      if (config.select) params.set('select', config.select)
      for (const f of filters) params.append(f.col, `${f.op}.${encodeOp(f.val)}`)
      if (orderClause) params.set('order', orderClause)
      if (limitClause !== undefined) params.set('limit', String(limitClause))
      return params.toString()
    }

    async function run(extraHeaders: Record<string, string> = {}) {
      const res = await fetch(`${base}/${table}?${toQuery()}`, {
        method,
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
          ...extraHeaders,
        },
      })
      if (!res.ok) return { data: null as any[] | null, error: { message: await res.text() } }
      try {
        const data = await res.json()
        return { data: (Array.isArray(data) ? data : [data]) as any[], error: null as null }
      } catch {
        return { data: [] as any[], error: null as null }
      }
    }

    const api: SupabaseQuery = {
      eq(col, val) {
        filters.push({ col, op: 'eq', val })
        return api
      },
      gte(col, val) {
        filters.push({ col, op: 'gte', val })
        return api
      },
      lte(col, val) {
        filters.push({ col, op: 'lte', val })
        return api
      },
      order(col, opts) {
        const dir = opts?.ascending === false ? 'desc' : 'asc'
        const nulls =
          opts?.nullsFirst === true
            ? 'nullsfirst'
            : opts?.nullsFirst === false
              ? 'nullslast'
              : undefined
        orderClause = nulls ? `${col}.${dir}.${nulls}` : `${col}.${dir}`
        return api
      },
      limit(n) {
        limitClause = n
        return api
      },
      async maybeSingle() {
        limitClause = 2
        const { data, error } = await run({ Accept: 'application/json' })
        if (error) return { data: null, error }
        if (!data || data.length === 0) return { data: null, error: null }
        return { data: data[0], error: null }
      },
      then(resolve, reject) {
        return run().then(resolve as any, reject as any)
      },
    }
    return api
  }

  function buildMutate(
    table: string,
    method: 'PATCH' | 'DELETE',
    values: Record<string, unknown> | null,
    opts?: { count?: string }
  ): SupabaseMutateQuery {
    type Filter = { col: string; op: string; val: unknown }
    const filters: Filter[] = []

    function toQuery() {
      const params = new URLSearchParams()
      for (const f of filters) params.append(f.col, `${f.op}.${encodeOp(f.val)}`)
      return params.toString()
    }

    async function run() {
      const preferParts: string[] = ['return=representation']
      if (opts?.count) preferParts.push(`count=${opts.count}`)
      const res = await fetch(`${base}/${table}?${toQuery()}`, {
        method,
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: preferParts.join(','),
        },
        body: method === 'PATCH' ? JSON.stringify(values) : undefined,
      })
      if (!res.ok) {
        return {
          data: null as any[] | null,
          count: null as number | null,
          error: { message: await res.text() },
        }
      }
      let data: any[] | null = null
      try {
        data = await res.json()
      } catch {
        data = null
      }
      let count: number | null = null
      const cr = res.headers.get('Content-Range')
      if (cr) {
        const m = /\/(\d+)$/.exec(cr)
        if (m) count = Number(m[1])
      }
      if (count === null && Array.isArray(data)) count = data.length
      return { data, count, error: null as null }
    }

    const api: SupabaseMutateQuery = {
      eq(col, val) {
        filters.push({ col, op: 'eq', val })
        return api
      },
      gte(col, val) {
        filters.push({ col, op: 'gte', val })
        return api
      },
      lte(col, val) {
        filters.push({ col, op: 'lte', val })
        return api
      },
      order() {
        return api
      },
      limit() {
        return api
      },
      async maybeSingle() {
        const r = await run()
        if (r.error) return { data: null, error: r.error }
        return { data: r.data && r.data[0] ? r.data[0] : null, error: null }
      },
      then(resolve, reject) {
        return run().then(resolve as any, reject as any)
      },
    }
    return api
  }

  function buildTable(table: string): SupabaseTable {
    return {
      select(columns = '*') {
        return buildQuery(table, 'GET', { select: columns })
      },
      async insert(rows) {
        const body = Array.isArray(rows) ? rows : [rows]
        const res = await fetch(`${base}/${table}`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify(body),
        })
        if (!res.ok) return { data: null, error: { message: await res.text() } }
        return { data: await res.json(), error: null }
      },
      async upsert(rows, opts) {
        const body = Array.isArray(rows) ? rows : [rows]
        const params = new URLSearchParams()
        if (opts?.onConflict) params.set('on_conflict', opts.onConflict)
        const preferParts = ['resolution=merge-duplicates', 'return=representation']
        const res = await fetch(`${base}/${table}?${params.toString()}`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: preferParts.join(','),
          },
          body: JSON.stringify(body),
        })
        if (!res.ok) return { data: null, error: { message: await res.text() } }
        return { data: await res.json(), error: null }
      },
      update(values) {
        return buildMutate(table, 'PATCH', values)
      },
      delete(opts) {
        return buildMutate(table, 'DELETE', null, opts)
      },
    }
  }

  return { url, key, from: buildTable }
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const APP_TIMEZONE = 'Europe/Moscow'
const DEFAULT_CITY = 'Nizhny Novgorod'
const DEFAULT_ADMIN_PASSWORD = crypto.randomUUID() // no hardcoded fallback; ADMIN_PASSWORD must be set
const SESSION_COOKIE = 'noor-admin-session'
const TABLE_NAME = 'prayer_times'

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function getMoscowDate() {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
  const p = Object.fromEntries(
    f
      .formatToParts(new Date())
      .filter((x) => x.type !== 'literal')
      .map((x) => [x.type, x.value])
  ) as Record<string, string>
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}:${p.second}`,
  }
}

function normalizeCity(v?: string | null) {
  return (v?.trim() || '').replace(/\s+/g, ' ') || DEFAULT_CITY
}

function getSupabaseOrThrow(env: Bindings): SupabaseRest {
  const rawUrl = readEnv(env, 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'VITE_PUBLIC_SUPABASE_URL')
  const key = readEnv(env, 'SUPABASE_SERVICE_ROLE_KEY')
  if (!rawUrl) {
    throw new Error(
      'SUPABASE_URL is not set. Add it under Vercel → Settings → Environment Variables.'
    )
  }
  if (!key) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set. Add it under Vercel → Settings → Environment Variables.'
    )
  }
  const url = assertHttpsUrl(rawUrl, 'SUPABASE_URL')
  return buildSupabaseClient(url, key)
}

function getSupabase(env: Bindings): SupabaseRest | null {
  try {
    return getSupabaseOrThrow(env)
  } catch {
    return null
  }
}

function getAdminPassword(env: Bindings) {
  return readEnv(env, 'ADMIN_PASSWORD') || DEFAULT_ADMIN_PASSWORD
}

function getSessionSecret(env: Bindings) {
  return new TextEncoder().encode(getAdminPassword(env))
}

// ── Data version (cross-instance) ────────────────────────────────────────────
let dataVersionFallback = Date.now()

async function readDataVersion(env: Bindings): Promise<number> {
  const supabase = getSupabase(env)
  if (!supabase) return dataVersionFallback
  try {
    const { data } = await supabase
      .from(TABLE_NAME)
      .select('updated_at, created_at, date')
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(1)
    const row = (data && data[0]) as any | undefined
    if (row) {
      const ts = row.updated_at || row.created_at
      if (ts) {
        const v = new Date(ts).getTime()
        if (!Number.isNaN(v) && v > 0) return v
      }
    }
  } catch {
    /* fall through */
  }
  return dataVersionFallback
}

function noStore(c: any) {
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
  c.header('Pragma', 'no-cache')
  c.header('Expires', '0')
  c.header('CDN-Cache-Control', 'no-store')
  c.header('Vercel-CDN-Cache-Control', 'no-store')
}

// ─────────────────────────────────────────────────────────────────────────────
// Hono app
// ─────────────────────────────────────────────────────────────────────────────
const app = new Hono<{ Bindings: Bindings }>()
app.use('/api/*', cors())

// Global error handler — never leak a stack trace, but always return a useful
// message so configuration mistakes surface in API responses.
app.onError((err, c) => {
  noStore(c)
  return c.json(
    { success: false, error: { message: err?.message || 'Internal server error' } },
    500
  )
})

// ── API: Health / Config ─────────────────────────────────────────────────────
app.get('/api/health', (c) => {
  noStore(c)
  const url = readEnv(c.env, 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'VITE_PUBLIC_SUPABASE_URL')
  const key = readEnv(c.env, 'SUPABASE_SERVICE_ROLE_KEY')
  const hasUrl = !!url
  const urlOk = !!url && /^https:\/\//i.test(url)
  const hasKey = !!key
  return c.json({
    success: true,
    data: {
      timezone: APP_TIMEZONE,
      moscowDate: getMoscowDate().date,
      supabase: {
        urlConfigured: hasUrl,
        urlIsHttps: urlOk,
        urlPreview: hasUrl ? url!.slice(0, 32) + '…' : null,
        serviceKeyConfigured: hasKey,
      },
    },
  })
})

// ── API: Data version (for client polling) ───────────────────────────────────
app.get('/api/data-version', async (c) => {
  noStore(c)
  const version = await readDataVersion(c.env)
  return c.json({ success: true, data: { version } })
})

// ── API: Prayer Times — Today ────────────────────────────────────────────────
app.get('/api/prayer-times/today', async (c) => {
  noStore(c)
  const city = normalizeCity(c.req.query('city'))
  const today = getMoscowDate().date
  const version = await readDataVersion(c.env)

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select('*')
    .eq('city', city)
    .eq('date', today)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)

  if (error) return c.json({ success: false, error: { message: error.message } }, 500)
  return c.json({
    success: true,
    data: { city, timezone: APP_TIMEZONE, today: (data && data[0]) || null, version },
  })
})

// ── API: Prayer Times — Tomorrow ─────────────────────────────────────────────
app.get('/api/prayer-times/tomorrow', async (c) => {
  noStore(c)
  const city = normalizeCity(c.req.query('city'))
  const todayParts = getMoscowDate().date.split('-').map(Number)
  const tomorrow = new Date(Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2] + 1))
  const tomorrowStr = `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrow.getUTCDate()).padStart(2, '0')}`

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }
  const version = await readDataVersion(c.env)
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select('*')
    .eq('city', city)
    .eq('date', tomorrowStr)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)
  if (error) return c.json({ success: false, error: { message: error.message } }, 500)
  return c.json({
    success: true,
    data: { city, timezone: APP_TIMEZONE, tomorrow: (data && data[0]) || null, version },
  })
})

// ── API: Prayer Times — Monthly ──────────────────────────────────────────────
app.get('/api/prayer-times/monthly', async (c) => {
  noStore(c)
  const city = normalizeCity(c.req.query('city'))
  const month = c.req.query('month') || getMoscowDate().date.slice(0, 7)

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }
  const version = await readDataVersion(c.env)
  const [y, m] = month.split('-').map(Number)
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`
  const endDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select('*')
    .eq('city', city)
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date')
  if (error) return c.json({ success: false, error: { message: error.message } }, 500)
  return c.json({ success: true, data: { city, month, rows: data || [], version } })
})

// ── API: Admin Session ───────────────────────────────────────────────────────
app.post('/api/admin/session', async (c) => {
  try {
    const body = await c.req.json()
    if (body.password !== getAdminPassword(c.env)) {
      return c.json({ success: false, error: { message: 'Invalid password' } }, 401)
    }
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('admin')
      .setIssuedAt()
      .setExpirationTime('12h')
      .sign(getSessionSecret(c.env))
    c.header(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200; Secure`
    )
    return c.json({ success: true, data: { authenticated: true } })
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }
})

app.get('/api/admin/session', async (c) => {
  const cookie = c.req.header('Cookie') || ''
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))
  if (!match) return c.json({ success: true, data: { authenticated: false } })
  try {
    const { payload } = await jwtVerify(match[1], getSessionSecret(c.env))
    return c.json({ success: true, data: { authenticated: payload.sub === 'admin' } })
  } catch {
    return c.json({ success: true, data: { authenticated: false } })
  }
})

app.delete('/api/admin/session', async (c) => {
  c.header(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  )
  return c.json({ success: true, data: { authenticated: false } })
})

async function requireAdmin(c: any): Promise<boolean> {
  const cookie = c.req.header('Cookie') || ''
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))
  if (!match) return false
  try {
    const { payload } = await jwtVerify(match[1], getSessionSecret(c.env))
    return payload.sub === 'admin'
  } catch {
    return false
  }
}

// ── API: Admin Prayer Times (GET months, POST upload) ────────────────────────
app.get('/api/admin/prayer-times', async (c) => {
  if (!(await requireAdmin(c)))
    return c.json({ success: false, error: { message: 'Unauthorized' } }, 401)

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }

  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select('date')
    .eq('city', DEFAULT_CITY)
    .order('date', { ascending: false })
  if (error) return c.json({ success: false, error: { message: error.message } }, 500)
  const months = Array.from(new Set((data || []).map((r: any) => r.date.slice(0, 7))))
  return c.json({ success: true, data: { months } })
})

app.post('/api/admin/prayer-times', async (c) => {
  if (!(await requireAdmin(c)))
    return c.json({ success: false, error: { message: 'Unauthorized' } }, 401)

  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch (e: any) {
    return c.json(
      { success: false, error: { message: `Could not read multipart form: ${e?.message || e}` } },
      400
    )
  }

  const file = formData.get('file') as File | null
  const mode = String(formData.get('mode') || 'preview')
  if (!file) return c.json({ success: false, error: { message: 'CSV file is required' } }, 400)

  let text: string
  try {
    text = await file.text()
  } catch (e: any) {
    return c.json(
      { success: false, error: { message: `Could not read CSV bytes: ${e?.message || e}` } },
      400
    )
  }

  const parsed = parseCSV(text)

  if (mode !== 'commit' || parsed.errors.length > 0 || parsed.validRows === 0) {
    // Preview, or commit blocked by errors / no valid rows. Still respond
    // with success:true so the frontend can render the preview + errors.
    return c.json({ success: true, data: { ...parsed, committed: false } })
  }

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }

  const now = new Date().toISOString()
  const rowsWithTimestamp = parsed.rows.map((r) => ({ ...r, updated_at: now }))

  const { error } = await supabase
    .from(TABLE_NAME)
    .upsert(rowsWithTimestamp, { onConflict: 'date,city', ignoreDuplicates: false })
  if (error) return c.json({ success: false, error: { message: error.message } }, 500)

  dataVersionFallback = Date.now()
  const version = await readDataVersion(c.env)
  return c.json({
    success: true,
    data: { ...parsed, committed: true, savedRows: parsed.rows.length, version },
  })
})

// ── API: Admin Delete Month ──────────────────────────────────────────────────
app.post('/api/admin/delete-month', async (c) => {
  if (!(await requireAdmin(c)))
    return c.json({ success: false, error: { message: 'Unauthorized' } }, 401)

  const body = await c.req.json().catch(() => ({}) as any)
  const city = normalizeCity(body.city)
  const month = String(body.month || '')
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return c.json({ success: false, error: { message: 'Invalid month (expected YYYY-MM)' } }, 400)
  }

  const [y, m] = month.split('-').map(Number)
  const start = `${y}-${String(m).padStart(2, '0')}-01`
  const endDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const end = `${y}-${String(m).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`

  let supabase: SupabaseRest
  try {
    supabase = getSupabaseOrThrow(c.env)
  } catch (e: any) {
    return c.json({ success: false, error: { message: e.message } }, 500)
  }

  const delResult: { data: any[] | null; count: number | null; error: { message: string } | null } =
    (await supabase
      .from(TABLE_NAME)
      .delete({ count: 'exact' })
      .eq('city', city)
      .gte('date', start)
      .lte('date', end)) as any
  if (delResult.error)
    return c.json({ success: false, error: { message: delResult.error.message } }, 500)
  const count = delResult.count

  // Touch a sentinel row so updated_at advances even if the deleted month was
  // the latest — guarantees clients see a new version number.
  try {
    const { data: latest } = await supabase
      .from(TABLE_NAME)
      .select('id, date, city')
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(1)
    if (latest && latest[0]) {
      await supabase
        .from(TABLE_NAME)
        .update({ updated_at: new Date().toISOString() })
        .eq('id', (latest[0] as any).id)
    }
  } catch {
    /* best-effort */
  }

  dataVersionFallback = Date.now()
  const version = await readDataVersion(c.env)
  return c.json({ success: true, data: { deletedRows: count || 0, version } })
})

// ─────────────────────────────────────────────────────────────────────────────
// CSV parser (robust, production-grade)
// ─────────────────────────────────────────────────────────────────────────────
//
// Accepts:
//   • UTF-8 with or without BOM
//   • LF, CRLF and CR line endings
//   • Headers in any case ("DATE", "Fajr", "city")
//   • Headers in any column order
//   • Optional surrounding whitespace
//   • Quoted fields ("Nizhny Novgorod, RU")
//   • Date as YYYY-MM-DD, DD/MM/YYYY, or DD.MM.YYYY
//   • Time as H:MM, HH:MM, or HH:MM:SS (seconds dropped)
//
// Returns { rows, errors, totalRows, validRows }. Every row is independent —
// one bad row never invalidates the whole file. Empty CSVs return a clear
// "Empty file" error; missing required headers return an explicit list of
// what was missing.
// ─────────────────────────────────────────────────────────────────────────────
type ParseResult = {
  rows: Array<{
    date: string
    fajr: string
    dhuhr: string
    asr: string
    maghrib: string
    isha: string
    city: string
  }>
  errors: Array<{ row: number; field?: string; message: string; value?: string }>
  totalRows: number
  validRows: number
}

const REQUIRED_FIELDS = ['date', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'city'] as const

function parseCSV(text: string): ParseResult {
  // 1. Normalize the byte stream
  const stripped = text.replace(/^\uFEFF/, '') // BOM
  const normalized = stripped.replace(/\r\n?/g, '\n') // CR / CRLF → LF
  const lines = normalized
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)

  if (lines.length === 0) {
    return {
      rows: [],
      errors: [{ row: 1, message: 'Empty file' }],
      totalRows: 0,
      validRows: 0,
    }
  }
  if (lines.length === 1) {
    return {
      rows: [],
      errors: [{ row: 1, message: 'CSV contains only a header row — no data lines' }],
      totalRows: 0,
      validRows: 0,
    }
  }

  // 2. Headers — case-insensitive, order-independent
  const headerCells = splitCsvLine(lines[0]).map((h) =>
    h.replace(/^\uFEFF/, '').trim().toLowerCase()
  )
  const idx: Record<string, number> = {}
  for (const f of REQUIRED_FIELDS) idx[f] = headerCells.indexOf(f)

  const missing = REQUIRED_FIELDS.filter((f) => idx[f] === -1)
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          row: 1,
          field: 'file',
          message:
            `Invalid CSV header. Missing required column(s): ${missing.join(', ')}. ` +
            `Expected (any order, any case): ${REQUIRED_FIELDS.join(', ')}. ` +
            `Got: ${headerCells.join(', ') || '(empty)'}`,
        },
      ],
      totalRows: lines.length - 1,
      validRows: 0,
    }
  }

  // 3. Body
  const errors: ParseResult['errors'] = []
  const rows: ParseResult['rows'] = []

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i])
    if (cells.length < REQUIRED_FIELDS.length) {
      errors.push({
        row: i + 1,
        message: `Not enough columns (got ${cells.length}, expected at least ${REQUIRED_FIELDS.length})`,
      })
      continue
    }

    const dateRaw = (cells[idx.date] ?? '').trim()
    const fajrRaw = (cells[idx.fajr] ?? '').trim()
    const dhuhrRaw = (cells[idx.dhuhr] ?? '').trim()
    const asrRaw = (cells[idx.asr] ?? '').trim()
    const maghribRaw = (cells[idx.maghrib] ?? '').trim()
    const ishaRaw = (cells[idx.isha] ?? '').trim()
    const cityRaw = (cells[idx.city] ?? '').trim()

    const date = normalizeDate(dateRaw)
    if (!date) {
      errors.push({
        row: i + 1,
        field: 'date',
        message: 'Invalid date (expected YYYY-MM-DD, DD/MM/YYYY or DD.MM.YYYY)',
        value: dateRaw,
      })
      continue
    }

    const times = [fajrRaw, dhuhrRaw, asrRaw, maghribRaw, ishaRaw].map(normalizeTime)
    const badTimeIndex = times.findIndex((t) => t === null)
    if (badTimeIndex >= 0) {
      const badField = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'][badTimeIndex]
      const badValue = [fajrRaw, dhuhrRaw, asrRaw, maghribRaw, ishaRaw][badTimeIndex]
      errors.push({
        row: i + 1,
        field: badField,
        message: `Invalid ${badField} time (expected HH:MM)`,
        value: badValue,
      })
      continue
    }

    const city = normalizeCity(cityRaw)
    rows.push({
      date,
      fajr: times[0]!,
      dhuhr: times[1]!,
      asr: times[2]!,
      maghrib: times[3]!,
      isha: times[4]!,
      city,
    })
  }

  return { rows, errors, totalRows: lines.length - 1, validRows: rows.length }
}

/** Split a CSV line respecting double-quoted fields ("a, b" stays one cell). */
function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        out.push(cur)
        cur = ''
      } else {
        cur += ch
      }
    }
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

function normalizeTime(v: string): string | null {
  const t = v.trim()
  if (!t) return null
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (Number.isNaN(h) || Number.isNaN(min)) return null
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

function normalizeDate(v: string): string | null {
  const t = v.trim()
  if (!t) return null
  // ISO: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const d = new Date(`${t}T00:00:00Z`)
    return Number.isNaN(d.getTime()) ? null : t
  }
  // DD/MM/YYYY  or  DD.MM.YYYY
  const m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec(t)
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// ─────────────────────────────────────────────────────────────────────────────
// Pages (HTML rendering — UI unchanged from the original design)
// ─────────────────────────────────────────────────────────────────────────────
// First paint placeholder: the five rows with no times yet. The client replaces
// this with real data (or, only after a definitive answer, the "not available"
// message), so the empty state never flashes while the API is in flight.
function prayerListSkeleton() {
  return ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
    .map((p) => `<div class="v2-prow"><span class="pn" data-i18n="${p}">${p[0].toUpperCase()}${p.slice(1)}</span><span class="pt">--:--</span></div>`)
    .join('')
}

function renderPage(title: string, bodyContent: string, activePage = 'home') {
  return `<!DOCTYPE html>
<html lang="ru" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, user-scalable=no">
  <title>${title}</title>
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#111415">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="Noor Prayer">
  <link rel="apple-touch-icon" href="/icons/icon-192.png">
  <link rel="apple-touch-startup-image" href="/icons/icon-512.png">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="application-name" content="Noor Prayer Times">
  <meta name="msapplication-TileColor" content="#111415">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap" rel="stylesheet">
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet">
  <link href="/static/styles.css" rel="stylesheet">
  <link href="/static/noor-v2.css" rel="stylesheet">
</head>
<body class="min-h-screen antialiased has-v2-nav" style="background:#111415;color:#e1e3e4;font-family:'Manrope',sans-serif;">
  ${bodyContent}
  <script>
    window.__ACTIVE_PAGE__ = '${activePage}';
  </script>
  <script src="/static/app.js"></script>
  <script defer src="/_vercel/insights/script.js"></script>
  <script>
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  </script>
  <script defer src="/_vercel/analytics/script.js"></script>
</body>
</html>`
}

const LOGO_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDm2GFaLbfFCcGK7Dv3S-5LPnRgp8juGbKa-WCZZyC2Ftd1ETUxIKlitkavEF3TaxWI3vvQEF-ItaXXzELlnkuum8_kiHi6TF0pHHEwEi7ysSPC1-rUnYPWChhRWIumAvu2jGKuy0psZeqa-oI5Pp-n8e6HCPpn_W_c8o9ifAPVZQVSNSjb1ncNIYp9EzrWutH55ajQsnu0xct7EFFBDmcogcfIV6jN4YlPJtrvlQLvIoiUBDYsrPlXeJhrvT4sqySAR1omRnEN7_ZU'
const HERO_BG_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBIweCNLsm5oa7FZEZX47Pt0rFu7vxDXytLuryBMUCDV7hH5zZdmvriXsBCFWBx1ouGhPHXZ4CZwVC2mGspVucccGOJa5T-qfC2TMphfjQ0rIJuWfoSWL9Fny1gnMwaNgD8ZwpVpiEynSa3k-nd4-1iU9jPQFsnlkVgGzbp15Cu_8Xhr-rYGJQO8E3NkBqNyYR_7_tHpaGSmGvnX0WFHfM5EFazk7-6yzXHq0JgPJK_XiyTkx2I0Bt6G1-XNkajy8Egg2IIp70prTWg'
const MOSQUE_IMG_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDGA-vPgtPlHQ3sL0P5G7zWxVpefqqqNbl8B1M2GDNx4v8MkHmaDTHygId-hAFWzv-kzJm4UQNadpqGbjiji8kWDTesV-RrTYQzYYNWufDang1PomSKIVvNAd9EAWRjtPYSS5gNdSZWIzXUC58UFAYqtg6N6ehBsH-9aUQc0r9gL2U2isPUg2WJVUl-nJjg6_TQ4c1Mbi524mnUjLZT2DWAEYwSIN1U58ntSgAfEX61UewxHKe5tOiWd3Bs9RiVW22ATg6VpMD1MsKM'

function dashboardTopBar() {
  return `<header class="bg-surface/10 backdrop-blur-md sticky top-0 w-full border-b border-white/10 z-40">
  <div class="flex justify-between items-center px-5 py-4 w-full max-w-[1200px] mx-auto">
    <a href="/home" class="no-underline"><h1 class="text-[36px] md:text-[48px] leading-[44px] md:leading-[56px] tracking-[-0.02em] font-bold text-primary" data-i18n="appName">Noor Prayer Times</h1></a>
    <div class="flex items-center gap-4">
      <div id="lang-switcher" class="flex items-center gap-2"></div>
      <button type="button" class="text-[#bdc9c2] hover:text-primary transition-colors"><span class="material-symbols-outlined">account_circle</span></button>
    </div>
  </div>
</header>`
}

function bottomNav(active: string) {
  const items = [
    { href: '/home', key: 'home', icon: 'mosque', labelKey: 'home' },
    { href: '/quran', key: 'quran', icon: 'menu_book', labelKey: 'quran' },
    { href: '/adhkar', key: 'adhkar', icon: 'wb_sunny', labelKey: 'adhkar' },
    { href: '/duas', key: 'duas', icon: 'volunteer_activism', labelKey: 'duas' },
    { href: '/more', key: 'more', icon: 'apps', labelKey: 'more' },
  ]
  return `<nav class="v2-tabbar">
    ${items
      .map(
        (it) => `<a href="${it.href}" class="v2-tab${active === it.key ? ' active' : ''}">
      <span class="ico"><span class="ms${active === it.key ? ' fill' : ''}">${it.icon}</span></span>
      <span data-i18n="${it.labelKey}">${it.labelKey}</span>
    </a>`
      )
      .join('')}
  </nav>`
}

function footer() {
  return `<footer class="w-full border-t border-white/5 py-8 mt-12 z-10 relative" style="background:#0c0f10">
  <div class="max-w-[1200px] mx-auto px-5 flex flex-col md:flex-row justify-between items-center gap-4">
    <div class="flex items-center gap-2 opacity-70"><span class="material-symbols-outlined text-xl">mosque</span><span class="text-[20px] leading-7 font-semibold tracking-tight">Noor</span></div>
    <p class="text-[#bdc9c2] text-[14px] leading-5 font-medium" data-i18n="developedBy">Developed by Ahmed Hussien</p>
  </div>
</footer>`
}


// ── Ramadan (Hijri) helpers ───────────────────────────────────────────────────
type RamadanInfo = { active: boolean; year: number; day: number; length: number; month: number }

function hijriParts(date: Date): { year: number; month: number; day: number } {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: APP_TIMEZONE, year: 'numeric', month: 'numeric', day: 'numeric',
    })
    const parts = fmt.formatToParts(date)
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0)
    return { year: get('year'), month: get('month'), day: get('day') }
  } catch {
    // No Islamic calendar data in this ICU build: Ramadan mode simply stays off.
    return { year: 0, month: 0, day: 0 }
  }
}

function ramadanInfo(): RamadanInfo {
  const now = new Date()
  const h = hijriParts(now)
  if (h.month !== 9) return { active: false, year: h.year, day: 0, length: 0, month: h.month }
  // Find the first day of Ramadan and its length by walking the calendar.
  const dayMs = 86400000
  let first = 0
  while (first > -40 && hijriParts(new Date(now.getTime() + (first - 1) * dayMs)).month === 9) first -= 1
  let length = 1
  while (length < 31 && hijriParts(new Date(now.getTime() + (first + length) * dayMs)).month === 9) length += 1
  return { active: true, year: h.year, day: h.day, length, month: 9 }
}

// ?ramadan=1 forces the Ramadan home on (preview), ?ramadan=0 forces it off.
// Without a flag the mode follows the Hijri calendar, so production is only in
// Ramadan mode while Ramadan is actually on.
function isRamadanMode(c: any): RamadanInfo {
  const info = ramadanInfo()
  const flag = (c.req.query('ramadan') || '').trim()
  if (flag === '1') return { ...info, active: true, day: info.active ? info.day : 1, length: info.active ? info.length : 30 }
  if (flag === '0') return { ...info, active: false }
  return info
}

function hijriYearLabel(info: RamadanInfo) {
  return info.year || 1448
}

// ── Adhkar sets (text lives in /static/adhkar.json, served to the reader) ────
const ADHKAR_SETS = [
  { id: 'morning', key: 'adhkarMorning', ar: 'أذكار الصباح', icon: 'wb_sunny', count: 26 },
  { id: 'evening', key: 'adhkarEvening', ar: 'أذكار المساء', icon: 'nights_stay', count: 24 },
  { id: 'istighfar', key: 'adhkarIstighfar', ar: 'أذكار الاستغفار', icon: 'autorenew', count: 6, daily: true },
  { id: 'after-prayer', key: 'adhkarAfterPrayer', ar: 'أذكار بعد الصلاة', icon: 'mosque', count: 8 },
  { id: 'sleep', key: 'adhkarSleep', ar: 'أذكار النوم', icon: 'bedtime', count: 13 },
  { id: 'waking', key: 'adhkarWaking', ar: 'أذكار الاستيقاظ', icon: 'wb_twilight', count: 4 },
  { id: 'anxiety', key: 'adhkarAnxiety', ar: 'أذكار الهم والحزن', icon: 'favorite', count: 6 },
  { id: 'travel', key: 'adhkarTravel', ar: 'أذكار السفر', icon: 'directions_car', count: 5 },
  { id: 'salawat', key: 'adhkarSalawat', ar: 'أذكار الصلاة على النبي', icon: 'volunteer_activism', count: 5 },
]

function v2Header(opts: { title: string; titleKey?: string; sub?: string; subKey?: string; back?: string; ramadan?: boolean; extra?: string }) {
  const title = opts.titleKey
    ? `<h1 class="sm" data-i18n="${opts.titleKey}">${opts.title}</h1>`
    : `<h1>${opts.title}</h1>`
  const sub = opts.sub
    ? `<div class="v2-sub"${opts.subKey ? ` data-i18n="${opts.subKey}"` : ''}>${opts.sub}</div>`
    : ''
  return `<header class="v2-hdr">
    ${opts.back ? `<a class="v2-back" href="${opts.back}"><span class="ms" style="font-size:20px">arrow_back</span></a>` : `<div>${title}${sub}</div>`}
    <div class="v2-hact">
      ${opts.extra || ''}
      <div id="lang-switcher" class="v2-lang"></div>
    </div>
  </header>`
}

function ramadanHero(info: RamadanInfo) {
  const star = (top: number, left: number, size: number, op: number) =>
    `<i style="top:${top}px;left:${left}px;width:${size}px;height:${size}px;opacity:${op}"></i>`
  return `<section class="v2-hero ram2">
    <div class="v2-stars">${star(12, 66, 3, 0.85)}${star(44, 26, 2.5, 0.6)}${star(80, 104, 2.5, 0.5)}${star(22, 148, 3, 0.8)}${star(100, 146, 2, 0.45)}${star(62, 14, 2, 0.5)}${star(118, 60, 2, 0.4)}${star(6, 120, 2, 0.45)}</div>
    <div class="v2-lantern"><div class="chain"></div><div class="dome"></div><div class="lbody"></div><div class="foot"></div><div class="tail"></div></div>
    <div style="position:relative;z-index:1;max-width:230px">
      <div class="v2-rmz">رَمَضَان كَرِيم</div>
      <div class="v2-eyebrow ar" style="margin-top:8px">الإفطار في</div>
      <div class="v2-iftar" id="ramadan-iftar">--:--:--</div>
      <div class="ar" style="font-size:12.5px;font-weight:700;color:rgba(233,193,118,0.85);margin-top:4px;direction:rtl">المغرب &middot; <span id="ramadan-maghrib" style="font-family:Manrope;font-variant-numeric:tabular-nums">--:--</span></div>
      <div class="v2-sub2">
        <span class="l"><span class="ar" style="font-size:13px;color:#d8c39a;display:block;direction:rtl">السحور ينتهي في</span><span style="color:#a99c85;font-weight:600"><span class="ar" style="font-size:11.5px;direction:rtl">الفجر</span> &middot; <span id="ramadan-fajr">--:--</span></span></span>
        <span class="v" id="ramadan-suhoor">--:--:--</span>
      </div>
      <div class="v2-fastbar"><i id="ramadan-bar"></i></div>
      <div class="v2-fastmeta"><span id="ramadan-fasted">&nbsp;</span><span id="ramadan-total">&nbsp;</span></div>
    </div>
  </section>`
}

// ── Pages ────────────────────────────────────────────────────────────────────
app.get('/', (c) => {
  return c.html(
    renderPage(
      'Noor Prayer Times',
      `
<main class="min-h-screen flex items-center justify-center relative overflow-hidden" style="background:#111415">
  <div class="absolute inset-0 opacity-[0.03] bg-[radial-gradient(circle_at_center,_rgba(126,215,183,0.2),_transparent_65%)]"></div>
  <div class="relative z-10 flex flex-col items-center text-center glass-panel rounded-2xl px-10 py-12 max-w-md mx-5 page-enter">
    <img src="${LOGO_URL}" alt="Noor" class="w-24 h-24 rounded-full mb-6">
    <h1 class="text-[36px] leading-[44px] tracking-[-0.02em] font-bold text-primary mb-3">Noor Prayer Times</h1>
    <p class="text-[#bdc9c2] text-base mb-6" data-i18n="loadingDashboard">Loading your prayer dashboard...</p>
    <div class="w-full h-1.5 rounded-full overflow-hidden" style="background:#323536"><div class="h-full w-1/3 bg-primary rounded-full loading-bar-animate"></div></div>
    <a href="/landing" class="mt-8 text-primary text-[14px] font-medium" data-i18n="continue">Continue</a>
  </div>
</main>`,
      'splash'
    )
  )
})

app.get('/landing', (c) => {
  return c.html(
    renderPage(
      'Noor Prayer Times',
      `
<div class="min-h-screen flex flex-col text-base selection:bg-primary/30 selection:text-primary ambient-glow-subtle">
  <header class="bg-surface/10 backdrop-blur-md sticky top-0 w-full border-b border-white/10 z-50">
    <div class="flex justify-between items-center px-5 py-4 w-full max-w-[1200px] mx-auto">
      <a href="/landing" class="flex items-center gap-3 no-underline">
        <span class="material-symbols-outlined text-primary text-3xl icon-filled">mosque</span>
        <span class="text-[36px] md:text-[48px] leading-[44px] md:leading-[56px] tracking-[-0.02em] font-bold text-primary" data-i18n="appName">Noor Prayer Times</span>
      </a>
      <div class="flex items-center gap-6">
        <div id="lang-switcher" class="hidden md:flex items-center rounded-full p-1 border border-white/5" style="background:#191c1d"></div>
        <button type="button" class="text-[#bdc9c2] hover:text-primary transition-colors"><span class="material-symbols-outlined text-2xl">language</span></button>
        <button type="button" class="text-[#bdc9c2] hover:text-primary transition-colors"><span class="material-symbols-outlined text-2xl">account_circle</span></button>
      </div>
    </div>
  </header>

  <main class="flex-grow flex flex-col items-center w-full page-enter">
    <section class="relative w-full max-w-[1200px] mx-auto px-5 py-20 md:py-24 flex flex-col items-center justify-center text-center overflow-hidden">
      <div class="absolute inset-0 z-0 opacity-20 pointer-events-none flex items-center justify-center">
        <img alt="" class="w-full h-full object-cover max-w-[800px]" src="${HERO_BG_URL}">
      </div>
      <div class="relative z-10 flex flex-col items-center max-w-3xl glass-panel rounded-2xl p-8 md:p-12 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
        <div class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary mb-6">
          <span class="material-symbols-outlined text-sm">location_on</span>
          <span class="text-[12px] leading-4 font-semibold uppercase tracking-widest" data-i18n="heroEyebrow">Nizhny Novgorod</span>
        </div>
        <h1 class="text-[36px] md:text-[48px] leading-[44px] md:leading-[56px] tracking-[-0.02em] font-bold mb-6">
          <span data-i18n="heroTitleStart">Find Peace in</span> <span class="text-primary block md:inline" data-i18n="heroTitleAccent">Every Moment</span>
        </h1>
        <p class="text-[18px] leading-7 text-[#bdc9c2] mb-8 max-w-xl" data-i18n="heroDescription">Accurate prayer times, gentle reminders, and monthly schedules designed for a focused, distraction-free spiritual environment.</p>
        <a href="/home" class="bg-primary text-[#00382a] text-[20px] leading-7 font-semibold px-8 py-4 rounded-full shadow-[0_10px_30px_rgba(126,215,183,0.3)] hover:scale-105 transition-all duration-300 flex items-center gap-3 group">
          <span data-i18n="cta">Get Started</span>
          <span class="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
        </a>
      </div>
    </section>

    <section class="w-full max-w-[1200px] mx-auto px-5 py-16">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div class="md:col-span-8 glass-panel rounded-2xl p-8 flex flex-col md:flex-row items-center gap-8 relative overflow-hidden group">
          <div class="absolute -right-20 -bottom-20 opacity-5 pointer-events-none transition-transform group-hover:scale-110 duration-700"><span class="material-symbols-outlined text-[300px]">schedule</span></div>
          <div class="flex-1 z-10">
            <div class="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-6 border border-primary/20"><span class="material-symbols-outlined text-primary text-2xl icon-filled">my_location</span></div>
            <h3 class="text-[24px] leading-8 font-semibold mb-4" data-i18n="featurePrecisionTitle">Precision Timing for Nizhny Novgorod</h3>
            <p class="text-[#bdc9c2]" data-i18n="featurePrecisionBody">Calculated with meticulous accuracy for your exact location.</p>
          </div>
          <div id="landing-preview-times" class="w-full md:w-64 rounded-xl border border-white/5 p-4 flex flex-col gap-3 z-10" style="background:#191c1d">
            <div class="flex justify-between items-center p-2 rounded bg-surface/50"><span class="text-[#bdc9c2] text-sm" data-i18n="fajr">Fajr</span><span class="font-medium">--:--</span></div>
            <div class="flex justify-between items-center p-2 rounded bg-primary/20 border border-primary/30 shadow-[0_0_15px_rgba(126,215,183,0.1)]"><span class="text-primary font-bold" data-i18n="dhuhr">Dhuhr</span><span class="text-primary font-bold">--:--</span></div>
            <div class="flex justify-between items-center p-2 rounded bg-surface/50"><span class="text-[#bdc9c2] text-sm" data-i18n="asr">Asr</span><span class="font-medium">--:--</span></div>
          </div>
        </div>
        <div class="md:col-span-4 glass-panel rounded-2xl p-8 flex flex-col relative overflow-hidden group">
          <div class="absolute -right-10 -top-10 opacity-5 pointer-events-none transition-transform group-hover:rotate-12 duration-700"><span class="material-symbols-outlined text-[200px]">notifications_active</span></div>
          <div class="z-10 flex flex-col h-full">
            <div class="w-12 h-12 bg-[#af8b47]/20 rounded-xl flex items-center justify-center mb-6 border border-[#af8b47]/30"><span class="material-symbols-outlined text-[#af8b47] text-2xl icon-filled">notifications</span></div>
            <h3 class="text-[20px] leading-7 font-semibold mb-4" data-i18n="featureAdhanTitle">Serene Prayer Reminders</h3>
            <p class="text-[#bdc9c2] flex-grow" data-i18n="featureAdhanBody">Gentle, beautiful notifications that slide in to remind you of prayer times.</p>
          </div>
        </div>
      </div>
    </section>
  </main>

  ${footer()}
  ${bottomNav('home')}
</div>`,
      'landing'
    )
  )
})

app.get('/home', (c) => {
  const rm = isRamadanMode(c)
  const hero = rm.active
    ? ramadanHero(rm)
    : `<section class="v2-hero">
        <div class="deco"><span class="ms">mosque</span></div>
        <div class="v2-eyebrow" data-i18n="currentPrayer">Current Prayer</div>
        <div class="v2-hero-name" id="current-prayer" data-i18n="loading">Loading...</div>
        <div class="v2-hero-sub" data-i18n="nextPrayerIn">Next prayer in:</div>
        <div class="v2-hero-count" id="countdown">--:--:--</div>
        <div class="v2-hero-next" id="next-prayer-label"></div>
      </section>`

  const ramadanStrip = `
      <div class="v2-stitle"><h2 data-i18n="ramadan">Ramadan</h2><a href="/duas" data-i18n="duas">Duas</a></div>
      <div class="v2-explore">
        <div class="v2-ex"><span class="ms fill v2-gold">nightlight</span><b id="ramadan-day">Day ${rm.day}</b><span data-i18n="ofRamadan">of Ramadan</span></div>
        <div class="v2-ex"><span class="ms fill v2-gold">mosque</span><b id="ramadan-iftar-time">--:--</b><span data-i18n="iftar">Iftar</span></div>
        <div class="v2-ex"><span class="ms fill v2-gold">wb_twilight</span><b id="ramadan-suhoor-time">--:--</b><span data-i18n="suhoor">Suhoor</span></div>
      </div>
      <a class="v2-glass" href="/duas" style="display:block;margin-top:9px;padding:13px 15px;border-color:rgba(233,193,118,0.28);background:rgba(233,193,118,0.05);text-decoration:none;color:inherit">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="v2-eyebrow v2-gold" data-i18n="duaAtIftar">Dua at iftar</span>
          <span class="ms" style="font-size:16px;color:#e9c176">chevron_right</span>
        </div>
        <div class="ar" style="font-size:14.5px;line-height:1.9;color:#f3e6c9;text-align:right;margin-top:5px">ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ</div>
      </a>`

  const exploreStrip = `
      <div class="v2-stitle"><h2 data-i18n="explore">Explore</h2><a href="/more" data-i18n="all">All</a></div>
      <div class="v2-explore">
        <a class="v2-ex" href="/quran"><span class="ms fill">menu_book</span><b data-i18n="quran">Quran</b><span data-i18n="quranSub">Mushaf pages</span></a>
        <a class="v2-ex" href="/adhkar"><span class="ms fill">auto_stories</span><b data-i18n="adhkar">Adhkar</b><span data-i18n="adhkarSub">9 sets</span></a>
        <a class="v2-ex" href="/duas"><span class="ms fill">volunteer_activism</span><b data-i18n="duas">Duas</b><span data-i18n="duasSub">Rizq, ease, distress</span></a>
      </div>`

  return c.html(
    renderPage(
      rm.active ? 'Noor Prayer Times - Ramadan' : 'Noor Prayer Times - Home',
      `
<div class="v2${rm.active ? ' ram' : ''}">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div>
        <h1>Noor</h1>
        ${
          rm.active
            ? `<div class="v2-sub" id="ramadan-sub" data-rm-year="${hijriYearLabel(rm)}" data-rm-day="${rm.day}" data-rm-len="${rm.length}">Ramadan ${hijriYearLabel(rm)} &middot; Day ${rm.day}</div>`
            : `<div class="v2-sub" data-i18n="prayerTimes">Prayer Times</div>`
        }
      </div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div><span class="ms">account_circle</span></div>
    </header>
    <div class="v2-body">
      <div class="v2-locrow">
        <div class="v2-loc"><span class="ms fill">location_on</span><span data-i18n="city">Nizhny Novgorod</span></div>
        <div class="v2-clock"><span class="ms">calendar_today</span><span id="live-date"></span><span style="color:#3d4644">|</span><b id="live-clock">00:00</b></div>
      </div>

      ${hero}

      <div class="v2-stitle"><h2 data-i18n="todaySchedule">Today's Schedule</h2><a href="/schedule" data-i18n="fullMonth">Full month</a></div>
      <div class="v2-glass"><div id="prayer-list">${prayerListSkeleton()}</div></div>

      ${rm.active ? ramadanStrip : exploreStrip}
    </div>
    ${bottomNav('home')}
  </div>
</div>`,
      'home'
    )
  )
})

// ── Adhkar ───────────────────────────────────────────────────────────────────
app.get('/adhkar', (c) => {
  const grid = ADHKAR_SETS.filter((x) => !['morning', 'evening', 'salawat'].includes(x.id))
  const salawat = ADHKAR_SETS.find((x) => x.id === 'salawat')!
  return c.html(
    renderPage(
      'Noor Prayer Times - Adhkar',
      `
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div><h1 class="sm" data-i18n="adhkar">Adhkar</h1><div class="v2-sub" data-i18n="adhkarSub2">Morning, evening &amp; more</div></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div>
    </header>
    <div class="v2-body">
      <a class="v2-resume2" id="adhkar-resume" href="/adhkar/morning">
        <div class="ic"><span class="ms fill" style="font-size:20px;color:#7ed7b7">menu_book</span></div>
        <div style="flex:1"><div class="t" id="resume-title">Continue</div><div class="s" id="resume-sub" data-i18n="resumeHint">pick up where you stopped</div></div>
        <span class="ms" style="color:#7ed7b7">arrow_forward</span>
      </a>

      <div class="v2-stitle"><h2 data-i18n="today">Today</h2><span id="adhkar-reset" style="cursor:pointer" data-i18n="reset">Reset</span></div>
      <div class="v2-tiles">
        <a class="v2-tile m" href="/adhkar/morning"><span class="ms bg2">wb_sunny</span><b data-i18n="adhkarMorning">Morning</b><div class="ar2">أذكار الصباح</div><div class="c" id="tile-morning">&mdash;</div></a>
        <a class="v2-tile e" href="/adhkar/evening"><span class="ms bg2">nights_stay</span><b data-i18n="adhkarEvening">Evening</b><div class="ar2">أذكار المساء</div><div class="c" id="tile-evening">&mdash;</div></a>
      </div>

      <div class="v2-stitle"><h2 data-i18n="allAdhkar">All adhkar</h2><span>${ADHKAR_SETS.length} <span data-i18n="setsWord">sets</span></span></div>
      <div class="v2-grid2">
        ${grid
          .map(
            (x) => `<a class="v2-gset" href="/adhkar/${x.id}">
          <div class="top2"><span class="ms fill" style="font-size:19px;color:#e9c176">${x.icon}</span>${x.daily ? '<span style="font-size:9px;font-weight:800;color:#7ed7b7" data-i18n="daily">DAILY</span>' : ''}</div>
          <b data-i18n="${x.key}">${x.id}</b><div class="ar3">${x.ar}</div>
          <div class="c" data-adhkar-count="${x.id}">${x.count}</div>
        </a>`
          )
          .join('')}
      </div>
      <a class="v2-gset v2-wide" href="/adhkar/${salawat.id}">
        <span class="ms fill" style="font-size:20px;color:#e9c176">${salawat.icon}</span>
        <div style="flex:1"><b style="margin-top:0" data-i18n="${salawat.key}">${salawat.id}</b><div class="ar3">${salawat.ar}</div></div>
        <div class="c" style="margin-top:0" data-adhkar-count="${salawat.id}">${salawat.count}</div>
      </a>
    </div>
    ${bottomNav('adhkar')}
  </div>
</div>`,
      'adhkar'
    )
  )
})

app.get('/adhkar/:id', (c) => {
  const id = c.req.param('id')
  const set = ADHKAR_SETS.find((x) => x.id === id)
  if (!set) return c.redirect('/adhkar')
  return c.html(
    renderPage(
      `Noor Prayer Times - ${set.id}`,
      `
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr" style="padding-bottom:8px">
      <a class="v2-back" href="/adhkar"><span class="ms" style="font-size:20px">arrow_back</span></a>
      <div style="text-align:center;flex:1">
        <div style="font-size:15px;font-weight:800" data-i18n="${set.key}">${set.id}</div>
        <div class="v2-sub" id="adhkar-progress-label" data-count="${set.count}"></div>
      </div>
      <div class="v2-hact"><span class="ms" id="adhkar-restart" style="font-size:21px;cursor:pointer">restart_alt</span></div>
    </header>
    <div class="v2-body" data-adhkar-set="${set.id}">
      <div class="v2-pbar"><i id="adhkar-bar" style="width:0"></i></div>
      <div class="ar" style="text-align:center;font-size:15px;color:#cbbfa6;margin-bottom:4px">${set.ar}</div>
      <div class="ar" style="text-align:center;font-size:10.5px;color:#7f8d87;margin-bottom:10px">المصدر: حصن المسلم — سعيد بن علي بن وهف القحطاني</div>
      <div id="adhkar-list"><div class="v2-empty" data-i18n="loading">Loading...</div></div>
    </div>
    ${bottomNav('adhkar')}
  </div>
</div>`,
      'adhkar'
    )
  )
})

// ── More (schedule, notifications, admin live here now) ──────────────────────
// ── Android app download page ────────────────────────────────────────────────
app.get('/app', (c) =>
  c.html(
    renderPage(
      'Noor Prayer Times - Android',
      `
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div><h1 class="sm">التطبيق · Приложение</h1></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div>
    </header>
    <div class="v2-body">

      <div class="v2-glass" style="padding:18px 16px;text-align:center">
        <div style="width:56px;height:56px;margin:0 auto 10px;border-radius:16px;background:rgba(126,215,183,0.12);border:1px solid rgba(126,215,183,0.3);display:flex;align-items:center;justify-content:center">
          <span class="ms fill" style="color:#7ed7b7;font-size:30px">android</span>
        </div>
        <div style="font-size:16px;font-weight:800">تطبيق نور للأندرويد · Noor для Android</div>
        <div id="app-version" style="font-size:12px;color:#8fa39b;margin-top:6px;font-weight:600">…</div>
        <a id="app-download" href="https://github.com/ahmed19204/noor-islam/releases/latest"
           style="display:block;margin-top:14px;background:#7ed7b7;color:#0b1411;border-radius:14px;padding:14px;font-weight:800;font-size:15px;text-decoration:none">
          تحميل APK · Скачать APK
        </a>
        <div id="app-size" style="font-size:11px;color:#6f7c76;margin-top:8px"></div>
      </div>

      <div class="v2-stitle"><h2>التثبيت · Установка</h2></div>
      <div class="v2-glass" style="padding:14px 15px;line-height:1.9;font-size:12.5px;color:#b8c4be">
        <div style="font-weight:800;color:#e1e3e4;margin-bottom:4px">بالعربية</div>
        ١. اضغط «تحميل APK» وانتظر انتهاء التحميل.<br>
        ٢. افتح الملف من إشعار التحميل أو من مجلد «التنزيلات».<br>
        ٣. سيطلب أندرويد السماح بالتثبيت من هذا المصدر: اضغط «الإعدادات» ثم فعّل «السماح من هذا المصدر»، ثم ارجع واضغط «تثبيت».<br>
        ٤. عند أول فتح اسمح بالإشعارات، واسمح بالمنبهات الدقيقة (Alarms &amp; reminders) حتى يعمل الأذان في وقته والتطبيق مغلق.<br>
        ٥. من داخل التطبيق: «الإعدادات» ← لتشغيل/إيقاف الأذان، وتحديد فاصل التذكير «صلّ على محمد ﷺ».
        <div style="height:1px;background:rgba(255,255,255,0.07);margin:12px 0"></div>
        <div style="font-weight:800;color:#e1e3e4;margin-bottom:4px">По-русски</div>
        1. Нажмите «Скачать APK» и дождитесь загрузки.<br>
        2. Откройте файл из уведомления или из папки «Загрузки».<br>
        3. Android попросит разрешить установку из этого источника: «Настройки» → включите «Разрешить из этого источника» → «Установить».<br>
        4. При первом запуске разрешите уведомления и точные будильники (Alarms &amp; reminders), иначе азан не сработает при закрытом приложении.<br>
        5. В приложении: «Настройки» — включение азана и интервал напоминания «Салават».
      </div>

      <div class="v2-stitle"><h2>ماذا يفعل التطبيق · Что умеет</h2></div>
      <div class="v2-glass">
        <div class="v2-dua-item"><span class="ms fill" style="color:#7ed7b7">volume_up</span><div><div class="t">الأذان في وقته · Азан по времени</div><div class="s">يعمل والتطبيق مغلق · Работает при закрытом приложении</div></div></div>
        <div class="v2-dua-item"><span class="ms fill" style="color:#7ed7b7">stop_circle</span><div><div class="t">إيقاف بضغطة · Остановка нажатием</div><div class="s">أي لمسة على الشاشة أو زر الصوت · Касание экрана или кнопка громкости</div></div></div>
        <div class="v2-dua-item"><span class="ms fill" style="color:#e9c176">favorite</span><div><div class="t">صلّ على محمد ﷺ</div><div class="s">تذكير كل ١٠ دقائق، يمكن تغييره أو إيقافه · Каждые 10 минут, можно изменить</div></div></div>
        <div class="v2-dua-item"><span class="ms fill" style="color:#bdc9c2">system_update</span><div><div class="t">تحديث تلقائي · Автообновление</div><div class="s">عند فتح التطبيق يتحقق من إصدار جديد · Проверка новой версии при запуске</div></div></div>
      </div>

      <div style="font-size:11.5px;color:#6f7c76;line-height:1.8;margin-top:14px">
        التحديثات تُثبَّت بنفس التوقيع، لذا لن يطلب منك إزالة التطبيق. أول مرة فقط تحتاج السماح بالتثبيت من هذا المصدر.<br>
        Обновления подписаны тем же ключом, поэтому удалять приложение не нужно. Разрешение на установку из этого источника нужно только один раз.
      </div>
    </div>
    ${bottomNav('more')}
  </div>
</div>
<script>
(function () {
  fetch('/app/version.json', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (v) {
      var el = document.getElementById('app-version');
      var size = document.getElementById('app-size');
      var dl = document.getElementById('app-download');
      if (v && v.versionName) {
        el.textContent = 'الإصدار · Версия ' + v.versionName + ' (' + v.versionCode + ')';
      } else {
        el.textContent = 'أحدث إصدار متاح على صفحة الإصدارات · Последняя версия на странице релизов';
      }
      if (v && v.apkUrl) dl.href = v.apkUrl;
      if (v && v.sizeBytes) size.textContent = (Math.round(v.sizeBytes / 1048576 * 10) / 10) + ' MB';
    })
    .catch(function () { });
})();
</script>`,
      'more'
    )
  )
)

app.get('/more', (c) => {
  const rm = ramadanInfo()
  return c.html(
    renderPage(
      'Noor Prayer Times - More',
      `
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div><h1 class="sm" data-i18n="more">More</h1></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div>
    </header>
    <div class="v2-body">
      <div class="v2-glass" style="padding:14px 15px;display:flex;align-items:center;gap:12px">
        <div style="width:44px;height:44px;border-radius:12px;background:rgba(126,215,183,0.12);border:1px solid rgba(126,215,183,0.3);display:flex;align-items:center;justify-content:center">
          <span class="ms fill" style="color:#7ed7b7;font-size:24px">mosque</span></div>
        <div><div style="font-size:14px;font-weight:800">Noor Prayer Times</div>
          <div style="font-size:10.5px;color:#8fa39b;margin-top:2px;font-weight:600"><span data-i18n="city">Nizhny Novgorod</span> &middot; <span data-i18n="timezoneLabel">Moscow Time</span></div></div>
      </div>

      <div class="v2-stitle"><h2 data-i18n="prayerSection">Prayer</h2></div>
      <div class="v2-glass">
        <a class="v2-dua-item" href="/schedule"><span class="ms fill" style="color:#7ed7b7">calendar_month</span><div><div class="t" data-i18n="monthlySchedule">Monthly Schedule</div><div class="s" data-i18n="scheduleSub">From the mosque sheet</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
        <a class="v2-dua-item" href="/notifications"><span class="ms fill" style="color:#7ed7b7">notifications</span><div><div class="t" data-i18n="notifications">Notifications</div><div class="s" data-i18n="notifSub">Vibration and reminders</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
      </div>

      <div class="v2-stitle"><h2 data-i18n="contentSection">Content</h2></div>
      <div class="v2-glass">
        <a class="v2-dua-item" href="/quran"><span class="ms fill" style="color:#e9c176">menu_book</span><div><div class="t" data-i18n="quran">Quran</div><div class="s" data-i18n="quranSub">Mushaf pages</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
        <a class="v2-dua-item" href="/adhkar"><span class="ms fill" style="color:#e9c176">wb_sunny</span><div><div class="t" data-i18n="adhkar">Adhkar</div><div class="s" data-i18n="adhkarSub">9 sets</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
        <a class="v2-dua-item" href="/duas"><span class="ms fill" style="color:#e9c176">volunteer_activism</span><div><div class="t" data-i18n="duas">Duas</div><div class="s" data-i18n="duasSub">Rizq, ease, distress</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
      </div>

      <script defer src="/more/noor-app.js"></script>
      <div class="v2-stitle"><h2 data-i18n="appSection">App</h2></div>
      <div class="v2-glass">
        <div class="v2-dua-item"><span class="ms fill" style="color:#bdc9c2">nightlight</span><div><div class="t" data-i18n="ramadanMode">Ramadan mode</div><div class="s" data-i18n="ramadanModeSub">Automatic, in season</div></div><span style="font-size:11px;font-weight:800;color:${rm.active ? '#e9c176' : '#7ed7b7'}" data-i18n="${rm.active ? 'ramadanOn' : 'ramadanAuto'}">${rm.active ? 'ON' : 'AUTO'}</span></div>
        <div class="v2-dua-item" id="more-language" style="cursor:pointer"><span class="ms fill" style="color:#bdc9c2">language</span><div><div class="t" data-i18n="language">Language</div><div class="s" id="more-language-value">RU</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></div>
        <a class="v2-dua-item" href="/admin"><span class="ms fill" style="color:#bdc9c2">dashboard_customize</span><div><div class="t" data-i18n="admin">Admin</div><div class="s" data-i18n="adminSub">Prayer sheet &amp; data</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
        <a class="v2-dua-item" href="/app"><span class="ms fill" style="color:#bdc9c2">android</span><div><div class="t">تطبيق الأندرويد · Приложение</div><div class="s">تحميل APK · Скачать APK</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></a>
        <div class="v2-dua-item" id="noor-app-settings" style="cursor:pointer;display:none"><span class="ms fill" style="color:#bdc9c2">settings</span><div><div class="t">إعدادات التطبيق · Настройки приложения</div><div class="s">الأذان، التذكير، الإشعارات</div></div><span class="ms" style="color:#5f6b66">chevron_right</span></div>
      </div>
    </div>
    ${bottomNav('more')}
  </div>
</div>`,
      'more'
    )
  )
})

// The Android shell injects window.NoorApp; reveal its settings row only there.
app.get('/more/noor-app.js', (c) => {
  c.header('Content-Type', 'application/javascript; charset=utf-8')
  c.header('Cache-Control', 'public, max-age=300')
  return c.body(
    "try{if(window.NoorApp){var el=document.getElementById('noor-app-settings');" +
    "if(el){el.style.display='flex';el.addEventListener('click',function(){window.NoorApp.openSettings();});}}}catch(e){}"
  )
})

function soonPage(titleKey: string, title: string, bodyKey: string, body: string, active: string) {
  return (c: any) =>
    c.html(
      renderPage(
        `Noor Prayer Times - ${title}`,
        `
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr"><div><h1 class="sm" data-i18n="${titleKey}">${title}</h1></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div></header>
    <div class="v2-body">
      <div class="v2-glass" style="padding:22px 18px;text-align:center">
        <span class="ms" style="font-size:34px;color:#e9c176">auto_awesome</span>
        <div style="font-size:15px;font-weight:800;margin-top:10px" data-i18n="${titleKey}">${title}</div>
        <div style="font-size:12.5px;color:#9fb0a8;margin-top:6px;line-height:1.6" data-i18n="${bodyKey}">${body}</div>
      </div>
    </div>
    ${bottomNav(active)}
  </div>
</div>`,
        active
      )
    )
}

// ── Quran (Quran.com API v4 — page geometry, juz/hizb per page) ──────────────
const QURAN_API = 'https://api.quran.com/api/v4'
const quranCache = new Map<string, { at: number; data: any }>()

async function quranGet(path: string): Promise<any> {
  const hit = quranCache.get(path)
  if (hit && Date.now() - hit.at < 6 * 60 * 60 * 1000) return hit.data
  const res = await fetch(`${QURAN_API}${path}`, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`Quran API ${res.status}`)
  const data = await res.json()
  quranCache.set(path, { at: Date.now(), data })
  return data
}

function arabicNumber(n: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']
  return String(n).split('').map((d) => digits[Number(d)] ?? d).join('')
}

const MUSHAF_CSS = `<style>
.mushaf{position:relative;border-radius:14px;padding:14px 12px 10px;
  background:linear-gradient(180deg,rgba(233,193,118,0.05),rgba(255,255,255,0.02));
  border:1px solid rgba(233,193,118,0.30);
  box-shadow:0 14px 40px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(233,193,118,0.08)}
.mushaf .mband{display:flex;align-items:center;justify-content:center;gap:10px;margin:2px 0 10px}
.mushaf .mband .bn{font-family:'Amiri',serif;font-size:16px;font-weight:700;color:#f0d9a6;letter-spacing:.5px;
  padding:5px 16px;border-radius:8px;background:rgba(233,193,118,0.12);border:1px solid rgba(233,193,118,0.35)}
.mushaf .bism{text-align:center;font-family:'Amiri',serif;font-size:16px;color:#e9c176;margin:2px 0 8px}
.mushaf .mtext{font-family:'Amiri',serif;font-size:21px;line-height:2.05;color:#f4f7f5;text-align:justify;
  text-align-last:center;direction:rtl;padding:0 4px}
.mushaf .anum{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;
  padding:0 5px;margin:0 5px;border-radius:50%;border:1px solid rgba(233,193,118,0.55);color:#e9c176;
  font-family:'Amiri',serif;font-size:15.5px;font-weight:700;vertical-align:middle;direction:rtl}
.mushaf .mfoot{display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding-top:8px;
  border-top:1px solid rgba(233,193,118,0.18);font-size:10.5px;color:#8fa39b;font-weight:600}
.mushaf .mfoot .pg{font-size:11px;font-weight:800;color:#e9c176}
.pnav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.pnav a,.pnav span{flex:1;text-align:center;font-size:12px;font-weight:800;text-decoration:none;color:#7ed7b7;
  padding:11px 8px;border-radius:11px;background:rgba(126,215,183,0.10);border:1px solid rgba(126,215,183,0.28)}
.pnav .off{color:#5f6b66;background:rgba(255,255,255,0.03);border-color:rgba(255,255,255,0.07)}
.srow2{display:flex;align-items:center;gap:12px;padding:9px 12px;border-bottom:1px solid rgba(255,255,255,0.045);
  text-decoration:none;color:inherit}
.srow2:last-child{border-bottom:0}
.srow2 .num{width:30px;flex:0 0 30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:11px;
  font-weight:800;color:#7ed7b7}
.srow2 .nm{flex:1;min-width:0}
.srow2 .nm b{font-size:13.5px;font-weight:700;display:block}
.srow2 .nm span{font-size:10px;color:#8fa39b;margin-top:2px;display:block;font-weight:600}
.srow2 .ar2{font-family:'Amiri',serif;font-size:17px;color:#e9c176;direction:rtl;white-space:nowrap}
.qsearch{display:flex;align-items:center;gap:9px;padding:11px 14px;border-radius:12px;background:rgba(255,255,255,0.05);
  border:1px solid rgba(255,255,255,0.07);color:#8fa39b;margin-bottom:10px}
.qsearch .ms{font-size:19px}
.qsearch input{flex:1;background:none;border:none;outline:none;color:#e1e3e4;font-family:inherit;font-size:13.5px}
.qsearch input::placeholder{color:#8fa39b}
</style>`

app.get('/quran', async (c) => {
  let chapters: any[] = []
  let chaptersRu: any[] = []
  let failed = false
  try {
    const [ar, ru] = await Promise.all([
      quranGet('/chapters?language=ar'),
      quranGet('/chapters?language=ru').catch(() => ({ chapters: [] })),
    ])
    chapters = ar.chapters || []
    chaptersRu = ru.chapters || []
  } catch {
    failed = true
  }
  const ruName = (id: number) => chaptersRu.find((x: any) => x.id === id)?.translated_name?.name || ''
  const rows = chapters
    .map((ch) => {
      const startPage = (ch.pages && ch.pages[0]) || 1
      return `<a class="srow2" href="/quran/page/${startPage}" data-n="${ch.id}" data-ar="${ch.name_arabic}" data-en="${ch.name_simple} ${ch.translated_name?.name || ''} ${ruName(ch.id)}">
        <span class="num">${ch.id}</span>
        <span class="nm"><b>${ch.name_simple}</b><span data-translation="${ch.translated_name?.name || ''}" data-translation-ru="${ruName(ch.id)}" data-ayahs="${ch.verses_count}" data-place="${ch.revelation_place === 'makkah' ? 'makkah' : 'madinah'}">${ch.translated_name?.name || ''} · ${ch.verses_count} ayahs · ${ch.revelation_place === 'makkah' ? 'Makkah' : 'Madinah'}</span></span>
        <span class="ar2">${ch.name_arabic}</span>
      </a>`
    })
    .join('')

  return c.html(
    renderPage(
      'Noor Prayer Times - Quran',
      `${MUSHAF_CSS}
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div><h1 class="sm" data-i18n="quran">Quran</h1><div class="v2-sub" data-i18n="mushafSub">Mushaf · 604 pages</div></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div>
    </header>
    <div class="v2-body">
      ${
        failed
          ? `<div class="v2-glass" style="padding:20px"><div class="v2-empty" data-i18n="quranLoadError">The Quran text could not be loaded right now. Try again in a moment.</div></div>`
          : `<div class="qsearch"><span class="ms">search</span>
        <input id="q-search" type="search" autocomplete="off" placeholder="Search surah" data-i18n-placeholder="searchSurah">
      </div>
      <div class="v2-glass" id="q-list">${rows}</div>
      <div class="v2-empty" id="q-empty" hidden data-i18n="noSurahFound">No surah found.</div>
      <script>
        (function () {
          var input = document.getElementById('q-search');
          var list = document.getElementById('q-list');
          if (!input || !list) return;
          var rows = Array.prototype.slice.call(list.querySelectorAll('.srow2'));
          var empty = document.getElementById('q-empty');
          function norm(s) {
            return (s || '').toLowerCase()
              .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '')
              .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
              .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647').trim();
          }
          function apply() {
            var q = norm(input.value);
            var shown = 0;
            rows.forEach(function (row) {
              var hay = norm(row.getAttribute('data-ar') + ' ' + row.getAttribute('data-en') + ' ' + row.getAttribute('data-n'));
              var ok = !q || hay.indexOf(q) !== -1;
              row.style.display = ok ? '' : 'none';
              if (ok) shown++;
            });
            if (empty) empty.hidden = shown !== 0;
          }
          input.addEventListener('input', apply);
        })();
      </script>`
      }
    </div>
    ${bottomNav('quran')}
  </div>
</div>`,
      'quran'
    )
  )
})

app.get('/quran/page/:n', async (c) => {
  const raw = parseInt(c.req.param('n') || '1', 10)
  const page = Math.min(Math.max(Number.isFinite(raw) ? raw : 1, 1), 604)
  let verses: any[] = []
  let chapters: any[] = []
  let failed = false
  try {
    const [v, ch] = await Promise.all([
      quranGet(`/verses/by_page/${page}?fields=text_uthmani&words=false&per_page=60`),
      quranGet('/chapters?language=ar'),
    ])
    verses = v.verses || []
    chapters = ch.chapters || []
  } catch {
    failed = true
  }

  const chapterName = (id: number) => chapters.find((x) => x.id === id)?.name_arabic || ''
  // group the page's verses by surah so each new surah gets its own band
  const blocks: { surah: number; items: any[] }[] = []
  for (const v of verses) {
    const surah = Number(String(v.verse_key).split(':')[0])
    const last = blocks[blocks.length - 1]
    if (last && last.surah === surah) last.items.push(v)
    else blocks.push({ surah, items: [v] })
  }

  const body = blocks
    .map((b) => {
      const showBism = !(b.surah === 9) && !(b.surah === 1 && b.items[0].verse_number === 1)
      const text = b.items
        .map((v) => `${v.text_uthmani} <span class="anum" data-ayah="${v.verse_number}" title="Ayah ${v.verse_number}">${arabicNumber(v.verse_number)}</span>`)
        .join(' ')
      return `<div class="mushaf" style="margin-bottom:10px">
        <div class="mband"><span class="bn">سورة ${chapterName(b.surah)}</span></div>
        ${showBism ? '<div class="bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>' : ''}
        <div class="mtext">${text}</div>
        <div class="mfoot"><span>${verses[0]?.juz_number ? 'الجزء ' + arabicNumber(verses[0].juz_number) : ''}</span>
          <span class="pg">${arabicNumber(page)}</span>
          <span>${verses[0]?.hizb_number ? 'الحزب ' + arabicNumber(verses[0].hizb_number) : ''}</span></div>
      </div>`
    })
    .join('')

  const surahLabel = blocks.map((b) => chapterName(b.surah)).filter(Boolean).join(' · ')

  return c.html(
    renderPage(
      `Noor Prayer Times - Quran page ${page}`,
      `${MUSHAF_CSS}
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr" style="padding-bottom:8px">
      <a class="v2-back" href="/quran"><span class="ms" style="font-size:20px">arrow_back</span></a>
      <div style="text-align:center;flex:1">
        <div style="font-size:15px;font-weight:800">${surahLabel || 'المصحف'}</div>
        <div class="v2-sub" data-juz="${verses[0]?.juz_number || ''}" data-quran-page="${page}">${verses[0]?.juz_number ? 'Juz ' + verses[0].juz_number + ' · ' : ''}Page ${page} / 604</div>
      </div>
      <div class="v2-hact"><span class="ms" style="font-size:21px">bookmark_border</span></div>
    </header>
    <div class="v2-body">
      ${failed ? '<div class="v2-glass" style="padding:20px"><div class="v2-empty" data-i18n="quranPageError">This page could not be loaded right now.</div></div>' : body}
      <div class="pnav">
        ${page > 1 ? `<a href="/quran/page/${page - 1}" data-i18n="previous">‹ Previous</a>` : '<span class="off" data-i18n="previous">‹ Previous</span>'}
        <span style="flex:0 0 auto;background:none;border:none;color:#bdc9c2">${page} / 604</span>
        ${page < 604 ? `<a href="/quran/page/${page + 1}" data-i18n="next">Next ›</a>` : '<span class="off" data-i18n="next">Next ›</span>'}
      </div>
    </div>
    ${bottomNav('quran')}
  </div>
</div>`,
      'quran'
    )
  )
})

const DUAS_CSS = `<style>
.dua-hero{border-radius:16px;padding:18px;background:linear-gradient(150deg,rgba(233,193,118,0.13),rgba(126,215,183,0.04));
  border:1px solid rgba(233,193,118,0.3)}
.dua-hero .aar{font-family:'Amiri',serif;direction:rtl;text-align:center;font-size:22px;line-height:2;color:#fdf6e8}
.metarow{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 14px;border-bottom:1px solid rgba(255,255,255,0.05)}
.metarow:last-child{border-bottom:0}
.metarow .k{font-size:12px;color:#8fa39b;font-weight:600;flex:0 0 auto}
.metarow .v{font-size:12.5px;font-weight:700;color:#dfe4e2;text-align:right}
.duasrc{padding:11px 14px;font-size:10.5px;color:#7f8d87;font-weight:600;text-align:center;border-top:1px solid rgba(255,255,255,0.05)}
</style>`

app.get('/duas', (c) => c.html(renderPage('Noor Prayer Times - Duas', `${DUAS_CSS}
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr">
      <div><h1 class="sm" data-i18n="duas">Duas</h1><div class="v2-sub" data-i18n="duasSub2">From the Quran and the Sunnah</div></div>
      <div class="v2-hact"><div id="lang-switcher" class="v2-lang"></div></div>
    </header>
    <div class="v2-body">
      <div class="v2-glass" id="dua-list"><div class="v2-empty" data-i18n="loading">Loading...</div></div>
      <div class="v2-empty" id="dua-attr" style="text-align:center;font-size:10.5px"></div>
    </div>
    ${bottomNav('duas')}
  </div>
</div>
`, 'duas')))

app.get('/duas/:id', (c) => c.html(renderPage('Noor Prayer Times - Dua', `${DUAS_CSS}
<div class="v2">
  <div class="v2-inner">
    <header class="v2-hdr" style="padding-bottom:8px">
      <a class="v2-back" href="/duas"><span class="ms" style="font-size:20px">arrow_back</span></a>
      <div style="text-align:center;flex:1"><div style="font-size:15px;font-weight:800" id="dua-title">&nbsp;</div>
        <div class="v2-sub" id="dua-cat"></div></div>
      <div class="v2-hact"><span class="ms" style="font-size:21px">bookmark_border</span></div>
    </header>
    <div class="v2-body" data-dua-id="${c.req.param('id')}">
      <div id="dua-body"><div class="v2-empty" data-i18n="loading">Loading...</div></div>
    </div>
    ${bottomNav('duas')}
  </div>
</div>
`, 'duas')))

app.get('/schedule', (c) => {
  return c.html(
    renderPage(
      'Noor Prayer Times - Schedule',
      `
<div class="min-h-screen relative overflow-x-hidden selection:bg-primary/30 selection:text-primary" style="background:#111415">
  <div class="fixed inset-0 pointer-events-none z-[-1] bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-[#314f46]/20 via-[#111415] to-[#111415]"></div>
  ${dashboardTopBar()}
  <main class="pt-6 pb-[100px] lg:pb-12 px-5 md:px-8 max-w-[1200px] mx-auto min-h-screen flex flex-col page-enter">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 mt-4">
      <div>
        <h2 class="text-[24px] leading-8 font-semibold mb-2" data-i18n="monthlySchedule">Monthly Schedule</h2>
        <div class="flex items-center gap-1 text-[#bdc9c2]">
          <span class="material-symbols-outlined text-[18px]">location_on</span>
          <span data-i18n="city">Nizhny Novgorod</span>
        </div>
      </div>
      <div class="flex items-center gap-6 glass-panel rounded-full px-6 py-2 w-fit">
        <button type="button" id="prev-month" class="text-[#bdc9c2] hover:text-primary transition-colors flex items-center"><span class="material-symbols-outlined">chevron_left</span></button>
        <span id="month-label" class="text-[20px] leading-7 font-semibold min-w-[180px] text-center"></span>
        <button type="button" id="next-month" class="text-[#bdc9c2] hover:text-primary transition-colors flex items-center"><span class="material-symbols-outlined">chevron_right</span></button>
      </div>
    </div>
    <div class="glass-panel rounded-xl overflow-hidden flex-1 flex flex-col shadow-lg">
      <div class="overflow-x-auto w-full flex-1">
        <table class="w-full text-left border-collapse min-w-[800px]">
          <thead class="sticky top-0 z-20 bg-surface/90 backdrop-blur-xl border-b border-white/10 shadow-sm">
            <tr>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="date">Date</th>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="fajr">Fajr</th>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="dhuhr">Dhuhr</th>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="asr">Asr</th>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="maghrib">Maghrib</th>
              <th class="py-5 px-6 text-[14px] leading-5 font-medium text-[#bdc9c2] whitespace-nowrap" data-i18n="isha">Isha</th>
            </tr>
          </thead>
          <tbody id="schedule-body" class="divide-y divide-white/[0.05]">
            <tr><td colspan="6" class="py-8 px-6 text-[#bdc9c2]" data-i18n="loading">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
  ${footer()}
  ${bottomNav('schedule')}
</div>`,
      'schedule'
    )
  )
})

app.get('/notifications', (c) => {
  return c.html(
    renderPage(
      'Noor Prayer Times - Notifications',
      `
<div class="min-h-screen relative overflow-hidden selection:bg-primary/30" style="background:#111415">
  <div class="absolute inset-0 z-0 pointer-events-none overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-[#00513d]/20 via-[#111415] to-[#111415]"></div>
  ${dashboardTopBar()}
  <main class="flex-1 flex flex-col relative z-10 overflow-hidden">
    <div class="flex-1 overflow-y-auto pb-20 md:pb-12">
      <div class="max-w-[1200px] mx-auto px-5 py-6 md:py-12 flex flex-col gap-6 page-enter">
        <div class="mb-3">
          <h1 class="text-[24px] leading-8 font-semibold" data-i18n="notifTitle">Notification Settings</h1>
          <p class="text-[#bdc9c2] mt-1" data-i18n="notifSubtitle">Manage your prayer reminders.</p>
        </div>

        <div class="bg-primary/10 backdrop-blur-xl border border-white/10 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative overflow-hidden">
          <div class="absolute -top-10 -right-10 w-32 h-32 bg-primary/20 rounded-full blur-3xl pointer-events-none"></div>
          <div class="flex items-start sm:items-center gap-3 relative z-10">
            <div class="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-primary icon-filled">notifications_active</span></div>
            <div>
              <h2 class="text-[20px] leading-7 font-semibold" data-i18n="enableNotifTitle">Enable System Notifications</h2>
              <p id="permission-status" class="text-[#bdc9c2] text-[14px] leading-5 font-medium mt-1" data-i18n="permDefault">Permission not requested yet</p>
            </div>
          </div>
          <button type="button" id="ask-permission-btn" onclick="window.NoorApp.askNotifPermission()" class="shrink-0 bg-primary text-[#00382a] text-[14px] font-medium px-6 py-2.5 rounded-lg hover:opacity-90 transition-colors shadow-[0_10px_30px_rgba(45,139,111,0.2)] relative z-10" data-i18n="allowAccess">Allow Access</button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-3">
          <div class="lg:col-span-12 flex flex-col gap-3">
            <h3 class="text-[12px] leading-4 font-semibold uppercase tracking-widest text-[#bdc9c2]" data-i18n="dailyPrayers">Daily Prayers</h3>
            <div id="notif-prayer-list"></div>
          </div>
        </div>
      </div>
    </div>
  </main>
  ${footer()}
  ${bottomNav('more')}
</div>`,
      'notifications'
    )
  )
})

app.get('/admin', (c) => {
  return c.html(
    renderPage(
      'Noor Prayer Times - Admin',
      `
<div class="flex min-h-screen" style="background:#111415;background-image:radial-gradient(circle at center,rgba(126,215,183,0.05) 0%,transparent 70%)">
  <main class="flex-1 w-full pb-24 md:pb-0">
    ${dashboardTopBar()}
    <div class="max-w-[1200px] mx-auto px-5 py-12 space-y-6 page-enter">
      <div class="mb-12">
        <h2 class="text-[24px] leading-8 font-semibold mb-2" data-i18n="uploadSchedule">Upload Schedule</h2>
        <p class="text-[#bdc9c2]" data-i18n="uploadSubtitle">Securely import monthly prayer times via CSV format.</p>
      </div>

      <div id="admin-login">
        <form id="login-form" class="glass-panel rounded-xl p-6 max-w-xl" onsubmit="return window.NoorAdmin.login(event)">
          <h3 class="text-[20px] leading-7 font-semibold mb-2" data-i18n="adminAccessTitle">Admin Access</h3>
          <p class="text-[#bdc9c2] mb-4" data-i18n="adminAccessBody">Enter the admin password to unlock uploads and data management.</p>
          <label class="block text-[#bdc9c2] mb-2" data-i18n="passwordLabel">Admin Password</label>
          <input type="password" id="admin-password" autocomplete="current-password" class="w-full border border-white/10 rounded-lg px-4 py-3 focus:outline-none focus:border-primary" style="background:#191c1d;color:#e1e3e4" required>
          <p id="login-error" class="mt-3 text-[#ffb4ab] hidden"></p>
          <button type="submit" class="mt-4 bg-primary text-[#00382a] px-6 py-2 rounded-full text-[14px] font-medium shadow-[0_10px_30px_rgba(126,215,183,0.3)] hover:opacity-90 transition-colors" data-i18n="unlockDashboard">Unlock Dashboard</button>
        </form>
      </div>

      <div id="admin-dashboard" class="hidden">
        <div class="flex justify-end mb-4">
          <button type="button" onclick="window.NoorAdmin.logout()" class="text-[#bdc9c2] hover:text-primary transition-colors text-sm" data-i18n="logout">Log Out</button>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="lg:col-span-2 glass-panel rounded-xl p-6 flex flex-col items-center justify-center border-2 border-dashed border-primary/30 hover:border-primary/60 transition-colors min-h-[300px] relative">
            <input type="file" id="csv-file" accept=".csv" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" title="Upload CSV">
            <div class="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4"><span class="material-symbols-outlined text-primary text-4xl">cloud_upload</span></div>
            <h3 class="text-[20px] leading-7 font-semibold mb-2" data-i18n="dragDrop">Drag & Drop CSV File</h3>
            <p class="text-[#bdc9c2] mb-4 text-center" data-i18n="uploadHint">or click to browse. Expected: date, fajr, dhuhr, asr, maghrib, isha, city</p>
            <span id="selected-file" class="bg-primary text-[#00382a] px-6 py-2 rounded-full text-[14px] font-medium" data-i18n="selectFile">Select File</span>
          </div>
          <div class="space-y-6">
            <div class="glass-panel rounded-lg p-4 border-l-4 border-l-primary flex items-start gap-3 bg-primary/5">
              <span class="material-symbols-outlined text-primary icon-filled">check_circle</span>
              <div><h4 class="text-[14px] font-medium mb-1" data-i18n="uploadSuccessful">Upload Successful</h4><p id="upload-status" class="text-[12px] text-[#bdc9c2]" data-i18n="waitingUpload">Waiting for upload...</p></div>
            </div>
            <div class="glass-panel rounded-xl p-6">
              <h3 class="text-[20px] leading-7 font-semibold mb-4" data-i18n="manageData">Manage Data</h3>
              <p class="text-[12px] text-[#bdc9c2] mb-4" data-i18n="manageHint">Remove existing months to prevent conflicts.</p>
              <div id="months-list" class="space-y-3"><p class="text-[#bdc9c2]" data-i18n="noMonths">No uploaded months found yet.</p></div>
            </div>
          </div>
        </div>
        <div class="flex gap-3 mt-4">
          <button type="button" onclick="window.NoorAdmin.upload('preview')" class="px-4 py-2 rounded-lg border border-[#88938d]/50 text-[#bdc9c2] text-[12px] font-semibold hover:bg-[#323536] transition-colors" data-i18n="previewCsv">Preview CSV</button>
          <button type="button" id="commit-btn" onclick="window.NoorAdmin.upload('commit')" class="px-4 py-2 rounded-lg bg-primary text-[#00382a] text-[12px] font-semibold hover:opacity-90 transition-colors" data-i18n="confirmSave">Confirm &amp; Save</button>
        </div>
        <div class="glass-panel rounded-xl p-6 mt-12 overflow-x-auto">
          <h3 class="text-[20px] leading-7 font-semibold mb-6" data-i18n="dataPreview">Data Preview</h3>
          <table class="w-full text-left border-collapse"><thead><tr class="border-b border-white/10">
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="date">Date</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="fajr">Fajr</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="dhuhr">Dhuhr</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="asr">Asr</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="maghrib">Maghrib</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="isha">Isha</th>
            <th class="py-3 px-4 text-[14px] text-[#bdc9c2]" data-i18n="cityLabel">City</th>
          </tr></thead><tbody id="preview-body" class="text-base">
            <tr class="border-b border-white/5"><td class="py-3 px-4 text-[#bdc9c2]" data-i18n="waitingUpload">Waiting for upload...</td><td class="py-3 px-4 text-[#bdc9c2]">-</td><td class="py-3 px-4 text-[#bdc9c2]">-</td><td class="py-3 px-4 text-[#bdc9c2]">-</td><td class="py-3 px-4 text-[#bdc9c2]">-</td><td class="py-3 px-4 text-[#bdc9c2]">-</td><td class="py-3 px-4 text-[#bdc9c2]">-</td></tr>
          </tbody></table>
        </div>
        <div id="error-section" class="hidden glass-panel rounded-xl p-6 mt-6"><h3 class="text-[20px] leading-7 font-semibold mb-4" data-i18n="rowErrors">Row-level Errors</h3><div id="error-list" class="space-y-2"></div></div>
      </div>
    </div>
  </main>
  ${bottomNav('admin')}
  ${footer()}
</div>`,
      'admin'
    )
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// Vercel export — Vercel natively detects Hono apps exported as default.
// No `handle()` wrapper, no `(req, res)` adapter, no `export const config`
// needed: Vercel detects the framework, sets Node.js runtime, and calls
// `app.fetch(request)` for us.
//   https://vercel.com/docs/frameworks/backend/hono
// ─────────────────────────────────────────────────────────────────────────────
export default app
