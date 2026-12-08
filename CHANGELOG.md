# Changelog

## 0.36.1

- New website: [mahan-sepehri.github.io/sidepick](https://mahan-sepehri.github.io/sidepick/) walks through pick, fix, verify, screen sizes, measure and mark up as you scroll. The store pages' Homepage link now goes there.

## 0.36.0

- Works with Codex: OpenAI's Codex extension for VS Code and Cursor (`openai.chatgpt`) gets the same 23 browser tools, and picks, marked screenshots and errors go into its chat as an attached file.
- **Sidepick: Register MCP Server with Codex** adds Sidepick to `~/.codex/config.toml` and leaves the rest of the file alone, including other settings you gave Sidepick there (a timeout, approvals for single tools). The file as it was is kept next to it as `config.toml.sidepick.bak`. Sidepick offers it once when the Codex extension is installed.
- Agent menu on the toolbar (*to Claude Code ▾*): choose which agent's chat gets your picks. It lists each agent with its maker and extension, so it's clear picks go into that extension's chat, not a CLI or the editor's own agent. The choice is saved as the new `sidepick.agent` setting (Claude Code by default); when that agent's extension isn't installed, picks go to the one that is.
- The look-only tools (screenshot, snapshot, inspect, console, network, React, verify, picked, downloads, status) are marked read-only, so Codex runs them without asking. Codex still asks before clicks, typing, navigation, page scripts, waits (`browser_wait` can run a script in the page) and uploads, unless you choose **Approve all Sidepick tools** when registering.
- The agent's pointer in the page shows who is acting ("Codex", "Claude"), and so do the notices for a chat working in its own tab or another tab.
- Toolbar texts name the agent you send to ("Send to Codex", "Send all 3 to Codex").
- Resizing the browser window lets go of a fixed device size an agent set and didn't reset; the agent is told in its next tool result.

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
