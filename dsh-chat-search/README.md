# Search in conversation

Adds a magnifying-glass button to the Session header. Clicking it opens a search
bar above the composer for the current conversation.

- Type to match text in the loaded user, steering, and assistant messages
  (case-insensitive plain substring matching).
- Use **Previous** / **Next** or `Enter` / `Shift+Enter` to move through matches.
- Click any result to scroll to that message; the current match is outlined.
- Press `Esc` anywhere in the bar or click the close button to hide it; focus
  returns to the search button. The query is kept per Session for the next time
  it opens.

## Limitations

- The search covers the currently loaded conversation window. Older history pages
  that have not been loaded are not searched.
- Jumping to a matched message requires the Chat view to be visible; the bar can
  open in another Session view, but scrolling to a row does nothing there.
- Matching is plain text (case-insensitive); regular expressions, whole-word
  search, and highlighting inside message text are not implemented.
- Tool-call arguments, injected context rows, and reasoning rows that are hidden
  by the current Chat display mode may not be reachable.
- Clicking a match inside a folded Turn process group scrolls to the row, but the
  group may still need to be expanded to see the matched content.

Turn the plugin off to remove the header button and search bar.
