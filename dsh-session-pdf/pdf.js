/**
 * HTML -> PDF through a locally installed Chromium-family browser.
 *
 * Two strategies, in order:
 *   1. DevTools protocol: launch headless, print with a real page-number footer.
 *   2. Plain `--print-to-pdf` when the protocol path is unavailable.
 * Returns null when no browser can be found or both strategies fail, which
 * lets the caller fall back to a print-ready HTML view.
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const A4 = { paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.63, marginBottom: 0.71, marginLeft: 0.67, marginRight: 0.67 }

let cachedExecutable
let lastFailure = ''

/** Describe the most recent failed conversion, for Host logs. */
export function pdfFailure() {
  return lastFailure
}

function candidatePaths() {
  const env = process.env
  const list = []
  if (env.DSH_PDF_CHROME) list.push(env.DSH_PDF_CHROME)
  if (env.CHROME_PATH) list.push(env.CHROME_PATH)
  if (process.platform === 'win32') {
    const programFiles = env.ProgramFiles ?? 'C:\\Program Files'
    const programFilesX86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
    const localAppData = env.LOCALAPPDATA ?? ''
    list.push(
      join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localAppData === '' ? '' : join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(programFiles, 'Chromium', 'Application', 'chrome.exe'),
    )
  } else if (process.platform === 'darwin') {
    list.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    )
  } else {
    list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge')
  }
  return list.filter(entry => entry !== '')
}

/**
 * Locate a Chromium-family executable once per Host process.
 * @returns the executable path, or undefined when none is installed.
 */
export function findBrowser() {
  if (cachedExecutable !== undefined) return cachedExecutable
  for (const candidate of candidatePaths()) {
    try {
      if (existsSync(candidate)) {
        cachedExecutable = candidate
        return candidate
      }
    } catch {
      // An unreadable candidate is simply skipped.
    }
  }
  cachedExecutable = undefined
  return undefined
}

/** True when this Host process can render PDFs itself. */
export function canRenderPdf() {
  return findBrowser() !== undefined
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function waitForFile(path, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      await stat(path)
      return true
    } catch {
      await sleep(80)
    }
  }
  return false
}

function killQuietly(child) {
  try {
    child.kill()
  } catch {
    // Already gone.
  }
}

async function cdpPrint(executable, url, outPath, workDir, title) {
  if (typeof globalThis.WebSocket !== 'function') throw new Error('no WebSocket in this runtime')
  const profileDir = join(workDir, 'profile')
  await mkdir(profileDir, { recursive: true })
  const child = spawn(executable, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
  ], { windowsHide: true, stdio: 'ignore' })

  try {
    const portFile = join(profileDir, 'DevToolsActivePort')
    if (!await waitForFile(portFile, 15000)) throw new Error('browser did not expose a DevTools port')
    const port = Number((await readFile(portFile, 'utf8')).split('\n')[0].trim())
    if (!Number.isFinite(port) || port <= 0) throw new Error('invalid DevTools port')

    const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })
    if (!response.ok) throw new Error(`target creation failed: HTTP ${response.status}`)
    const target = await response.json()
    if (typeof target?.webSocketDebuggerUrl !== 'string') throw new Error('target has no debugger URL')

    const socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('debugger connect timeout')), 10000)
      socket.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('debugger connect failed')) }, { once: true })
    })

    let nextId = 1
    const pending = new Map()
    const events = new Map()
    socket.addEventListener('message', (event) => {
      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (typeof message.id === 'number' && pending.has(message.id)) {
        const entry = pending.get(message.id)
        pending.delete(message.id)
        if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message ?? 'failed'}`))
        else entry.resolve(message.result)
        return
      }
      const waiters = events.get(message.method)
      if (waiters !== undefined && waiters.length > 0) {
        for (const waiter of waiters.splice(0, waiters.length)) waiter(message.params)
      }
    })

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject, method })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const once = (method, timeoutMs) => new Promise((resolve, reject) => {
      const list = events.get(method) ?? []
      const timer = setTimeout(() => reject(new Error(`${method} timeout`)), timeoutMs)
      const waiter = (params) => { clearTimeout(timer); resolve(params) }
      list.push(waiter)
      events.set(method, list)
    })

    await send('Page.enable')
    await Promise.race([once('Page.loadEventFired', 15000), sleep(6000)]).catch(() => undefined)
    await sleep(250)

    // Print header/footer templates support a restricted CSS subset: a table
    // keeps the left label and the right page counter on one line everywhere.
    const footer = `<table style="width:100%;border-collapse:collapse;font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#8a919b;"><tr>`
      + `<td style="padding-left:${A4.marginLeft}in;">DeepSeek Harness · ${escapeForTemplate(title)}</td>`
      + `<td style="padding-right:${A4.marginRight}in;text-align:right;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></td>`
      + `</tr></table>`

    const printed = await send('Page.printToPDF', {
      printBackground: true,
      paperWidth: A4.paperWidth,
      paperHeight: A4.paperHeight,
      marginTop: A4.marginTop,
      marginBottom: A4.marginBottom,
      marginLeft: A4.marginLeft,
      marginRight: A4.marginRight,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: footer,
      preferCSSPageSize: false,
    })
    socket.close()
    if (typeof printed?.data !== 'string') throw new Error('no PDF data returned')
    const buffer = Buffer.from(printed.data, 'base64')
    await writeFile(outPath, buffer)
    return buffer
  } finally {
    killQuietly(child)
  }
}

