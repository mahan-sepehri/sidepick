# Changelog

## 0.35.3

- The store pages show the new install steps: install from the VS Code Marketplace or Open VSX (Cursor, VSCodium, Windsurf) and get updates automatically.
- New FAQ entries: VS Code's "Do you trust the publisher?" prompt, and switching from a `.vsix` install to the store version.
- Published to both stores without stored tokens (GitHub OIDC trusted publishing).

## 0.35.2

- First release on the VS Code Marketplace and Open VSX.

## 0.35.1

- Works on Windows: Chrome's window comes to the front and fits small screens, dev servers are found, images copy to the clipboard.
- MCP registration with Claude Code is more reliable on Windows (finds `claude` in npm's folders, longer lookup limit).
- Chrome gets up to 100 seconds for its first start.
- Tests and CI on Windows and macOS.

## 0.35.0

- Renamed from Claude Browser to Sidepick.
- Intro video and new pictures in the README.

## 0.34.4

- The browser is a real Chrome window beside the editor.
- Several Claude chats can use the browser at once, each in its own tab.
- Clearer tool errors.

## 0.31.1

- Downloads open from Chrome's history; Show in Finder works.

## 0.31.0

- First release: a live browser in VS Code and Cursor, shared with Claude Code.
