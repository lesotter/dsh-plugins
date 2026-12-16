/**
 * Browser half of the message timestamps bundle: adds a visible date/time
 * stamp above each user message, on each steering interjection, and before
 * each assistant turn's actions.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-chat-timestamps',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'chat-timestamps';

    const en = {
      'copy.label': 'Copy message',
      'copy.copied': 'Copied',
    };
    const zh = {
      'copy.label': '复制消息',
      'copy.copied': '已复制',
    };

    const ROW_STYLE = {
      display: 'flex',
      width: '100%',
      pointerEvents: 'none',
    };
    const USER_ROW_STYLE = {
      ...ROW_STYLE,
      justifyContent: 'flex-end',
      marginBottom: '-2px',
    };
    const ASSISTANT_ROW_STYLE = {
      ...ROW_STYLE,
      justifyContent: 'flex-start',
      marginBottom: '-16px',
    };
    const STEERING_ROW_STYLE = {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '6px',
      width: '100%',
      minWidth: 0,
    };
    const STEERING_ACTIONS_STYLE = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-end',
      width: '100%',
      height: '28px',
    };
    const COPY_BUTTON_STYLE = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '28px',
      height: '28px',
      padding: '6px',
      border: 'none',
      borderRadius: 'var(--dsw-radius-sm, 6px)',
      background: 'transparent',
      color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
      cursor: 'pointer',
    };
    const TIME_STYLE = {
      fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 2px + var(--dsh-content-font-delta, 0px))',
      lineHeight: '16px',
      letterSpacing: '0.01em',
      color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
      fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap',
      pointerEvents: 'auto',
      userSelect: 'text',
    };

    const formatters = new Map();
    function currentLang() {
      if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language !== '') {
        return navigator.language;
      }
      return (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || undefined;
    }
    function dateTimeFormatter() {
      const lang = currentLang() || '';
      let formatter = formatters.get(lang);
      if (formatter === undefined) {
        const options = {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
        };
        try {
          formatter = new Intl.DateTimeFormat(lang || undefined, options);
        } catch (error) {
          formatter = new Intl.DateTimeFormat(undefined, options);
        }
        formatters.set(lang, formatter);
      }
      return formatter;
    }
    function fullTimeFormatter() {
      const lang = currentLang() || '';
      const key = `full:${lang}`;
      let formatter = formatters.get(key);
      if (formatter === undefined) {
        const options = { dateStyle: 'full', timeStyle: 'long' };
        try {
          formatter = new Intl.DateTimeFormat(lang || undefined, options);
        } catch (error) {
          formatter = new Intl.DateTimeFormat(undefined, options);
        }
        formatters.set(key, formatter);
      }
      return formatter;
    }
    function safeIso(time) {
      if (!Number.isFinite(time)) return '';
      const date = new Date(time);
      return Number.isFinite(date.getTime()) ? date.toISOString() : '';
    }
    function formatStamp(time) {
      if (!Number.isFinite(time)) return '';
      try {
        return dateTimeFormatter().format(new Date(time));
      } catch (error) {
        return safeIso(time);
      }
    }
    function formatFullStamp(time) {
      if (!Number.isFinite(time)) return '';
      try {
        return fullTimeFormatter().format(new Date(time));
      } catch (error) {
        return String(new Date(time));
      }
    }

    function isMessageNode(node, kind, source) {
      if (node === undefined || node === null) return false;
      if (node.kind !== kind) return false;
      const data = node.data;
      return data !== undefined && data !== null
        && data.source === source
        && typeof data.time === 'number'
        && Number.isFinite(data.time);
    }

    const userTimes = new WeakMap();

    function userTimeOf(snapshot, source) {
      if (source !== null && typeof source === 'object') {
        const cached = userTimes.get(source);
        if (cached !== undefined) return cached;
      }
      if (snapshot === undefined || snapshot === null || snapshot.nodes === undefined) return undefined;
      const record = (time) => {
        if (source !== null && typeof source === 'object') userTimes.set(source, time);
        return time;
      };
      if (Array.isArray(snapshot.order)) {
        for (let i = snapshot.order.length - 1; i >= 0; i--) {
          const node = snapshot.nodes.get(snapshot.order[i]);
          if (isMessageNode(node, 'user', source) || isMessageNode(node, 'steering', source)) return record(node.data.time);
        }
      }
      if (typeof snapshot.nodes.values === 'function') {
        for (const node of snapshot.nodes.values()) {
          if (isMessageNode(node, 'user', source) || isMessageNode(node, 'steering', source)) return record(node.data.time);
        }
      }
      return undefined;
    }

    function turnNodeKeys(snapshot, turnNumber) {
      if (snapshot.locations !== undefined && snapshot.locations !== null
        && typeof snapshot.locations.getTurn === 'function') {
        try {
          const keys = snapshot.locations.getTurn(turnNumber);
          if (Array.isArray(keys) && keys.length > 0) return keys;
        } catch (error) {
          // Fall back to scanning the materialized nodes below.
        }
      }
      return Array.isArray(snapshot.order) ? snapshot.order : [];
    }

    function assistantTimeOf(snapshot, turnNumber, seq) {
      if (snapshot === undefined || snapshot === null || snapshot.nodes === undefined || turnNumber === undefined) return undefined;
      const keys = turnNodeKeys(snapshot, turnNumber);
      let sawTurnTail = false;
      let matchingClosing;
      let fallbackClosing;
      for (const key of keys) {
        const node = snapshot.nodes.get(key);
        if (node === undefined || node === null || node.kind !== 'turn-tail') continue;
        const data = node.data;
        if (data === undefined || data === null || data.turn !== turnNumber) continue;
        sawTurnTail = true;
        const closing = data.closing;
        if (closing === undefined || closing === null || typeof closing.time !== 'number' || !Number.isFinite(closing.time)) continue;
        const finalSeq = closing.finalNode && typeof closing.finalNode.seq === 'number' ? closing.finalNode.seq : undefined;
        if ((finalSeq !== undefined && finalSeq === seq) || data.seq === seq) matchingClosing = closing.time;
        else if (fallbackClosing === undefined) fallbackClosing = closing.time;
      }
      if (matchingClosing !== undefined) return matchingClosing;
      if (fallbackClosing !== undefined) return fallbackClosing;
      if (sawTurnTail) return undefined;
      let latest;
      for (const key of keys) {
        const node = snapshot.nodes.get(key);
        if (node === undefined || node === null || node.kind !== 'assistant-step') continue;
        const location = node.location;
        if (location === undefined || (location.kind !== 'turn' && location.kind !== 'step')) continue;
        const turn = location.turn;
        if (turn === undefined || turn.turn !== turnNumber) continue;
        const time = node.data && node.data.time;
        if (typeof time === 'number' && Number.isFinite(time) && (latest === undefined || time > latest)) latest = time;
      }
      return latest;
    }

    function Stamp({ side, time }) {
      if (typeof time !== 'number' || !Number.isFinite(time)) return null;
      const full = formatFullStamp(time);
      return h('div', {
        className: `dsh-chat-ts dsh-chat-ts-${side}`,
        style: side === 'user' ? USER_ROW_STYLE : ASSISTANT_ROW_STYLE,
        'data-dsh-chat-timestamp': side,
      },
        h('time', {
          style: TIME_STYLE,
          dateTime: safeIso(time),
          title: full,
          'aria-label': full,
          'data-dsh-chat-timestamp-value': String(time),
        }, formatStamp(time)),
      );
    }

    function UserTimestamp(props) {
      const matched = props.matched && typeof props.matched === 'object' ? props.matched : undefined;
      const source = matched && matched.source !== undefined ? matched.source : props.source;
      const useChat = props.useChat;
      const time = typeof useChat === 'function'
        ? useChat(snapshot => userTimeOf(snapshot, source))
        : undefined;
      return h(Stamp, { side: 'user', time });
    }

    function AssistantTimestamp(props) {
      const turnNumber = props.turn && typeof props.turn.turn === 'number' ? props.turn.turn : undefined;
      const useChat = props.useChat;
      const time = typeof useChat === 'function'
        ? useChat(snapshot => assistantTimeOf(snapshot, turnNumber, props.seq))
        : undefined;
      return h(Stamp, { side: 'assistant', time });
    }

    function contentParts(content) {
      const texts = [];
      const attachments = [];
      const rest = [];
      for (const block of content) {
        if (block === undefined || block === null) continue;
        if (block.type === 'text' && typeof block.text === 'string') {
          texts.push(block.text);
        } else if (block.type === 'image' && block.attachment !== undefined) {
          attachments.push({ type: 'image', image: { attachment: block.attachment } });
        } else if (block.type === 'file' && block.attachment !== undefined) {
          attachments.push({ type: 'file', file: block.attachment });
        } else {
          rest.push(block);
        }
      }
      return { text: texts.join(''), attachments, rest };
    }

    function CopyIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 15, height: 15, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { display: 'block' },
      },
        h('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.5 }),
        h('path', { d: 'M10.5 3.5h-5A1.5 1.5 0 0 0 4 5v5' }),
      );
    }

    /**
     * Own steering renderer: the built-in user renderer does not own the
     * user.before decoration seat for steering rows, so the stamp is rendered
     * directly through the same user-content Factory.
     */
    function SteeringNodeView(props) {
      const data = props.node && props.node.data ? props.node.data : {};
      const content = Array.isArray(data.content) ? data.content : [];
      const referenceLabels = data.referenceLabels;
      const skillNames = data.skillNames;
      const parts = React.useMemo(() => contentParts(content), [content]);
      const prepared = React.useMemo(() => ({
        text: parts.text,
        attachments: parts.attachments,
        extraBlocks: parts.rest,
        ...(referenceLabels === undefined ? {} : { referenceLabels }),
      }), [parts, referenceLabels]);
      const facts = React.useMemo(() => ({
        ...(referenceLabels === undefined ? {} : { sessionLabels: referenceLabels }),
        ...(skillNames === undefined ? {} : { skillNames }),
      }), [referenceLabels, skillNames]);
      const time = typeof data.time === 'number' && Number.isFinite(data.time) ? data.time : undefined;
      const [copied, setCopied] = React.useState(false);
      const timerRef = React.useRef(null);
      React.useEffect(() => () => {
        if (timerRef.current !== null) clearTimeout(timerRef.current);
      }, []);
      const onCopy = React.useCallback(() => {
        if (typeof navigator === 'undefined' || navigator.clipboard === undefined
          || typeof navigator.clipboard.writeText !== 'function') return;
        navigator.clipboard.writeText(parts.text).then(() => {
          setCopied(true);
          if (timerRef.current !== null) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            setCopied(false);
            timerRef.current = null;
          }, 1500);
        }).catch(() => {});
      }, [parts.text]);
      const t = typeof props.t === 'function'
        ? props.t
        : key => key === 'copy.copied' ? 'Copied' : 'Copy message';
      const copyLabel = copied ? t('copy.copied') : t('copy.label');
      return h('div', {
        style: STEERING_ROW_STYLE,
        'data-chat-steering-batch': data.batchStart === true ? 'start' : undefined,
      },
        h(Stamp, { side: 'user', time }),
        typeof props.renderFactorySlot === 'function'
          ? props.renderFactorySlot('conversation.chat.user.content', {
            content: prepared,
            loadImage: props.loadImage,
            facts,
            interactive: true,
          })
          : null,
        h('div', { style: STEERING_ACTIONS_STYLE },
          h('button', {
            type: 'button',
            title: copyLabel,
            'aria-label': copyLabel,
            onClick: onCopy,
            style: COPY_BUTTON_STYLE,
          }, h(CopyIcon)),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'chat-timestamps: dictionaries');

        // The UserMessageNodeView owns this chain seat for durable user messages.
        ctx.slots.inject('conversation.chat.user.before', () => ctx.slots.register({
          name: 'conversation.chat.user.before',
          select: owner => owner !== undefined && owner !== null && owner.kind === 'user' ? owner : null,
        }, UserTimestamp));

        // A turn-tail contribution is rendered before the assistant action row
        // and is not affected by the hover-reveal rule that hides older actions.
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'message-timestamps',
          order: 100,
        }, AssistantTimestamp));

        // Steering rows live in their own durable Chat node kind and do not own
        // the user.before seat, so replace that node renderer with one that adds
        // a stamp beside the same user-content Factory.
        ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
          name: 'conversation.chat.node',
          key: 'steering',
          priority: -1,
          locale: NS,
        }, SteeringNodeView));
      },
    };
  },
});
