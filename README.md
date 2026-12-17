<div align="center">

<img src="docs/images/icon.png" width="96" alt="Sidepick icon">

# Sidepick

**A shared browser for Claude Code and Codex, next to VS Code and Cursor.**
You and your agent see and drive the same tab. Point at anything on the page, and the agent knows exactly which element you mean, and in a React dev build which component and line of code.

[![VS Code Marketplace](https://vsmarketplacebadges.dev/version-short/mahan-sepehri.sidepick.svg?label=VS%20Code%20Marketplace&color=007ACC)](https://marketplace.visualstudio.com/items?itemName=mahan-sepehri.sidepick)
[![Open VSX](https://img.shields.io/open-vsx/v/mahan-sepehri/sidepick?label=Open%20VSX&color=a60ee5)](https://open-vsx.org/extension/mahan-sepehri/sidepick)
[![Installs](https://vsmarketplacebadges.dev/installs-short/mahan-sepehri.sidepick.svg?label=installs)](https://marketplace.visualstudio.com/items?itemName=mahan-sepehri.sidepick)
[![Open VSX downloads](https://img.shields.io/open-vsx/dt/mahan-sepehri/sidepick?label=Open%20VSX%20downloads)](https://open-vsx.org/extension/mahan-sepehri/sidepick)
[![Sidepick MCP server on Glama](https://glama.ai/mcp/servers/mahan-sepehri/sidepick/badges/score.svg)](https://glama.ai/mcp/servers/mahan-sepehri/sidepick)
<br>
[![Works with Claude Code for VS Code](https://img.shields.io/badge/works%20with-Claude%20Code%20for%20VS%20Code-d97757)](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code)
[![Works with Codex for VS Code](https://img.shields.io/badge/works%20with-Codex%20for%20VS%20Code-10a37f)](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)
[![VS Code](https://img.shields.io/badge/VS%20Code-1.90%2B-007ACC?logo=visualstudiocode&logoColor=white)](https://code.visualstudio.com/)
[![Works with Cursor's agent](https://img.shields.io/badge/works%20with-Cursor%27s%20agent-000000)](#-claude-code-codex-or-cursor)
[![MCP](https://img.shields.io/badge/MCP-24%20browser%20tools-6b5bf0)](#-what-your-agent-can-do-mcp-tools)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Install](#-install) · [Features](#-features) · [Claude Code, Codex or Cursor](#-claude-code-codex-or-cursor) · [Agent tools](#-what-your-agent-can-do-mcp-tools) · [How it works](#-how-it-works) · [FAQ](#-faq) · [Full reference](docs/REFERENCE.md)

<br>

<img src="docs/images/open-pick-change.gif" alt="Click Browser in the VS Code status bar and Sidepick opens beside the editor on a start page listing the local dev servers. Open the shop, pick its Add to cart button, and the pick lands in the Claude Code chat. Ask to make the button orange and full width; Claude edits the CSS and the page reloads with orange buttons." width="100%">

</div>

---

## Why

Coding agents are great at writing frontend code, but they work blind: they can't see what your page looks like, and you end up describing things like *"the second card in the pricing section, the one with the purple border"*.

**Sidepick fixes that.** It opens a real Chrome window next to your editor and connects it to your agent over MCP:

- 🎯 **Pick an element** and a short card lands in your agent's prompt (Claude Code, Codex or Cursor's chat): what it is and where it sits on the page, plus, in a React dev build, the **component and source line** that renders it. About 100 tokens, no screenshot needed.
- 👀 **Your agent sees what you see.** It navigates, clicks, types, scrolls, reads the console and network, and screenshots the *same* tab you're looking at. No separate headless browser you can't watch.
- ✅ **Your agent checks its own work.** After an edit, `browser_verify` waits for hot reload, then reports what changed in the element (size, styles, text), shows before/after images, and lists new console errors.
- 🧰 **A front-end toolbox** for you too: side-by-side mobile/tablet/desktop, measure spacing, fill forms with valid test data, sweep through screen sizes, open the page on your phone, real Chrome DevTools.

Works with the official **[Claude Code for VS Code](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code)** and **[Codex](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)** extensions in **VS Code** and **Cursor**, and with **Cursor's own agent chat**. Works with any web stack; React gets extra superpowers (component names, props, hooks, source lines).

---

## 🚀 Install

**You need:** VS Code 1.90+ or Cursor, the [Claude Code extension](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code) or the [Codex extension](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt) (or both; in Cursor, its own agent works too), and [Node.js](https://nodejs.org/) 18+.

### Option A: from the extension store (recommended)

Search **Sidepick** in the Extensions view and click **Install**. Store installs update themselves.

| Editor | Store | Link |
|---|---|---|
| VS Code | VS Code Marketplace | [mahan-sepehri.sidepick](https://marketplace.visualstudio.com/items?itemName=mahan-sepehri.sidepick) |
| Cursor, VSCodium, Windsurf | Open VSX | [mahan-sepehri/sidepick](https://open-vsx.org/extension/mahan-sepehri/sidepick) |

Or from a terminal:

```bash
code --install-extension mahan-sepehri.sidepick
```

```bash
cursor --install-extension mahan-sepehri.sidepick
```

The first time you install anything from a new publisher, VS Code asks whether you trust it. That's normal for every publisher you haven't used before, and it only asks once.

### Option B: let your agent do it

Paste this into Claude Code:

```text
Install the Sidepick extension for me:
1. Install it from the extension store: `cursor --install-extension mahan-sepehri.sidepick` if I'm in Cursor, otherwise `code --install-extension mahan-sepehri.sidepick`.
2. Register its MCP server with Claude Code at user scope:
   claude mcp add --scope user sidepick -- node ~/.sidepick/mcp-server.js
   (that file is created when the extension first starts; if it's missing, ask me to reload the editor window first)
3. Tell me to run "Developer: Reload Window" and start a new Claude Code session.
```

Or into Codex:

```text
Install the Sidepick extension for me:
1. Install it from the extension store: `cursor --install-extension mahan-sepehri.sidepick` if I'm in Cursor, otherwise `code --install-extension mahan-sepehri.sidepick`.
2. Register its MCP server with Codex: add this to ~/.codex/config.toml, keeping what is already there (use the full path of my home folder and of `node`):
   [mcp_servers.sidepick]
   command = "node"
   args = ["~/.sidepick/mcp-server.js"]
   (that file is created when the extension first starts; if it's missing, ask me to reload the editor window first)
3. Tell me to run "Developer: Reload Window" and start a new Codex chat.
```

Or into Cursor's chat:

```text
Install the Sidepick extension for me:
1. Install it from the extension store: `cursor --install-extension mahan-sepehri.sidepick`.
2. Register its MCP server with Cursor: add this entry under "mcpServers" in ~/.cursor/mcp.json, keeping the servers that are already there (use the full path of my home folder):
   "sidepick": { "command": "node", "args": ["~/.sidepick/mcp-server.js"] }
   (that file is created when the extension first starts; if it's missing, ask me to reload the window first)
3. Tell me to run "Developer: Reload Window" and start a new Cursor chat.
```

### After installing

1. **Connect it to your agent:** after a reload, Sidepick asks *"Register its browser tools with Claude Code?"* → click **Register**. With the Codex extension installed it also offers to register with Codex, and in Cursor with Cursor's own agent. (Or run **Sidepick: Register MCP Server with Claude Code** / **…with Codex** / **…with Cursor** from the Command Palette.)
2. **Open it:** <kbd>Ctrl</kbd>+<kbd>⌘</kbd>+<kbd>B</kbd> on macOS, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>B</kbd> on Windows/Linux, click **🌐 Browser** at the right end of the status bar, or run **Sidepick: Open** from the Command Palette. Your agent can also open it on its own: its first `browser_*` tool call starts the browser.
3. **Start a new chat** (a Claude Code session, a Codex chat or a Cursor chat) so it picks up the `browser_*` tools. Try: *"open localhost:3000 and tell me what's broken"*.

> On first start the engine downloads its own Chromium ("Chrome for Testing", about 200 MB, once) into `~/.sidepick/chromium`. Until then it uses an installed Chrome, Edge or Brave if there is one.

### Option C: from a .vsix file

For machines that can't reach the stores. A `.vsix` install doesn't update itself.

1. **Download** `sidepick-<version>.vsix` from the [latest release](https://github.com/mahan-sepehri/sidepick/releases/latest).
2. **Install it:** in the editor, open the Command Palette → **Extensions: Install from VSIX…** and pick the file. Or from a terminal:

   ```bash
   code --install-extension sidepick-*.vsix
   ```

   ```bash
   cursor --install-extension sidepick-*.vsix
   ```

3. Then follow [After installing](#after-installing).

### Option D: from source

```bash
git clone https://github.com/mahan-sepehri/sidepick.git
cd sidepick && npm install && ./ship.sh
```

`ship.sh` packages the `.vsix` and installs it into Cursor or VS Code, whichever CLI it finds.

---

## ✨ Features

### 🎯 Pick an element → your agent knows the code

Click the crosshair in the page's toolbar (or <kbd>⌥</kbd><kbd>⇧</kbd><kbd>P</kbd>, or **Sidepick: Pick Element** in the editor) and click anything. A **pick card** is @-mentioned in your Claude Code prompt, or attached to your Codex or Cursor prompt:

```text
[Picked in the browser — pick 3] option “Team $12/seat”, 117×64, selected
In: main › form “Create your workspace” › Plan, 2 of 3
Page: Orbit — Create your workspace — localhost:5173/signup
Component: <PlanOption> · Code: src/signup/PlanPicker.tsx:41
More only if needed: browser_inspect({pick: 3, aspect: styles|rules|layout|animation|events|html|react|source})
```

Then just say *"make this stand out more"*. Your agent edits the right file without searching for it, and fetches styles, CSS rules, layout, event listeners or React props only when the task needs them.

- <kbd>↑</kbd>/<kbd>↓</kbd> widen to the parent / narrow back, <kbd>Shift</kbd>-click keeps picking, <kbd>Esc</kbd> cancels.
- Works on disabled buttons, icons inside buttons, shadow DOM and same-origin iframes. The page never receives the click.
- Source lines come from React's debug info mapped through your dev server's source maps (Vite, webpack, Next.js), and stay right after a hot update moves the code. No plugin or project setup.

### ✅ Your agent verifies its own changes

`browser_verify` closes the loop: it waits for your dev server's hot reload (Vite, webpack, Next.js), lets the page settle, then reports the build error or overlay if there is one, finds the picked element again and diffs its **size, position, text, classes and computed styles**, attaches **before/after** pictures, says what the edit did **around it** (a neighbour pushed down, a header that wraps, text that now overlaps the next section or sticks out of its parent), and lists console errors and failed requests that appeared since the change.

### 📱 Side by side: mobile, tablet, desktop at once

One click shows the page at three sizes, live. Navigation, scrolling and in-app route changes follow the pane you're using; logins are shared. Phone and tablet panes behave like **touch devices** (touch events, `hover: none`, momentum scrolling). Click a pane's label for other devices (iPhone SE, iPad mini, Full HD…) or a custom size.

<img src="docs/images/side-by-side.jpg" alt="Side-by-side view with mobile, tablet and desktop panes" width="100%">

### 🧰 The in-page toolbar

<img src="docs/images/toolbar.gif" alt="Toolbar demo: measure, fill form, open on my phone" width="100%">

| Tool | What it does |
|---|---|
| 📏 **Measure** (or hold <kbd>⌥</kbd>) | Hover for size, padding and margin with the px value of every side. Click one element, hover another: distances between them. Hold <kbd>Shift</kbd> to run the hovered element's edges across the page as dashed lines and check what lines up with it. |
| 📝 **Fill this form** | Fills the form with realistic test data that passes validation: names, emails, phone numbers, IBANs with valid check digits, published test card numbers, postal codes, dates, selects, checkboxes. Also **Fill with long text** (overflow testing) and **Clear**. Works with React-controlled inputs. |
| ↔️ **Sweep sizes** | Animates the page from QHD down through laptops, tablets and phones to 320 px, pausing on each real device size. Finds the breakpoint that breaks. |
| 📲 **Open on my phone** | QR code of the current page with `localhost` swapped for your LAN address, plus a hint if your dev server only listens on localhost. |
| ✏️ **Mark up** (<kbd>⌥</kbd><kbd>⇧</kbd><kbd>S</kbd>) | Draw boxes and arrows on the page, add a note, send it to your agent with the elements under each mark. |
| 🎚️ **Tweak** | Change the page by hand: rewrite text, and pick font size, weight, line height, alignment, wrapping, colours, padding, margin, gap, border and corner radius from the values your project's CSS already has (utility classes, design tokens, font files). Cut long text short with "…" on one line or a few. Hover a value to see it on the page, click to keep it. Drag an element to move it to another place in the page, or step it earlier, later or out of its container. Change one element, the similar ones next to it, or any you click together. Undo, flip between before and after, discard; unsent changes survive a reload. **Send** hands your agent the list of changes, with the class or token name of each value, to make them in the code. Works with any CSS, not only Tailwind. |
| 🔴 **Errors badge** | Console errors and failed requests, with stacks mapped to your source. Click one to send it to your agent. |
| 🤖 **Agent menu** (*to Claude Code ▾*) | Which agent's chat gets your picks, marks and errors: Claude Code, Codex or, in Cursor, Cursor's own agent. See [Claude Code, Codex or Cursor](#-claude-code-codex-or-cursor). |
| ⋯ **More** | Hard reload, copy the address, the real Chrome DevTools for the shared tab, device size, light or dark mode, clear site data, restart. |

<table><tr>
<td><img src="docs/images/measure-hover.jpg" alt="Measure: padding values on hover"></td>
<td><img src="docs/images/measure-distance.jpg" alt="Measure: distance between two elements"></td>
</tr><tr>
<td><img src="docs/images/fill-after.jpg" alt="Form filled with test data"></td>
<td><img src="docs/images/phone.jpg" alt="QR code to open the page on a phone"></td>
</tr></table>

### …and everything you'd expect from a browser

It *is* Chrome, in its own window: tabs and popups (OAuth works), the address bar, downloads, file uploads, camera and microphone, zoom, native `<select>`/date/color pickers and the real DevTools, plus a start page listing the dev servers running on your machine, light/dark `prefers-color-scheme`, hard reload, clear site data, and logins that persist across restarts. Agents work in it without ever taking your mouse, keyboard or window focus, and several chats (Claude Code, Codex, Cursor's agent, or any mix) can use it at once, each in its own tab. So can their subagents. Each agent's pointer is labelled with its name. If Chrome crashes or stops answering, the engine restarts it and reopens your tabs.

See the **[full reference](docs/REFERENCE.md)** for every detail.

---

## 🔀 Claude Code, Codex or Cursor

Sidepick works with three coding agents: two through their official editor extensions, and the agent built into Cursor.

| Agent | Extension | Picks go into |
|---|---|---|
| **Claude Code** (Anthropic) | [`anthropic.claude-code`](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code) | the Claude Code chat panel, as an @-mentioned pick card |
| **Codex** (OpenAI) | [`openai.chatgpt`](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt) | the Codex chat panel, as an attached pick card |
| **Cursor's agent** | none: it is part of Cursor | the Cursor chat selected in the window, as an attached pick card |

All get the same 24 `browser_*` tools, and all can use the browser at the same time.

- **Choose where picks go** with the agent menu on the toolbar (*to Claude Code ▾*). It lists each agent with its maker and extension, so it's clear which chat picks go into (an extension's, or Cursor's own), not a CLI in a terminal. The choice is saved as the `sidepick.agent` setting (Claude Code by default). When that agent isn't there, picks go to one that is. Cursor's agent is only listed in Cursor.
- **Register with Codex:** Sidepick offers it once when the Codex extension is installed, or run **Sidepick: Register MCP Server with Codex**. It adds a `[mcp_servers.sidepick]` entry to `~/.codex/config.toml` and leaves the rest of the file as it is, including other settings you gave Sidepick there. The file as it was is kept next to it as `config.toml.sidepick.bak`.
- **Register with Cursor's agent:** in Cursor, Sidepick offers it once, or run **Sidepick: Register MCP Server with Cursor**. It sets a `sidepick` entry under `mcpServers` in `~/.cursor/mcp.json` and leaves the other servers as they are. The file as it was is kept next to it as `mcp.json.sidepick.bak`. Cursor's own settings decide when its agent asks before running a tool.
- **Picks in Cursor's chat:** the pick card goes into the prompt of the chat that is selected in the Cursor window (the chat opens if it was closed), and Cursor's agent gets its text with the message. Cursor only sends text for a selection made in an editor, so the card's file opens in a tab for a moment and closes again. This uses Cursor's own commands, which are not a published API: if a Cursor update breaks them, the card is attached as a file (the agent then reads it with one tool call), and failing that the pick is copied to the clipboard.
- **Subagents get tabs of their own.** When an agent hands work to subagents that run at the same time, each one works in a background tab of its own instead of the tab you watch, and never in another subagent's. The toolbar notice in that tab names it (*Claude's subagent "check pricing on mobile" is working in this tab*), and the tab closes when the subagent finishes, unless you are looking at it.
  - **Claude Code:** registering also adds two hooks for Sidepick's tools to `~/.claude/settings.json` (a `PreToolUse` and a `SubagentStop`), next to your own; the file as it was is kept as `settings.json.sidepick.bak`. Claude Code only tells a hook which subagent makes a call. If you registered before, Sidepick offers the hooks once.
  - **Cursor's agent:** the same with two hooks in `~/.cursor/hooks.json` (`preToolUse` and `subagentStop`), kept as `hooks.json.sidepick.bak`. Not on Windows yet. A chat that was open before an update keeps sharing its chat's tab until Cursor restarts Sidepick's MCP server (the **Reload** button in Cursor's MCP settings, or a restart of Cursor).
  - **Codex:** nothing to set up: Codex says which subagent makes each call. A Codex subagent's tab closes when its Codex chat ends.
  - Chats started before the update keep working as before; new chats get their subagents' tabs.
- **Approvals in Codex:** Codex asks before it runs an MCP tool unless the tool says it only reads. Sidepick's look-only tools (screenshot, snapshot, inspect, console, network, React, verify, picked, downloads, status) say so and run without asking; Codex asks before clicks, typing, navigation, page scripts, waits (`browser_wait` can run a script in the page) and uploads. When you register, you can opt in to **Approve all Sidepick tools** instead, so Codex never asks.

---

## 🤖 What your agent can do (MCP tools)

Once registered, every Claude Code session, Codex chat and Cursor chat gets these tools, all acting on the tab you're watching. A call with an argument a tool doesn't have is refused with the list of the ones it takes, so the agent corrects itself instead of running the tool without it.

| Tool | Purpose |
|---|---|
| `browser_navigate` · `browser_tabs` | Go to a URL, back/forward/reload; list, open, switch and close tabs |
| `browser_snapshot` | Accessibility tree of the page with `ref`s to act on (cheap, text only) |
| `browser_screenshot` | Screenshot of the page, an element, or all device sizes at once (`viewports: true`) |
| `browser_click` · `browser_type` · `browser_press` · `browser_hover` · `browser_scroll` · `browser_select` · `browser_upload` | Interact like a user |
| `browser_wait` | Wait for text, a selector, a JavaScript expression, or a fixed time |
| `browser_evaluate` | Run JavaScript in the page (up to 60 seconds; longer work is started and then waited for with `browser_wait`) |
| `browser_console` | Console messages and exceptions, stacks mapped to source |
| `browser_network` | Requests the page made, filterable; full headers, bodies and timing for one (secrets masked) |
| `browser_mock` | Change what an API call gets back (status and body, a network failure, or a delay) to test empty, error and loading states without touching code |
| `browser_picked` | What you picked, marked up, tweaked or sent from the browser, with how long ago |
| `browser_inspect` | Details of a pick: `styles`, `rules`, `layout`, `animation`, `events`, `html`, `react`, `source` |
| `browser_react` | React component, props, hooks and context for an element or a component by name |
| `browser_verify` | Check a code change after hot reload: element diff, before/after, new errors |
| `browser_viewport` | Fixed device size, custom sizes, or the side-by-side view |
| `browser_downloads` | Files the page downloaded |
| `browser_status` · `browser_restart` | Engine health; restart the browser and reopen tabs |

**Example prompts**

- *"Open localhost:5173, sign up with test data and tell me if anything errors."*
- *"This button (pick) overflows on mobile. Fix it and verify on all three sizes."*
- *"Why is this request failing? Check the network tab."*
- *"Compare the spacing of these two cards and make them consistent."*

---

## 🧩 How it works

```
 VS Code / Cursor window ──ws──┐
 (more editor windows) ───ws──┤
                              ├── engine (Node) ── Chrome window (its own profile)
 Claude Code ── MCP stdio ────┤   127.0.0.1 only, random token
 Codex ──────── MCP stdio ────┤
 Cursor's agent ─ MCP stdio ──┘
             (mcp/server.js)
```

- A small **engine** owns one Chromium, shown as a normal window you tile next to the editor. The editor extension and each agent's MCP server talk to it, so there's exactly one tab you and your agents drive, and picks land in the chosen agent's prompt in the editor window you used last.
- It starts on demand (from the editor or from an agent's first tool call) and exits after 45 idle minutes. It listens on `127.0.0.1` only and every connection needs the token in `~/.sidepick/token`.
- The browser has its own profile in `~/.sidepick/profile`: your logins persist, and your everyday Chrome is never touched.

### Settings

| Setting | Default | |
|---|---|---|
| `sidepick.homeUrl` | *(start page)* | URL to open when nothing is restored |
| `sidepick.onPick` | `mention` | Put the pick card in the prompt, copy it, or both |
| `sidepick.agent` | `claude` | Which agent's chat gets picks: `claude`, `codex` or, in Cursor, `cursor`. When that agent isn't there, picks go to one that is. Also set from the toolbar's agent menu |
| `sidepick.browser` | `auto` | `auto` downloads its own Chromium; `system` uses installed Chrome/Edge/Brave |
| `sidepick.chromePath` | | A specific Chromium-based executable |
| `sidepick.port` | `47321` | Local engine port |
| `sidepick.nodePath` | *(auto)* | Node.js used for the engine |

### Commands

**Sidepick: Open** · **Pick Element** · **Side by Side** · **Restart Browser Engine** · **Register MCP Server with Claude Code** · **Register MCP Server with Codex** · **Register MCP Server with Cursor**

---

## ❓ FAQ

<details>
<summary><b>Does this work with the Claude Code CLI in a terminal?</b></summary>

Yes. The MCP tools work in any Claude Code session that has the server registered (it's user scope, so every project). Picks are delivered into the prompt of the Claude Code **VS Code extension**; from the CLI, ask Claude to call `browser_picked`, or set `sidepick.onPick` to `clipboard` and paste.
</details>

<details>
<summary><b>Does it work with Codex?</b></summary>

Yes, with OpenAI's Codex extension for VS Code and Cursor (`openai.chatgpt`): register with **Sidepick: Register MCP Server with Codex**, and picks go into the Codex chat (choose the agent in the toolbar's agent menu). The Codex CLI in a terminal gets the same tools from the same `~/.codex/config.toml` entry; picks from the CLI work like with the Claude Code CLI (`browser_picked`, or the clipboard).
</details>

<details>
<summary><b>Does it work with Cursor's own agent?</b></summary>

Yes, in Cursor: register with **Sidepick: Register MCP Server with Cursor** (it adds Sidepick to `~/.cursor/mcp.json`) and choose **Cursor** in the toolbar's agent menu. Picks, marked areas and errors then go into the prompt of the Cursor chat that is selected in the window, with their text, so Cursor's agent doesn't have to read a file first.
</details>

<details>
<summary><b>Codex asks me before every click. Can I turn that off?</b></summary>

Codex asks before any MCP tool that doesn't say it only reads. Sidepick's look-only tools run without asking; clicks, typing, navigation, page scripts, waits and uploads ask. To stop the prompts, run **Sidepick: Register MCP Server with Codex** again and choose **Approve all Sidepick tools** (it writes `default_tools_approval_mode = "approve"` for Sidepick only). Codex can then click, type, run scripts in your page and upload local files on its own. To approve one tool only, add a table for it to `~/.codex/config.toml`, for example `[mcp_servers.sidepick.tools.browser_wait]` with `approval_mode = "approve"`; registering again keeps it.
</details>

<details>
<summary><b>How is this different from Playwright MCP or Cursor's browser?</b></summary>

Playwright-style MCP servers drive a browser window of their own, and you can't point at something in it and hand it to the agent. Sidepick is one tab that you and your agent share: you see every action live, you can take over at any moment, and picking an element hands the agent its context directly, including the component and source line in a React dev build. It also has front-end tools (verify after hot reload, React inspector, network bodies, side-by-side devices) tuned for the edit → check loop.

Cursor's built-in browser has a picker too; it hands its agent the element's DOM path and HTML. Sidepick works with Cursor's agent as well, and its pick names the component and the line of code. [Sidepick vs Cursor's built-in browser](https://mahan-sepehri.github.io/sidepick/vs-cursor-browser/).
</details>

<details>
<summary><b>Which platforms are supported?</b></summary>

macOS and Windows. Both are tested on every change (unit tests, and a smoke test that starts the engine and Chrome and drives a page over MCP), and Windows 11 was also tested by hand in VS Code: picking into the agent's prompt, the start page's dev servers, the camera tool and the browser tools. Linux should work but is untested. Keeping the Chrome window from taking focus while an agent works is tested on macOS only. Reports and fixes are welcome.
</details>

<details>
<summary><b>Does Sidepick send my browsing data anywhere?</b></summary>

Sidepick itself sends nothing to a server of its own: no account, telemetry or analytics. The engine binds to `127.0.0.1` with a token, and its only download is the one-time Chromium build from Google's Chrome for Testing storage. Chrome itself may contact Google services, as any Chrome does.

What your agent reads through the `browser_*` tools (page text, screenshots, console output, network responses) becomes part of your agent conversation (Claude Code, Codex or Cursor), and so goes to that agent's provider like the rest of that conversation.

The agent can do anything you could in that tab, including running JavaScript and reading network headers and bodies, and sign-ins in the Sidepick profile persist. Sidepick is a development browser: use it for your own apps and test accounts, not for banking or personal accounts.
</details>

<details>
<summary><b>My agent doesn't see the browser tools.</b></summary>

Start a *new* Claude Code session after registering. Check with `claude mcp list` that `sidepick` is listed; if not, run **Sidepick: Register MCP Server with Claude Code**. For Codex, start a new Codex chat and check that `~/.codex/config.toml` has a `[mcp_servers.sidepick]` entry (`codex mcp list` shows it too); if not, run **Sidepick: Register MCP Server with Codex**. For Cursor's agent, start a new Cursor chat and check that `sidepick` is listed and switched on in Cursor's MCP settings; if not, run **Sidepick: Register MCP Server with Cursor**. Engine logs are in `~/.sidepick/engine.log`.
</details>

<details>
<summary><b>VS Code asked whether I trust the publisher. Is that normal?</b></summary>

Yes. Since VS Code 1.97, the first install from any publisher you haven't used before asks you to confirm you trust it. It asks once per publisher; updates don't ask again. Sidepick is published as `mahan-sepehri`, from the [source in this repository](https://github.com/mahan-sepehri/sidepick) by its [release workflow](.github/workflows/release.yml).
</details>

<details>
<summary><b>I installed a .vsix before. Should I switch to the store version?</b></summary>

Yes, so you get updates: uninstall Sidepick, reload the window, then install it from the Extensions view. Your settings, logins and the downloaded Chromium stay in `~/.sidepick`.
</details>

<details>
<summary><b>Is it safe to browse anything in it?</b></summary>

Treat it as a development browser, not a hardened one: your agent can run JavaScript in the page and read its network traffic. Use it for your apps and docs, not your bank.
</details>

---

## 🤝 Contributing

Issues and pull requests are welcome. The code is plain JavaScript with no build step:

| Path | What |
|---|---|
| `extension.js` | Editor side: commands, picks → the Claude Code, Codex or Cursor prompt, MCP registration. The agents are listed in `AGENTS` |
| `daemon/daemon.js` | The engine: Chromium, tabs, agent sessions, every tool |
| `daemon/inpage.js` · `daemon/ui.js` · `daemon/fill.js` · `daemon/shell.html` | Scripts injected into pages: picking, React inspection, toolbar, form filler; the side-by-side page |
| `mcp/server.js` | MCP server that forwards the agent's tool calls to the engine |

See [docs/REFERENCE.md](docs/REFERENCE.md#build-from-source) for running a separate test engine while you hack on it.

## License

[MIT](LICENSE). Not affiliated with or endorsed by Anthropic, OpenAI or the makers of Cursor; "Claude" and "Claude Code" are Anthropic's trademarks, "Codex" and "ChatGPT" are OpenAI's and "Cursor" is its owner's, used here to say what this works with.
