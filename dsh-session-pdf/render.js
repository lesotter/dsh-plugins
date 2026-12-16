/**
 * Session transcript rendering: session events -> one self-contained,
 * print-ready HTML document. Owned by the Host plugin; no runtime imports.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Escape text for HTML element content. */
export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/** Escape text for a double-quoted HTML attribute. */
function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", '&#39;')
}

function pad(value) {
  return String(value).padStart(2, '0')
}

/** Format one epoch-millisecond timestamp in the Host's local time. */
function clockOf(time) {
  if (typeof time !== 'number' || !Number.isFinite(time)) return ''
  const date = new Date(time)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Format one epoch-millisecond timestamp as a local calendar date. */
function dateOf(time) {
  if (typeof time !== 'number' || !Number.isFinite(time)) return ''
  const date = new Date(time)
  return `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${clockOf(time)}`
}

/** Concatenate the text parts of one message content array. */
function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter(part => part !== null && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string')
    .map(part => part.text)
    .join('')
}

/** Normalize a tool argument string into pretty JSON when possible. */
function prettyArguments(raw) {
  if (raw === undefined || raw === null) return ''
  if (typeof raw === 'object') return JSON.stringify(raw, null, 2)
  const text = String(raw)
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

/**
 * Group a committed event list into turns of renderable items.
 * @param events - committed session events in seq order.
 * @param options - `includeTools` keeps tool calls and their output;
 *   `answerOnly` keeps just the final assistant reply of each turn.
 * @returns transcript metadata plus ordered turns.
 */
export function buildTranscript(events, options = {}) {
  const includeTools = options.includeTools === true
  const answerOnly = options.answerOnly !== false
  const calls = new Map()
  const turns = []
  let current = null
  let title = ''
  let createdAt = null
  let cwd = ''
  let preset = ''
  let model = ''
  let lastTime = null
  let firstTurn = null
  let lastTurnEnd = null

  const ensureTurn = () => {
    if (current !== null) return current
    current = { number: turns.length + 1, started: null, items: [] }
    turns.push(current)
    return current
  }

  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    if (typeof event.time === 'number') lastTime = event.time
    switch (event.type) {
      case 'session':
        createdAt = typeof event.createdAt === 'number' ? event.createdAt : createdAt
        cwd = typeof event.cwd === 'string' ? event.cwd : cwd
        preset = typeof event.agentPreset === 'string' ? event.agentPreset : preset
        break
      case 'session/title':
        if (typeof event.data?.title === 'string' && event.data.title.length > 0) title = event.data.title
        break
      case 'request/header': {
        const config = event.data?.header?.config
        if (config) model = [config.provider, config.model].filter(Boolean).join('/')
        break
      }
      case 'turn/end':
        if (typeof event.time === 'number') lastTurnEnd = event.time
        break
      case 'turn/start':
        if (firstTurn === null && typeof event.time === 'number') firstTurn = event.time
        current = { number: typeof event.data?.turn === 'number' ? event.data.turn : turns.length + 1, started: event.time ?? null, items: [] }
        turns.push(current)
        break
      case 'user/message': {
        // Only human turns: injected context carries another source kind.
        if (event.data?.source?.kind !== 'user') break
        const text = textOf(event.data.content)
        if (text.trim() === '') break
        ensureTurn().items.push({ kind: 'user', text, time: event.time })
        break
      }
      case 'assistant/message': {
        const content = event.data?.message?.content
        if (!Array.isArray(content)) break
        const texts = []
        for (const part of content) {
          if (part === null || typeof part !== 'object') continue
          if (part.type === 'text' && typeof part.text === 'string' && part.text.trim() !== '') {
            texts.push(part.text)
          } else if (part.type === 'tool-call' && part.id) {
            calls.set(String(part.id), { name: part.name ?? 'tool', args: part.arguments })
          }
        }
        if (texts.length === 0) break
        const turn = ensureTurn()
        const item = { kind: 'assistant', text: texts.join('\n\n'), time: event.time }
        const previous = turn.items[turn.items.length - 1]
        // One turn can hold pre-tool narration plus the real reply: keep the
        // reply, so a question-and-answer document does not carry "let me check".
        if (answerOnly && previous !== undefined && previous.kind === 'assistant') {
          turn.items[turn.items.length - 1] = item
        } else {
          turn.items.push(item)
        }
        break
      }
      case 'tool/call':
        if (event.data?.callId) calls.set(String(event.data.callId), { name: event.data.name ?? 'tool', args: event.data.arguments })
        break
      case 'tool/result': {
        if (!includeTools) break
        const callId = event.data?.toolCallId ?? event.data?.message?.toolCallId
        const call = callId === undefined ? undefined : calls.get(String(callId))
        const result = textOf(event.data?.message?.content)
        const isError = event.data?.message?.isError === true
        if (result.trim() === '' && !isError) break
        ensureTurn().items.push({
          kind: 'tool',
          name: call?.name ?? 'tool',
          args: call?.args,
          result,
          isError,
          time: event.time,
        })
        break
      }
      default:
        break
    }
  }

  const withContent = turns.filter(turn => turn.items.length > 0)
  return {
    title: title || 'Untitled session',
    createdAt,
    lastTime,
    cwd,
    preset,
    model,
    turnStart: firstTurn,
    turnEnd: lastTurnEnd,
    turns: withContent,
    questions: withContent.flatMap(turn => turn.items.filter(item => item.kind === 'user')).map(item => item.text),
    eventCount: events.length,
  }
}

// ---------------------------------------------------------------------------
// Markdown (the subset the model writes) -> HTML
// ---------------------------------------------------------------------------

const INLINE_PATTERN = /(`[^`\n]+`)|(\[[^\]\n]+\]\([^)\s]+\))|(\*\*[^*\n]+\*\*)|((?:^|[\s(])[*_][^*_\n]+[*_](?=[\s).,!?:;]|$))/

/** Render inline Markdown: code, links, bold, italics. */
function inline(text) {
  const out = []
  // A fresh regex per call: nested calls must not disturb an outer scan.
  const scanner = new RegExp(INLINE_PATTERN.source, 'g')
  let last = 0
  let match
  while ((match = scanner.exec(text)) !== null) {
    if (match[0].length === 0) {
      scanner.lastIndex += 1
      continue
    }
    if (match.index > last) out.push(escapeHtml(text.slice(last, match.index)))
    const token = match[0]
    if (match[1]) {
      out.push(`<code>${escapeHtml(token.slice(1, -1))}</code>`)
    } else if (match[2]) {
      const parts = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(token)
      if (parts === null) {
        out.push(escapeHtml(token))
      } else {
        out.push(`<a href="${escapeAttr(parts[2])}">${inline(parts[1])}</a>`)
      }
    } else if (match[3]) {
      out.push(`<strong>${inline(token.slice(2, -2))}</strong>`)
    } else {
      const lead = /^[\s(]/.test(token) ? token[0] : ''
      const body = lead === '' ? token : token.slice(1)
      out.push(`${escapeHtml(lead)}<em>${inline(body.slice(1, -1))}</em>`)
    }
    last = match.index + token.length
  }
  if (last < text.length) out.push(escapeHtml(text.slice(last)))
  return out.join('')
}

const SEPARATOR_CELL = /^:?-{2,}:?$/

function splitRow(row) {
  let body = row.trim()
  if (body.startsWith('|')) body = body.slice(1)
  if (body.endsWith('|')) body = body.slice(0, -1)
  return body.split('|').map(cell => cell.trim())
}

function tableToHtml(rows) {
  const parsed = rows.map(splitRow)
  const body = parsed.filter(row => !(row.length > 0 && row.every(cell => SEPARATOR_CELL.test(cell))))
  if (body.length === 0) return ''
  const [head, ...rest] = body
  const columns = Math.max(...body.map(row => row.length))
  // Fixed layout with content-derived widths: a short "Symptom" column stays
  // short instead of being stretched by one long cell.
  const weights = Array.from({ length: columns }, (_, index) => {
    const longest = Math.max(...body.map(row => (row[index] ?? '').length), 1)
    return Math.min(Math.max(longest, 6), 58)
  })
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const colgroup = `<colgroup>${weights.map(weight => `<col style="width:${(weight * 100 / total).toFixed(1)}%">`).join('')}</colgroup>`
  const headRow = `<thead><tr>${head.map(cell => `<th>${inline(cell)}</th>`).join('')}</tr></thead>`
  const bodyRows = rest.map(row => `<tr>${row.map(cell => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')
  return `<table class="md-table">${colgroup}${headRow}<tbody>${bodyRows}</tbody></table>`
}

/**
 * Render one Markdown document as HTML blocks.
 * @param source - Markdown text, typically one assistant message.
 * @returns HTML string.
 */
export function markdownToHtml(source) {
  const lines = String(source).replaceAll('\r\n', '\n').split('\n')
  const out = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line.trim() === '') {
      index += 1
      continue
    }
    if (line.startsWith('```')) {
      const body = []
      index += 1
      while (index < lines.length && !lines[index].startsWith('```')) {
        body.push(lines[index])
        index += 1
      }
      index += 1
      out.push(`<pre class="md-code"><code>${escapeHtml(body.join('\n'))}</code></pre>`)
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading !== null) {
      const level = Math.min(heading[1].length + 1, 6)
      out.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`)
      index += 1
      continue
    }
    if (line.trim().startsWith('|') && index + 1 < lines.length && splitRow(lines[index + 1]).every(cell => SEPARATOR_CELL.test(cell))) {
      const rows = []
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(lines[index])
        index += 1
      }
      out.push(tableToHtml(rows))
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = []
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(`<li>${inline(lines[index].replace(/^\s*[-*]\s+/, ''))}</li>`)
        index += 1
      }
      out.push(`<ul>${items.join('')}</ul>`)
      continue
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = []
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(`<li>${inline(lines[index].replace(/^\s*\d+\.\s+/, ''))}</li>`)
        index += 1
      }
      out.push(`<ol>${items.join('')}</ol>`)
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      const quoted = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoted.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      out.push(`<blockquote>${markdownToHtml(quoted.join('\n'))}</blockquote>`)
      continue
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      out.push('<hr>')
      index += 1
      continue
    }
    const paragraph = []
    while (
      index < lines.length
      && lines[index].trim() !== ''
      && !/^(#{1,6}\s|```|\s*[-*]\s+|\s*\d+\.\s+|\s*>\s?|\s*\|)/.test(lines[index])
      && !/^\s*(---+|\*\*\*+)\s*$/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    if (paragraph.length === 0) {
      index += 1
      continue
    }
    out.push(`<p>${inline(paragraph.join(' '))}</p>`)
  }
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

const STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0;
  font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  font-size: 9.5pt;
  line-height: 1.45;
  color: #1a1a1a;
}
@page { size: A4; margin: 16mm 17mm 18mm 17mm; }
a { color: #1f4e79; text-decoration: none; }
h1, h2, h3, h4 { color: #1b3a63; line-height: 1.25; margin: 14pt 0 5pt; page-break-after: avoid; }
h2 { font-size: 13pt; border-bottom: 0.6pt solid #e3e7ee; padding-bottom: 3pt; }
h3 { font-size: 11pt; }
h4 { font-size: 10pt; }
p { margin: 0 0 6pt; }
ul, ol { margin: 0 0 6pt; padding-left: 16pt; }
li { margin-bottom: 2.5pt; }
code {
  font-family: Consolas, "Cascadia Mono", "SF Mono", "DejaVu Sans Mono", monospace;
  font-size: 8.4pt;
  background: #f1f3f5;
  border-radius: 2px;
  padding: 0 2px;
}
pre {
  font-family: Consolas, "Cascadia Mono", "SF Mono", "DejaVu Sans Mono", monospace;
  font-size: 7.6pt;
  line-height: 1.32;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
  color: #2b2b2b;
}
pre.md-code { background: #f7f8fa; border: 0.6pt solid #e3e6eb; border-radius: 3px; padding: 5pt 7pt; margin: 0 0 7pt; }
blockquote { margin: 0 0 7pt; padding-left: 8pt; border-left: 2pt solid #d8dee6; color: #333; }
table.md-table { width: 100%; table-layout: fixed; border-collapse: collapse; margin: 0 0 8pt; font-size: 8.6pt; }
table.md-table th, table.md-table td { border: 0.6pt solid #e3e6eb; padding: 3pt 5pt; text-align: left; vertical-align: top; overflow-wrap: break-word; }
table.md-table th { background: #f1f3f5; font-weight: 600; }
hr { border: 0; border-top: 0.6pt solid #e3e7ee; margin: 10pt 0; }

/* cover */
.cover { page-break-after: always; }
.kicker { font-size: 8.5pt; letter-spacing: 0.14em; text-transform: uppercase; color: #6b7280; font-weight: 700; margin-top: 34mm; }
.cover h1 { font-size: 26pt; margin: 8pt 0 4pt; letter-spacing: -0.01em; }
.rule { border-top: 2.4pt solid #1b3a63; margin: 10pt 0 16pt; }
.meta { width: 100%; border-collapse: collapse; font-size: 8.6pt; }
.meta th { text-align: left; color: #6b7280; font-weight: 600; width: 30mm; padding: 2.2pt 0; white-space: nowrap; vertical-align: top; }
.meta td { padding: 2.2pt 0; vertical-align: top; }
.glance { margin-top: 16pt; }
.glance h2 { color: #1b3a63; font-size: 11pt; border: 0; }
.glance ol { padding-left: 16pt; font-size: 8.8pt; }
.glance li { margin-bottom: 3pt; }
.note { margin-top: 18pt; font-size: 7.8pt; font-style: italic; color: #6b7280; }

/* turns */
.turn { page-break-inside: auto; }
.turn + .turn { border-top: 0.8pt solid #e8ebf0; margin-top: 16pt; padding-top: 10pt; }
.turn-head { font-size: 7.4pt; letter-spacing: 0.1em; text-transform: uppercase; color: #9aa3af; font-weight: 700; margin-bottom: 6pt; }
.who { display: block; font-size: 7.2pt; letter-spacing: 0.12em; text-transform: uppercase; color: #1b3a63; font-weight: 700; margin-bottom: 2pt; }

.user {
  background: #eef3fa;
  border-left: 3.2pt solid #1b3a63;
  padding: 7pt 10pt;
  margin: 0 0 12pt;
  page-break-inside: avoid;
}
.user .who { color: #1b3a63; }
.user .prose p:last-child { margin-bottom: 0; }

.assistant { margin: 0 0 10pt; }
.assistant .prose > p:first-child { margin-top: 0; }

.tool { margin: 0 0 10pt; }
.tool-label { font-size: 7pt; letter-spacing: 0.1em; text-transform: uppercase; color: #6b7280; font-weight: 700; margin: 6pt 0 3pt; page-break-after: avoid; }
.tool-label.error { color: #a33232; }
.tool pre { background: #f7f8fa; border: 0.6pt solid #e3e6eb; border-radius: 3px; padding: 5pt 7pt; }
.tool pre.result { background: #fbfbfc; }
.tool pre.error { border-color: #e7cfcf; background: #fdf7f7; }
`

function renderItem(item) {
  if (item.kind === 'user') {
    return `<div class="user"><span class="who">You</span><div class="prose">${markdownToHtml(item.text)}</div></div>`
  }
  if (item.kind === 'assistant') {
    return `<div class="assistant"><div class="prose">${markdownToHtml(item.text)}</div></div>`
  }
  const args = prettyArguments(item.args)
  const argsBlock = args === '' ? '' : `<div class="tool-label">Tool · ${escapeHtml(item.name)}</div><pre>${escapeHtml(args)}</pre>`
  const label = item.isError ? 'Result · error' : 'Result'
  const cls = item.isError ? 'error' : 'result'
  return `<div class="tool">${argsBlock}<div class="tool-label ${item.isError ? 'error' : ''}">${label}</div><pre class="${cls}">${escapeHtml(item.result)}</pre></div>`
}

/**
 * Render one session transcript as a complete standalone HTML document.
 * @param transcript - output of {@link buildTranscript}.
 * @param options - session identity, export time, and metadata read separately
 *   from the session list (a live event log need not carry the header event).
 * @returns standalone HTML.
 */
export function renderDocument(transcript, options) {
  const session = options.session ?? {}
  const createdAt = transcript.createdAt ?? session.createdAt ?? null
  const started = createdAt ?? transcript.turnStart ?? transcript.turns[0]?.started ?? null
  const ended = transcript.turnEnd ?? transcript.lastTime ?? null
  const durationMinutes = started !== null && ended !== null ? Math.max(1, Math.round((ended - started) / 60000)) : null
  const facts = [
    ['Session ID', options.sessionId],
    ['Workspace', transcript.cwd || session.cwd || ''],
    ['Started', dateOf(started)],
    ['Duration', durationMinutes === null ? '' : `${durationMinutes} min`],
    ['Model', transcript.model || ''],
    ['Agent preset', transcript.preset || session.agentPreset || ''],
    ['Turns', `${transcript.turns.length} turns · ${transcript.eventCount} logged events`],
    ['Exported', dateOf(options.exportedAt)],
  ].filter(([, value]) => typeof value === 'string' && value !== '')
  const metaRows = facts
    .map(([key, value]) => `<tr><th>${escapeHtml(key)}</th><td>${escapeHtml(String(value))}</td></tr>`)
    .join('')
  const glance = transcript.questions.length === 0
    ? ''
    : `<section class="glance"><h2>Conversation at a glance</h2><ol>${transcript.questions
      .map(question => `<li>${inline(question.replaceAll('\n', ' ').slice(0, 240))}</li>`)
      .join('')}</ol></section>`

  const body = transcript.turns
    .map((turn) => {
      const when = clockOf(turn.started)
      const head = `<div class="turn-head">Turn ${turn.number}${when === '' ? '' : ` · ${when}`}</div>`
      return `<section class="turn">${head}${turn.items.map(renderItem).join('\n')}</section>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(transcript.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<section class="cover">
  <div class="kicker">DeepSeek Harness · Session transcript</div>
  <h1>${escapeHtml(transcript.title)}</h1>
  <div class="rule"></div>
  <table class="meta">${metaRows}</table>
  ${glance}
  <p class="note">Exported from DeepSeek Harness: each question as a boxed quotation, followed by the assistant's final answer. Tool calls and search results are omitted.</p>
</section>
${body}
</body>
</html>
`
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * Make one title safe as a filename on Windows, macOS and Linux.
 * @param text - candidate base name.
 * @param maxLength - longest allowed base name.
 * @returns a usable base name, never empty.
 */
function safeBaseName(text, maxLength = 80) {
  let base = String(text ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
  if (base === '') base = 'Session'
  if (RESERVED.test(base)) base = `_${base}`
  if (base.length > maxLength) base = base.slice(0, maxLength).replace(/[. ]+$/, '')
  return base
}

/**
 * Build a unique, human-readable download filename: session title, then the
 * local date and time of the export. Repeated exports never overwrite an
 * earlier file, and the newest document is obvious in a download folder.
 * @param title - session title shown in the document.
 * @param when - export time in epoch milliseconds.
 * @param sessionId - used only when the session has no title.
 * @returns a filesystem-safe PDF filename.
 */
export function pdfFilename(title, when = Date.now(), sessionId = '') {
  const date = new Date(when)
  const pad = value => String(value).padStart(2, '0')
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}${pad(date.getMinutes())}`
  const named = safeBaseName(title)
  const base = named === 'Session'
    ? `Session ${String(sessionId).replace(/^session-/, '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 8)}`
    : named
  return `${base} ${stamp}.pdf`
}
