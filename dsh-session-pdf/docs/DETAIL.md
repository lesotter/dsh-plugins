# Session PDF export

Exports any session as a print-formatted, question-and-answer PDF.

## Where it appears

- **Session more actions (⋯)** in the conversation header: **Export as PDF**.
- **Right-click a session row** in the sidebar: **Export as PDF**.

Both entries export the session you invoked them on, whether or not it is open.

## What the PDF contains

- A cover page: title, session ID, workspace, start time, duration, model, agent
  preset, turn and event counts, export time, and a numbered list of the
  questions.
- Then one section per turn: the question as a boxed quotation, followed by the
  assistant's final answer with headings, lists, tables, links and fenced code
  rendered, and links kept as text.
- Running footer with the session title and page numbers.

Only the final reply of a turn is kept, so pre-tool remarks such as "let me
check that" do not appear. Tool calls, their arguments, search results, JSON
payloads and reasoning blocks are omitted, which turns a long working session
into a readable document.

## Including tool activity

The Host plugin accepts two row options in `cordis.patch.yml`:

```yaml
- id: session-pdf-export
  name: '@local/dsh-session-pdf'
  config:
    includeTools: true    # append each tool call and its output (default false)
    answerOnly: false     # keep every assistant message, not just the final reply (default true)
```

`GET /api/session.pdf?sessionId=…&tools=1` also forces tool output for one
export, which is handy for archiving the complete record.

## How the PDF is produced

The Host renders the transcript to a self-contained print document, then prints
it with a locally installed Chromium-family browser (Chrome, Edge, Chromium),
found through `DSH_PDF_CHROME`, `CHROME_PATH`, or the usual install locations.
That pass adds the running footer with page numbers.

The document is built and printed on this machine; the session content is never
uploaded anywhere.

## When no browser is found

The export falls back to a print-ready HTML view: it opens in a tab, and the
browser's own **Print → Save as PDF** produces the same document. The HTML is
downloaded when the tab is blocked.

## Limitations

- One session per export: sub-session logs and attachments are not included.
- Attachment bytes never appear; images and files show as text placeholders.
- Tables use content-derived column widths; a pathological cell can still wrap
  unevenly.
- The browser print pass is best-effort: a machine with no Chromium-family
  browser, or one that blocks headless launching, gets the HTML view.
