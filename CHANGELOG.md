# Changelog

## 0.40.1

- **A full-page screenshot of a page that is one screen tall came out wrong.** On a right-to-left page with locked mobile zoom and nothing to scroll (an app whose body is clipped and whose inner box scrolls), `browser_screenshot({ fullPage: true })` gave a picture with the content moved to the right and cut off, and an open DevTools drew its "375px × 667px" size label into it. Each such picture also sent the page a `resize` event though no size changed. A part of the page that is on screen already is now taken as it is shown: no move, no label, no event.
- The same holds for the other pictures of something on screen: an element screenshot, the picture of a pick and the before and after pictures of `browser_verify` no longer send the page a `resize` event.
- A full-page picture of a page that does scroll, and a picture of an element that reaches past the screen, still need Chrome to draw past the screen. Chrome sends the page one `resize` event for that (its size does not change), and an open DevTools draws its size label into the picture.
- **Right-to-left pages that overflow sideways.** Viewport and element screenshots of such a page were moved sideways by the width of the overflow, so an element's picture showed the wrong part of the page.
- **Screenshots in a zoomed window.** With the window's page zoom not at 100% and a desktop size (or no fixed size), a screenshot showed the page at the zoom's scale in the corner of a picture with an empty edge, and an element's picture showed the wrong part. Pictures are in the page's own px again at any zoom.

## 0.40.0

- **`browser_verify` says what an edit did to the layout around the element.** It used to compare only the element it was given. An edit that left that element in place but pushed the paragraph under it out of its section, and under the cards below, came back as fine. Every check now also compares the element's neighbours and parents with how they were, and adds a part called **Changed around it**: what moved and by how much, what changed size or wrapped onto a new line, and, marked ✗, what now sticks out of its parent, is cut off, overlaps another element or is hidden under one. A page that starts to scroll sideways is said too.
- That part is a few lines of text, eight at most, with no extra pictures. Elements that moved in the same way share a line. Nothing around the element changed: no such part. Scrolling between two checks is not a move, and after a fix the next check says what is back in place.
- The element's own changes now include how many lines its text takes (`lines of text: 1 → 2`).
- **Page zoom.** Sidepick now works with the browser window zoomed in or out (Cmd or Ctrl with + and −, which Chrome remembers per site). A fixed viewport size is that many CSS px again: at 80% zoom a 1280 px desktop size used to give a page 1600 px wide. This holds for the size sweep and the screenshots per device size too.
- On a phone or tablet size in a zoomed window, clicks, hovers and typing went to the wrong point. The engine now checks where its pointer arrives and corrects for it before it presses anything.
- `browser_scroll` scrolls the distance it is asked for at any zoom.
- `browser_viewport` and `browser_status` give the screen's own pixel ratio, not that times the zoom, and name the zoom when it is not 100%. When you change the zoom while a fixed size is set, the size is set again for the new zoom and the agent's next tool result says so.
- **`browser_click` reports what took the click.** A click that arrived somewhere else, or on Sidepick's own toolbar, is an error that names what was clicked, not a "Clicked". When an element on top of the target took the click, the result warns and names it. A click at a point says which element it landed on.

## 0.39.0

- **Subagents get browser tabs of their own.** When Claude Code, Codex or Cursor's agent runs subagents at the same time, each one works in a background tab of its own: never in the tab you watch, never in another subagent's. Before, a chat's subagents all shared the chat's tab and got in each other's way.
- The notice in a subagent's tab names it, with the description it was given (*Claude's subagent "check pricing on mobile" is working in this tab*), and the notice in another chat's tab names that chat by its title. The tab closes when the subagent finishes, unless you are looking at it.
- Claude Code: registering adds two hooks for Sidepick's tools to `~/.claude/settings.json`, next to your own, and keeps the file as it was as `settings.json.sidepick.bak`. If you registered before, Sidepick offers them once.
- Cursor's agent: the same with two hooks in `~/.cursor/hooks.json` (`hooks.json.sidepick.bak`). Not on Windows yet.
- Codex: nothing to set up. A Codex subagent's tab closes when its Codex chat ends.
- Two sessions opening a tab at the same moment could get the same tab, and one tab then stayed open after its session ended.
- The DevTools button moved into the ⋯ menu.

## 0.38.1

