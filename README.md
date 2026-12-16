# Les's DSH plugins

A self-contained collection of DeepSeek Harness (DSH) plugins, served through a
format-1 plugin market index at the repository root.

## Included plugins

- `dsh-chat-search` — search within the current chat's loaded messages.
- `dsh-chat-timestamps` — always-visible date/time stamps on chat messages.
- `dsh-session-pdf` — export a session to a formatted PDF from the session menu.

## Install on any device

In DSH, enable **Custom plugin indexes** (Plugins → Experimental plugins), then
open **Plugins → Discover → Add index source** and add:

```
git+https://github.com/lesotter/dsh-plugins.git
```

The index lists each plugin at version `1.0.0`, pinned to the Git commit that
contains its package directory. Install the plugins you want from Discover.

Alternatively, clone this repository and use **Plugins → Add plugin** with the
individual plugin directory.

## Updating a plugin

1. Change the plugin files and bump `version` in its `package.json`.
2. Commit and push the changes; note the new full commit SHA.
3. Add a new version entry in `index.json` pointing at that commit and the
   plugin's directory (or replace the existing entry's `commit`, `version`, and
   `publishTimestamp`).
4. Commit and push `index.json`.
