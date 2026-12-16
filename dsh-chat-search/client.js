/**
 * Browser half of the in-session search bundle: a header button toggles a
 * search panel above the composer that lists matching loaded messages and
 * scrolls to the selected message row.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-chat-search',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'chat-search';

    const en = {
      'button.label': 'Search in conversation',
      'panel.placeholder': 'Search this conversation',
      'panel.label': 'Search in conversation',
      'panel.prev': 'Previous match',
      'panel.next': 'Next match',
      'panel.close': 'Close search',
      'panel.count': '{current} of {total}',
      'panel.empty': 'No matches',
      'panel.hint': 'Type to search loaded messages',
      'panel.you': 'You',
      'panel.assistant': 'Assistant',
      'panel.context': 'Context',
      'panel.results': 'Search results',
    };
    const zh = {
      'button.label': '在当前会话中搜索',
      'panel.placeholder': '搜索当前对话',
      'panel.label': '在当前会话中搜索',
      'panel.prev': '上一个匹配',
      'panel.next': '下一个匹配',
      'panel.close': '关闭搜索',
      'panel.count': '第 {current} 个，共 {total} 个',
      'panel.empty': '没有匹配',
      'panel.hint': '输入文字搜索已加载的消息',
      'panel.you': '你',
      'panel.assistant': '助手',
      'panel.context': '上下文',
      'panel.results': '搜索结果',
    };

    const CSS = `
      .dsh-chat-search-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: var(--dsw-radius-sm, 6px);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
      }
      .dsh-chat-search-btn:hover {
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
      }
      .dsh-chat-search-btn:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsh-chat-search-btn[aria-expanded="true"] {
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
      }
      .dsh-chat-search-panel {
        display: flex;
        flex: none;
        flex-direction: column;
        gap: 8px;
        width: calc(
          100% -
          var(--dsh-composer-side-clearance, 16px) -
          var(--dsh-composer-side-clearance, 16px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px)
        );
        max-width: calc(
          var(--dsh-composer-card-max-width, 912px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px) -
          var(--dsh-composer-dock-inset, 8px)
        );
        box-sizing: border-box;
        padding: 8px 12px;
        margin: 0 auto;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-lg, 16px);
        background: var(--dsw-alias-bg-overlay);
        box-shadow: var(--dsw-elevation-panel, none);
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
      }
      .dsh-chat-search-row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .dsh-chat-search-input {
        flex: 1 1 auto;
        min-width: 0;
        height: 28px;
        padding: 0 8px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-sm, 6px);
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        outline: none;
      }
      .dsh-chat-search-input::placeholder {
        color: var(--dsw-alias-label-secondary);
      }
      .dsh-chat-search-input:focus {
        border-color: var(--dsw-alias-brand-primary);
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsh-chat-search-count {
        flex: none;
        min-width: 56px;
        text-align: right;
        color: var(--dsw-alias-label-secondary);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .dsh-chat-search-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 28px;
        min-width: 28px;
        padding: 0 6px;
        border: 1px solid transparent;
        border-radius: var(--dsw-radius-sm, 6px);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        cursor: pointer;
      }
      .dsh-chat-search-button:hover {
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
      }
      .dsh-chat-search-button:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsh-chat-search-button:disabled {
        opacity: 0.4;
        cursor: default;
      }
      .dsh-chat-search-results {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 168px;
        overflow-y: auto;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .dsh-chat-search-result {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        width: 100%;
        padding: 6px 8px;
        border: none;
        border-radius: var(--dsw-radius-sm, 6px);
        background: transparent;
        color: var(--dsw-alias-label-primary);
        text-align: left;
        font: inherit;
        cursor: pointer;
      }
      .dsh-chat-search-result:hover {
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-chat-search-result[data-active="true"] {
        background: var(--dsw-alias-bg-layer-2);
        outline: 1px solid var(--dsw-alias-brand-primary);
      }
      .dsh-chat-search-result-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 14px;
        font-variant-numeric: tabular-nums;
      }
      .dsh-chat-search-result-text {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 16px;
      }
      .dsh-chat-search-empty {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 16px;
        padding: 2px 0;
      }
    `;

    const formatters = new Map();
    function formatStamp(time) {
      if (!Number.isFinite(time)) return '';
      const lang = typeof navigator !== 'undefined' && typeof navigator.language === 'string'
        ? navigator.language
        : ((typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || '');
      let formatter = formatters.get(lang);
      if (formatter === undefined) {
        const options = {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        };
        try {
          formatter = new Intl.DateTimeFormat(lang || undefined, options);
        } catch (error) {
          formatter = new Intl.DateTimeFormat(undefined, options);
        }
        formatters.set(lang, formatter);
      }
      try {
        return formatter.format(new Date(time));
      } catch (error) {
        return new Date(time).toISOString();
      }
    }

    function createSearchUiStore() {
      const states = new Map();
      const listeners = new Map();
      const sources = new Map();
      const EMPTY = Object.freeze({ open: false, query: '' });
      const get = id => states.get(id) || EMPTY;
      const set = (id, next) => {
        states.set(id, next);
        const setListeners = listeners.get(id);
        if (setListeners !== undefined) {
          for (const fn of Array.from(setListeners)) {
            try { fn(); } catch (error) { console.error(error); }
          }
        }
      };
      return {
        source(id) {
          let source = sources.get(id);
          if (source === undefined) {
            source = {
              getSnapshot: () => get(id),
              subscribe: (listener) => {
                let setListeners = listeners.get(id);
                if (setListeners === undefined) {
                  setListeners = new Set();
                  listeners.set(id, setListeners);
                }
                setListeners.add(listener);
                return () => {
                  setListeners.delete(listener);
                  if (setListeners.size === 0) listeners.delete(id);
                };
              },
            };
            sources.set(id, source);
          }
          return source;
        },
        toggle(id) {
          const state = get(id);
          set(id, { ...state, open: !state.open });
        },
        close(id) {
          const state = get(id);
          if (state.open) set(id, { ...state, open: false });
        },
        setQuery(id, query) {
          const state = get(id);
          if (state.query !== query) set(id, { ...state, query });
        },
      };
    }

    function SearchIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { display: 'block' },
      },
        h('circle', { cx: 7, cy: 7, r: 4.25 }),
        h('path', { d: 'M10.25 10.25 13.5 13.5' }),
      );
    }

    function blocksText(blocks) {
      if (!Array.isArray(blocks)) return '';
      const parts = [];
      for (const block of blocks) {
        if (block === undefined || block === null) continue;
        if (typeof block === 'string') {
          if (block !== '') parts.push(block);
        } else if (typeof block.text === 'string') {
          if (block.text !== '') parts.push(block.text);
        } else if (typeof block.content === 'string') {
          if (block.content !== '') parts.push(block.content);
        }
      }
      return parts.join('\n');
    }

    function messageText(node) {
      if (node === undefined || node === null) return '';
      const data = node.data;
      if (data === undefined || data === null) return '';
      switch (node.kind) {
        case 'user':
        case 'steering':
          return blocksText(data.content);
        case 'assistant-step':
          return blocksText(data.blocks);
        default:
          return '';
      }
    }

    function makeSnippet(text, needle) {
      const flat = text.replace(/\s+/g, ' ').trim();
      if (flat === '') return '';
      const index = flat.toLowerCase().indexOf(needle);
      if (index < 0) return flat.slice(0, 120);
      const start = Math.max(0, index - 42);
      const end = Math.min(flat.length, index + needle.length + 70);
      return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
    }

    function searchMessages(snapshot, query) {
      const needle = String(query || '').trim().toLowerCase();
      if (needle === '' || snapshot === undefined || snapshot === null || snapshot.nodes === undefined) return [];
      if (!Array.isArray(snapshot.order)) return [];
      const results = [];
      const seen = new Set();
      for (const key of snapshot.order) {
        if (seen.has(key)) continue;
        seen.add(key);
        const node = snapshot.nodes.get(key);
        if (node === undefined || node === null || node.visibility === 'hidden') continue;
        const text = messageText(node);
        if (text === '') continue;
        const lower = text.toLowerCase();
        if (lower.indexOf(needle) === -1) continue;
        results.push({
          key,
          kind: node.kind,
          time: node.data !== undefined && node.data !== null && typeof node.data.time === 'number' ? node.data.time : undefined,
          snippet: makeSnippet(text, needle),
          labelKey: node.kind === 'assistant-step' ? 'panel.assistant' : node.kind === 'context' || node.kind === 'turn-trigger' ? 'panel.context' : 'panel.you',
        });
      }
      return results;
    }

    function escapeAttr(value) {
      return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\a ');
    }

    function panelIdFor(sessionId) {
      return `dsh-chat-search-panel-${String(sessionId === undefined ? 'session' : sessionId).replace(/[^A-Za-z0-9_-]/g, '-')}`;
    }

    function scrollToNode(rootElement, key) {
      try {
        const content = rootElement !== null && rootElement.closest ? rootElement.closest('[data-conversation-content]') : null;
        const scope = content !== null ? content : document;
        const candidates = scope.querySelectorAll('[data-chat-node-key]');
        let target = null;
        for (const element of candidates) {
          if (element.getAttribute('data-chat-node-key') !== key) continue;
          const visible = element.getClientRects().length > 0;
          if (visible) {
            const part = element.getAttribute('data-chat-group-part');
            if (target === null || target.getClientRects().length === 0
              || (target.getAttribute('data-chat-group-part') === 'reasoning' && part !== 'reasoning')) {
              target = element;
            }
          } else if (target === null) {
            target = element;
          }
        }
        if (target === null) return;
        const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      } catch (error) {
        console.error(error);
      }
    }

    function SearchButton(props) {
      const open = props.useSearchUi(state => state.open);
      const label = props.t('button.label');
      const panelId = panelIdFor(props.sessionId);
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', {
          type: 'button',
          className: 'dsh-chat-search-btn',
          'aria-label': label,
          title: label,
          'aria-expanded': open,
          'aria-controls': panelId,
          'data-dsh-chat-search-toggle': '',
          onClick: () => { props.toggleSearch(); },
        }, h(SearchIcon)),
      );
    }

    function SearchDock(props) {
      const open = props.useSearchUi(state => state.open);
      if (!open) return null;
      return h(SearchPanel, props);
    }

    function SearchPanel(props) {
      const { useChat, useSearchUi, setQuery, closeSearch, t, sessionId } = props;
      const query = useSearchUi(state => state.query);
      const snapshot = useChat(state => state);
      const results = React.useMemo(() => searchMessages(snapshot, query), [snapshot, query]);
      const [activeKey, setActiveKey] = React.useState(null);
      const rootRef = React.useRef(null);
      const inputRef = React.useRef(null);
      const resultRefs = React.useRef([]);
      const navigatedRef = React.useRef(false);

      React.useEffect(() => {
        setActiveKey(null);
        navigatedRef.current = false;
      }, [query]);

      React.useEffect(() => {
        const input = inputRef.current;
        const root = rootRef.current;
        const content = root !== null && root.closest ? root.closest('[data-conversation-content]') : null;
        const scope = content !== null ? content : document;
        if (input !== null) {
          input.focus();
          try { input.select(); } catch (error) { /* selection is best-effort */ }
        }
        return () => {
          const active = typeof document !== 'undefined' ? document.activeElement : null;
          if (active === null || active === undefined || active === document.body
            || (root !== null && root.contains(active))) {
            const toggle = scope.querySelector('[data-dsh-chat-search-toggle]');
            if (toggle !== null && typeof toggle.focus === 'function') toggle.focus();
          }
        };
      }, []);

      const foundIndex = activeKey === null ? -1 : results.findIndex(result => result.key === activeKey);
      const current = results.length === 0 ? -1 : (foundIndex >= 0 ? foundIndex : 0);

      React.useEffect(() => {
        if (current < 0) return;
        const item = resultRefs.current[current];
        if (item !== undefined && item !== null && typeof item.scrollIntoView === 'function') {
          item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }, [current, results.length]);

      const activate = React.useCallback((index) => {
        if (results.length === 0) return;
        const next = ((index % results.length) + results.length) % results.length;
        navigatedRef.current = true;
        setActiveKey(results[next].key);
        scrollToNode(rootRef.current, results[next].key);
      }, [results]);

      const go = React.useCallback((delta) => {
        if (results.length === 0) return;
        if (!navigatedRef.current) activate(delta >= 0 ? 0 : results.length - 1);
        else activate((current < 0 ? 0 : current) + delta);
      }, [results, current, activate]);

      const onInputKeyDown = React.useCallback((event) => {
        if (event.isComposing || (event.nativeEvent && event.nativeEvent.isComposing)) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          go(event.shiftKey ? -1 : 1);
        }
      }, [closeSearch, go]);

      const highlightKey = current >= 0 && results[current] !== undefined ? results[current].key : null;
      const sessionAttr = String(sessionId === undefined ? '' : sessionId);
      const highlightCss = highlightKey === null
        ? ''
        : `[data-conversation-session="${escapeAttr(sessionAttr)}"] [data-chat-node-key="${escapeAttr(highlightKey)}"] { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 4px; border-radius: var(--dsw-radius-md, 8px); }`;

      const countText = results.length === 0
        ? ''
        : t('panel.count', { current: current + 1, total: results.length });

      const resultItems = results.map((result, index) => h('li', { key: result.key },
        h('button', {
          type: 'button',
          className: 'dsh-chat-search-result',
          'data-active': index === current ? 'true' : undefined,
          'aria-current': index === current ? 'true' : undefined,
          ref: (element) => { resultRefs.current[index] = element; },
          onClick: () => { activate(index); },
        },
          h('span', { className: 'dsh-chat-search-result-meta' },
            h('span', null, t(result.labelKey)),
            result.time !== undefined ? h('span', null, formatStamp(result.time)) : null,
          ),
          h('span', { className: 'dsh-chat-search-result-text' }, result.snippet),
        ),
      ));

      return h('div', {
        id: panelIdFor(sessionId),
        className: 'dsh-chat-search-panel',
        ref: rootRef,
        role: 'search',
        'aria-label': t('panel.label'),
        'data-dsh-chat-search-panel': '',
        onKeyDown: (event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            event.stopPropagation();
            closeSearch();
          }
        },
      },
        h('style', null, CSS),
        h('style', null, highlightCss),
        h('div', { className: 'dsh-chat-search-row' },
          h('input', {
            ref: inputRef,
            type: 'text',
            className: 'dsh-chat-search-input',
            value: query,
            placeholder: t('panel.placeholder'),
            'aria-label': t('panel.label'),
            spellCheck: false,
            autoComplete: 'off',
            onChange: (event) => { setQuery(event.target.value); },
            onKeyDown: onInputKeyDown,
          }),
          h('span', { className: 'dsh-chat-search-count', 'aria-live': 'polite' }, countText),
          h('button', {
            type: 'button',
            className: 'dsh-chat-search-button',
            'aria-label': t('panel.prev'),
            title: t('panel.prev'),
            disabled: results.length === 0,
            onClick: () => { go(-1); },
          }, '↑'),
          h('button', {
            type: 'button',
            className: 'dsh-chat-search-button',
            'aria-label': t('panel.next'),
            title: t('panel.next'),
            disabled: results.length === 0,
            onClick: () => { go(1); },
          }, '↓'),
          h('button', {
            type: 'button',
            className: 'dsh-chat-search-button',
            'aria-label': t('panel.close'),
            title: t('panel.close'),
            onClick: () => { closeSearch(); },
          }, '×'),
        ),
        results.length > 0
          ? h('ul', { className: 'dsh-chat-search-results', 'aria-label': t('panel.results') }, resultItems)
          : h('div', { className: 'dsh-chat-search-empty' },
            query.trim() === '' ? t('panel.hint') : t('panel.empty')),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'chat-search: dictionaries');
        const uiStore = createSearchUiStore();

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'chat-search',
          order: -8,
          locale: NS,
          inject: (sessionId) => ({
            hooks: { searchUi: uiStore.source(sessionId) },
            toggleSearch: () => { uiStore.toggle(sessionId); },
          }),
        }, SearchButton));

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: 'chat-search',
          order: -10,
          locale: NS,
          inject: (sessionId) => ({
            hooks: { searchUi: uiStore.source(sessionId) },
            setQuery: (query) => { uiStore.setQuery(sessionId, query); },
            closeSearch: () => { uiStore.close(sessionId); },
          }),
        }, SearchDock));
      },
    };
  },
});