- Works with Cursor's own agent: in Cursor, the agent menu on the toolbar now lists **Cursor** next to Claude Code and Codex. Picks, marked screenshots, changes from Tweak and errors go into the prompt of the Cursor chat that is selected in the window, and the chat opens if it was closed.
- **Sidepick: Register MCP Server with Cursor** adds Sidepick to `~/.cursor/mcp.json` and leaves the other servers there alone. The file as it was is kept next to it as `mcp.json.sidepick.bak`. In Cursor, Sidepick offers it once.
- The agent's pointer in the page and the notices about other chats say "Cursor" when Cursor's agent is the one acting.
- Cursor's agent gets the text of a pick with the message, so it doesn't spend a tool call reading it. Cursor only sends text for a selection made in an editor, so Sidepick opens the pick card in a tab for a moment, adds it to the chat as a selection and closes the tab again. If a Cursor update breaks that, the card is attached as a file (the agent then reads it with one tool call), and if that fails too the pick is copied to the clipboard.
- A pick names the right line after a hot update. When an edit moved code inside a file (a new prop, a new element above), elements that were already on the page could be reported a few lines off until the page was reloaded. React keeps the position an element was first created at, so Sidepick now reads the position from the element as it was last rendered. An element that is the first thing a component returns still has the older position.
- `browser_picked` says how old a pick is in seconds, minutes or hours, and marks one older than ten minutes as old. An agent asks for the last pick when the user says "the one I picked", also when they picked with another tool, such as Cursor's own picker, and used to get an hour-old pick with nothing to set it apart.

## 0.37.1

- The store pages open with a recording of Sidepick at work: click **Browser** in the status bar, open a dev server from the start page, pick a button, ask Claude Code to change it, and see the page update.
- Setup now says where the **Browser** button is (the right end of the status bar), that **Sidepick: Open** in the Command Palette opens it too, and that the shortcut on Windows also works on Linux.

## 0.37.0

- New tool, **`browser_mock`**: your agent can change what an API call gets back in the shared browser (another status and body, a network failure, or a slower answer) to check empty, error, offline and loading states without editing your code or your backend. A mock matches by URL (text or pattern) and method, can answer once or every time, and also answers the CORS preflight of a call to another origin, so it works with no server running there.
- Mocks belong to the chat that set them and end with it. They keep working with side by side on or off, in every pane, and after a browser restart.
- The toolbar shows an amber count while mocks are active. Click it to see each one (what it returns, how many calls it answered, which agent set it), remove one with × or all with **Clear all**. The agent is told in its next tool result when you remove one.
- The network list marks answered calls `[mocked #N]`, and console errors from a mocked call say so, so neither you nor the agent takes a mocked 500 for a real one.

## 0.36.7

- New toolbar tool, **Tweak**: change the page by hand and let your agent make the change in the code. Click an element, then rewrite its text (in the panel, or double-click it on the page), and pick a font size, weight and text colour from the ones your project's CSS already has: sizes and weights from its utility classes, tokens and font files, colours from its text colours and colour tokens. Undo and redo, flip between **Before** and **After**, take back single changes from the list, or discard everything.
- Tweak also sets **spacing** (padding, margin and gap, for all sides or the ones you choose), the **fill**, the **border** (width and colour) and the **corner radius**, on the steps your project's CSS has: its spacing and radius tokens, its utility classes, and for Tailwind 4 the multiples of `--spacing`. The element's padding or margin is drawn on the page while you change it.
- Hover a size, colour or step and the page shows it at once; a click keeps it. A dot marks the sizes, weights and colours the page's text already uses.
- Unsent changes survive a reload of the page, the dev server's included: they are made again on the reloaded page, each on the element it was made on, also when the page has grown around it.
- Change several elements together: the similar ones next to the selected element, every similar one on the page, or the ones you click. One change, one step to undo, one entry in the card.
- Works with any CSS, not only Tailwind: Bootstrap, plain CSS with custom properties, CSS modules, CSS-in-JS. Class names a build tool generated are never suggested to the agent.
- **Send** puts one card into the agent's chat with every change as `property: before → after` (sides with the same change as one line), the class or token the project has for the new value, and a pick number for each element, so `browser_verify({pick: N})` shows the agent whether its edit matches. The page goes back to what the code renders.
- Tweak, more for text: **line height** (the project's line-height classes and tokens), **alignment** (start, centre, end, justify, by the text's direction), **wrapping** (wrap, no wrap, balanced, pretty) and **cutting long text short with "…"** on one line or a number of lines. The Text tab is split into Type and Paragraph. In the card, cutting short is one line: `truncate: off → 2 lines (.line-clamp-2)`.
- Tweak can **move elements**. Drag one on the page: a line shows where it will land, the container that takes it is outlined, and a tip says it in words ("Move after a “Docs”"). Or use the panel's Earlier, Later, Out before and Out after. Dragged over one of its own kind (another card of the row) it lands beside that one; near a container's edge, beside the container; else inside it. A list item stays in a list, a table row in a table. Moves undo, show in Before / After, come back after a reload, and go to the agent as `move: 1st of 3 in div.stats, before … → 3rd of 3 in div.stats, after …`, with the code line of what the element now sits beside. On a React or Vue page, the framework taking away or adding next to a moved element no longer blanks the page.
- Measure: hold Shift while measuring (the toolbar button, or ⌥ then Shift) and the edges of the element under the pointer run on across the page as dashed lines, to check what lines up with it. Nothing is drawn until Shift is held.
- The engine takes its pictures of a tab one at a time. Two element pictures started at the same moment (a pick while the agent takes a screenshot, for instance) could leave the window showing only a scrap of the page.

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