function escapeForTemplate(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

async function plainPrint(executable, url, outPath, workDir) {
  const profileDir = join(workDir, 'profile-plain')
  await mkdir(profileDir, { recursive: true })
  const child = spawn(executable, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${profileDir}`,
    '--no-pdf-header-footer',
    '--virtual-time-budget=4000',
    `--print-to-pdf=${outPath}`,
    url,
  ], { windowsHide: true, stdio: 'ignore' })

  const exited = await new Promise((resolve) => {
    const timer = setTimeout(() => { killQuietly(child); resolve(false) }, 45000)
    child.once('exit', () => { clearTimeout(timer); resolve(true) })
    child.once('error', () => { clearTimeout(timer); resolve(false) })
  })
  if (!exited) throw new Error('print-to-pdf did not finish')
  const buffer = await readFile(outPath)
  if (buffer.length < 1000 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('print-to-pdf produced no usable PDF')
  return buffer
}

/**
 * Render one HTML document to PDF bytes.
 * @param html - standalone print-ready HTML.
 * @param title - document title used in the page footer.
 * @returns PDF bytes, or null when rendering is unavailable.
 */
export async function renderPdf(html, title) {
  const executable = findBrowser()
  if (executable === undefined) {
    lastFailure = 'no Chromium-family browser found'
    return null
  }
  let workDir
  try {
    workDir = await mkdtemp(join(tmpdir(), 'dsh-session-pdf-'))
  } catch (error) {
    lastFailure = `temporary directory unavailable: ${error?.message ?? error}`
    return null
  }
  try {
    const htmlPath = join(workDir, 'session.html')
    await writeFile(htmlPath, html, 'utf8')
    const url = `file:///${htmlPath.replaceAll('\\', '/')}`
    const outPath = join(workDir, 'session.pdf')
    try {
      return await cdpPrint(executable, url, outPath, workDir, title)
    } catch (error) {
      lastFailure = `devtools print failed: ${error?.message ?? error}`
    }
    try {
      const buffer = await plainPrint(executable, `file:///${htmlPath.replaceAll('\\', '/')}`, join(workDir, 'plain.pdf'), workDir)
      lastFailure = ''
      return buffer
    } catch (error) {
      lastFailure = `${lastFailure}; print-to-pdf failed: ${error?.message ?? error}`
      return null
    }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
