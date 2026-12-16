/**
 * Host half of the session PDF export: one authenticated route that renders a
 * session transcript and returns it as a PDF, falling back to print-ready HTML
 * when no Chromium-family browser is available to print it.
 *
 * The renderer and the browser printer are imported lazily with a modification
 * stamp in the URL, so editing those files changes the next export without
 * restarting DeepSeek Harness.
 */

import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const name = 'session-pdf-export'
export const inject = ['connection']

/** Document-relative route the browser calls; Connection enforces Host and session checks. */
const ROUTE = '/api/session.pdf'

/** Lazily imported sibling modules, keyed by name and current file stamp. */
const modules = new Map()

/**
 * Import one sibling module, reloading it when its file changes on disk.
 * @param name - module base name without the extension.
 * @returns the module namespace.
 */
async function loadModule(name) {
  const url = new URL(`./${name}.js`, import.meta.url)
  let stamp = 'missing'
  try {
    stamp = String((await stat(fileURLToPath(url))).mtimeMs)
  } catch {
    // Keep the previous generation when the file cannot be stat'ed.
  }
  const cached = modules.get(name)
  if (cached !== undefined && cached.stamp === stamp) return cached.value
  const value = await import(`${url.href}?v=${encodeURIComponent(stamp)}`)
  modules.set(name, { stamp, value })
  return value
}

/**
 * Register the session PDF route.
 * @param ctx - Host context carrying the Connection service.
 * @param config - optional row config: `includeTools` (default false) and
 *   `answerOnly` (default true, one final reply per turn).
 */
export function apply(ctx, config) {
  const settings = config !== null && typeof config === 'object' ? config : {}
  const connection = Reflect.get(ctx, 'connection')
  if (connection === undefined || connection === null || typeof connection.fetch?.register !== 'function') return
  ctx.effect(() => connection.fetch.register({
    path: ROUTE,
    methods: ['GET', 'HEAD'],
    requestBody: 'buffered',
    fetch: request => handle(ctx, request, settings),
  }), 'session-pdf: route')
}

/**
 * Read workspace, preset and creation time for the cover page.
 *
 * A live session's event log need not carry the `session` header event, so the
 * session list is the authoritative source when it is available. Failure here
 * only drops those rows: the transcript renders without them.
 * @param sessionQuery - the session-query service.
 * @param sessionId - session whose metadata is wanted.
 * @returns the fields that could be read.
 */
async function readSessionMeta(sessionQuery, sessionId) {
  try {
    if (typeof sessionQuery.listSessions !== 'function') return {}
    const list = await sessionQuery.listSessions()
    if (!Array.isArray(list)) return {}
    const record = list.find(entry => entry !== null && typeof entry === 'object'
      && String(entry.id ?? entry.sessionId ?? '') === String(sessionId))
    if (record === undefined || record === null) return {}
    return {
      cwd: typeof record.cwd === 'string' ? record.cwd : undefined,
      agentPreset: typeof record.agentPreset === 'string' ? record.agentPreset : undefined,
      createdAt: typeof record.createdAt === 'number' ? record.createdAt : undefined,
    }
  } catch {
    return {}
  }
}

/**
 * Build a download header carrying both an ASCII fallback and the real
 * UTF-8 filename, so a title with an en dash or other non-ASCII character
 * still arrives intact.
 * @param filename - the resolved PDF filename.
 * @returns an attachment content-disposition value.
 */
function contentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

async function handle(ctx, request, settings) {
  const url = new URL(request.url)
  const sessionId = url.searchParams.get('sessionId')
  if (sessionId === null || sessionId === '') {
    return new Response('missing sessionId query parameter', { status: 400 })
  }

  const printer = await loadModule('pdf')
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'x-dsh-session-pdf': printer.canRenderPdf() ? 'pdf' : 'html',
        'cache-control': 'no-store',
      },
    })
  }

  const sessionQuery = ctx.get('sessionQuery')
  if (sessionQuery === undefined || typeof sessionQuery.readSession !== 'function') {
    return new Response('session PDF export is unavailable: missing session-query service', { status: 500 })
  }

  let snapshot
  try {
    snapshot = await sessionQuery.readSession(sessionId)
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'SESSION_QUERY_SESSION_NOT_FOUND') {
      return new Response('session not found', { status: 404 })
    }
    // Other failures stay opaque: the message can carry absolute host paths.
    return new Response('session PDF export failed to read the stored log', { status: 500 })
  }

  const renderer = await loadModule('render')
  const sessionMeta = await readSessionMeta(sessionQuery, sessionId)
  const includeTools = settings.includeTools === true || url.searchParams.get('tools') === '1'
  const answerOnly = settings.answerOnly !== false
  const transcript = renderer.buildTranscript(
    Array.isArray(snapshot?.events) ? snapshot.events : [],
    { includeTools, answerOnly },
  )
  const html = renderer.renderDocument(transcript, { sessionId, exportedAt: Date.now(), session: sessionMeta })
  const wantsHtml = url.searchParams.get('mode') === 'html'

  const filename = renderer.pdfFilename(transcript.title, Date.now(), sessionId)

  if (!wantsHtml && printer.canRenderPdf()) {
    const pdf = await printer.renderPdf(html, transcript.title)
    if (pdf !== null) {
      return new Response(pdf, {
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': contentDisposition(filename),
          'cache-control': 'no-store',
        },
      })
    }
  }

  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-dsh-session-pdf': 'html',
      'x-dsh-session-pdf-detail': (wantsHtml ? 'mode=html' : printer.pdfFailure() || 'unknown').slice(0, 300),
      'cache-control': 'no-store',
    },
  })
}
