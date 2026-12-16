/**
 * Browser half of the session PDF export: adds "Export as PDF" to the session
 * more-actions menu and to the right-click menu of a session row.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-session-pdf',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'session-pdf';
    const ROUTE = 'api/session.pdf';

    const en = {
      'menu.exportPdf': 'Export as PDF',
      'toast.started': 'Session PDF is downloading',
      'toast.printView': 'Opened a print view: choose "Save as PDF"',
      'toast.failed': 'Session PDF export failed',
    };
    const zh = {
      'menu.exportPdf': '导出为 PDF',
      'toast.started': '正在下载会话 PDF',
      'toast.printView': '已打开打印视图：请选择“另存为 PDF”',
      'toast.failed': '会话 PDF 导出失败',
    };

    function PdfIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'block' },
      },
        h('path', { d: 'M9 1.75H4.5A1.25 1.25 0 0 0 3.25 3v10A1.25 1.25 0 0 0 4.5 14.25h7A1.25 1.25 0 0 0 12.75 13V5.5L9 1.75Z' }),
        h('path', { d: 'M8.75 2v3.5h3.75' }),
        h('path', { d: 'M6 8.5h4M6 11h4' }),
      );
    }

    function safeFilename(sessionId) {
      const now = new Date();
      const pad = value => String(value).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
      const short = String(sessionId).replace(/^session-/, '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 12);
      return `dsh-session-${short}-${stamp}.pdf`;
    }

    /**
     * Prefer the Host's filename: it names the session and the export time.
     * The extended UTF-8 form wins over the ASCII fallback.
     */
    function filenameFrom(response, fallback) {
      const disposition = response.headers.get('content-disposition') || '';
      const extended = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      if (extended !== null) {
        try {
          return decodeURIComponent(extended[1].trim());
        } catch (error) {
          // Fall through to the ASCII form.
        }
      }
      const plain = /filename="?([^";]+)"?/i.exec(disposition);
      return plain === null ? fallback : plain[1].trim();
    }

    function saveBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    }

    function notify(ctx, t, key, success) {
      try {
        ctx.contextMenus.notify(t(key), success);
      } catch {
        // Feedback is optional: a missing toast surface must not fail the export.
      }
    }

    async function exportPdf(ctx, t, sessionId) {
      const url = `${ROUTE}?sessionId=${encodeURIComponent(String(sessionId))}`;
      try {
        const response = await fetch(url, { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const contentType = response.headers.get('content-type') || '';
        const blob = await response.blob();
        if (contentType.indexOf('text/html') !== -1) {
          // No PDF renderer on the Host: hand the user a print-ready document.
          const objectUrl = URL.createObjectURL(blob);
          const popup = window.open(objectUrl, '_blank');
          const htmlName = filenameFrom(response, safeFilename(sessionId)).replace(/\.pdf$/, '.html');
          if (popup === null) saveBlob(blob, htmlName);
          setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
          notify(ctx, t, 'toast.printView', true);
          return;
        }
        saveBlob(blob, filenameFrom(response, safeFilename(sessionId)));
        notify(ctx, t, 'toast.started', true);
      } catch (error) {
        notify(ctx, t, 'toast.failed', false);
      }
    }

    return {
      inject: ['slots', 'locale', 'contextMenus'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'session-pdf: dictionaries');
        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: 'session-pdf.export' }, PdfIcon));

        const t = ctx.locale.bind(NS);
        const action = sessionId => ({
          id: 'pdf',
          label: t('menu.exportPdf'),
          icon: { key: 'session-pdf.export' },
          run: () => exportPdf(ctx, t, sessionId),
        });

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session-pdf.header',
          target: 'sessionHeader',
          order: 105,
          observe: () => [ctx.locale],
          resolve: ({ sessionId }) => [action(sessionId)],
        }), 'session-pdf: header menu');

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session-pdf.row',
          target: 'session',
          order: 100,
          observe: () => [ctx.locale],
          resolve: ({ sessionId }) => [action(sessionId)],
        }), 'session-pdf: session row menu');
      },
    };
  },
});
