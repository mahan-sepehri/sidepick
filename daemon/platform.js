// What differs between macOS, Linux and Windows: finding programs on the
// machine, stopping processes, running a CLI. Shared by the editor extension,
// the launcher and the engine.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, execFile } = require("child_process");

const IS_WIN = process.platform === "win32";

// Full path of a command on PATH, or "". On macOS/Linux through a login shell,
// because an editor started from the Dock does not see the PATH of the shell.
function which(cmd, { isWin = IS_WIN } = {}) {
  try {
    if (isWin) {
      // A busy machine (antivirus scanning, first logon) can take seconds here.
      const out = execFileSync("where.exe", [cmd], { encoding: "utf8", timeout: 15000, windowsHide: true });
      const hits = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      // `where` also lists npm's extensionless sh scripts: prefer what Windows can run.
      return pickWindowsHit(hits);
    }
    const p = execFileSync(process.env.SHELL || "/bin/zsh", ["-lc", `command -v ${cmd}`], { encoding: "utf8", timeout: 4000 }).trim();
    return p && fs.existsSync(p) ? p : "";
  } catch {
    return "";
  }
}

function pickWindowsHit(hits) {
  for (const ext of [".exe", ".cmd", ".bat"]) {
    const h = hits.find(x => x.toLowerCase().endsWith(ext));
    if (h) return h;
  }
  return "";
}

// Where Node is usually installed, before asking PATH.
function nodeCandidates({ isWin = IS_WIN, env = process.env } = {}) {
  if (isWin) {
    const list = [];
    for (const base of [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, "Programs")]) {
      if (base) list.push(path.win32.join(base, "nodejs", "node.exe"));
    }
    if (env.NVM_SYMLINK) list.push(path.win32.join(env.NVM_SYMLINK, "node.exe"));
    if (env.LOCALAPPDATA) list.push(path.win32.join(env.LOCALAPPDATA, "Volta", "bin", "node.exe"));
    return list;
  }
  return ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"];
}

// A real Node to run the engine and the MCP server, or "".
function findNode(custom) {
  for (const c of [custom, ...nodeCandidates()]) if (c && fs.existsSync(c)) return c;
  const p = which("node");
  return p && fs.existsSync(p) ? p : "";
}

// The `claude` CLI on this machine, or "".
function findClaude() {
  const home = os.homedir();
  const known = IS_WIN
    ? [
        path.join(home, ".local", "bin", "claude.exe"), // the native installer
        process.env.APPDATA && path.join(process.env.APPDATA, "npm", "claude.cmd"), // npm install -g, default prefix
        process.env.npm_config_prefix && path.join(process.env.npm_config_prefix, "claude.cmd"),
      ].filter(Boolean)
    : [path.join(home, ".local", "bin", "claude"), path.join(home, ".claude", "local", "claude")];
  const p = which("claude");
  if (p) return p;
  return known.find(k => fs.existsSync(k)) || "";
}

// Runs a CLI and resolves { code, out }. A .cmd/.bat (npm's shims on Windows)
// can only run through cmd.exe, so its arguments are quoted for it.
function runCli(file, args, { timeout = 30000, env } = {}) {
  return new Promise(resolve => {
    const opts = { timeout, windowsHide: true, encoding: "utf8", env: env ? { ...process.env, ...env } : process.env };
    const done = (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, out: `${stdout || ""}${stderr || ""}`.trim() || (err ? err.message : "") });
    try {
      if (IS_WIN && /\.(cmd|bat)$/i.test(file)) {
        const line = [file, ...args].map(cmdQuote).join(" ");
        execFile(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${line}"`], { ...opts, windowsVerbatimArguments: true }, done);
      } else execFile(file, args, opts, done);
    } catch (e) {
      resolve({ code: 1, out: e.message });
    }
  });
}

// One argument for cmd.exe. Inside double quotes cmd leaves & | < > ( ) ^
// alone; only a quote, a line break or a %VAR% could change the command.
function cmdQuote(a) {
  const s = String(a);
  if (/[\r\n"%]/.test(s)) throw new Error(`argument not safe for cmd.exe: ${s}`);
  return `"${s}"`;
}

// Stops every process whose command line contains `fragment` (the engine uses
// it for "--user-data-dir=<profile>": a Chrome left behind holds the profile).
// Synchronous, best effort.
function killByCommandLine(fragment) {
  if (!fragment) return;
  try {
    if (IS_WIN) {
      // The fragment goes through the environment, never into the script text.
      const script = "$f = $env:SIDEPICK_KILL_MATCH; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($f) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], {
        stdio: "ignore",
        timeout: 15000,
        windowsHide: true,
        env: { ...process.env, SIDEPICK_KILL_MATCH: fragment },
      });
    } else {
      execFileSync("pkill", ["-9", "-f", "--", fragment], { stdio: "ignore", timeout: 5000 });
    }
  } catch {}
}

// Ids of the processes whose command line contains `fragment` (not this one).
function findByCommandLine(fragment) {
  try {
    let out;
    if (IS_WIN) {
      const script = "$f = $env:SIDEPICK_FIND_MATCH; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($f) } | ForEach-Object { $_.ProcessId }";
      out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 15000, windowsHide: true, env: { ...process.env, SIDEPICK_FIND_MATCH: fragment } });
    } else {
      out = execFileSync("pgrep", ["-f", "--", fragment], { encoding: "utf8", timeout: 5000 });
    }
    return out.split(/\s+/).map(Number).filter(n => n && n !== process.pid);
  } catch {
    return [];
  }
}

// The command line a process was started with, or "" when unknown.
function commandLineOf(pid) {
  try {
    if (IS_WIN) {
      return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`], { encoding: "utf8", timeout: 15000, windowsHide: true }).trim();
    }
    return execFileSync("ps", ["-p", String(Number(pid)), "-o", "command="], { encoding: "utf8", timeout: 5000 }).trim();
  } catch {
    return "";
  }
}

// Forces a process (and on Windows its children) to stop.
function killPid(pid) {
  if (!pid) return;
  try {
    if (IS_WIN) execFileSync("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", timeout: 8000, windowsHide: true });
    else process.kill(pid, "SIGKILL");
  } catch {}
}

module.exports = { IS_WIN, which, pickWindowsHit, nodeCandidates, findNode, findClaude, runCli, cmdQuote, killByCommandLine, killPid, commandLineOf, findByCommandLine };

// Arguments of `claude mcp add` for Sidepick's MCP server. When the runtime is
// the editor's own (Electron), it must be told to act as Node, or it opens an
// editor window instead of running the server.
function mcpAddArgs({ name = "sidepick", nodePath, env = {}, script }) {
  const envArgs = Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]);
  return ["mcp", "add", "--scope", "user", name, ...envArgs, "--", nodePath, script];
}

// A registration that starts the editor itself (Cursor.exe, Code…) without
// ELECTRON_RUN_AS_NODE: written by Sidepick up to 0.35.0 on machines where no
// Node was found (every Windows machine). It never worked.
function mcpEntryBroken(entry) {
  if (!entry || typeof entry.command !== "string") return false;
  const base = entry.command.split(/[\\/]/).pop();
  const editor = /^(cursor|code|code - insiders|codium|windsurf|electron)(\.exe)?$/i.test(base) || /\.app\/Contents\/MacOS\//.test(entry.command);
  return editor && !(entry.env && entry.env.ELECTRON_RUN_AS_NODE);
}

// ---------- Codex: ~/.codex/config.toml ----------
// The keys of Sidepick's [mcp_servers.sidepick] table that Sidepick writes.
// approveAll: Codex runs every Sidepick tool without asking; otherwise it asks
// before the tools that change the page (the read-only ones say so with
// readOnlyHint).
function codexMcpKeys({ nodePath, env = {}, script, approveAll = false }) {
  const q = v => JSON.stringify(v);
  const keys = ["command = " + q(nodePath), "args = [" + q(script) + "]"];
  const envs = Object.entries(env);
  if (envs.length) keys.push("env = { " + envs.map(([k, v]) => k + " = " + q(v)).join(", ") + " }");
  if (approveAll) keys.push('default_tools_approval_mode = "approve"');
  return keys;
}
const codexMcpToml = entry => ["[mcp_servers.sidepick]", ...codexMcpKeys(entry), ""].join("\n");

// A table header line ("[a.b]", "[[a.b]]", with or without a comment after
// it) gives its key path, without quotes or spaces; any other line gives null.
function tomlTable(line) {
  const m = /^\s*\[\[?\s*([^\[\]]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
  return m ? m[1].replace(/\s*\.\s*/g, ".").replace(/["']/g, "") : null;
}
const CODEX_TABLE = "mcp_servers.sidepick";
const SIDEPICK_KEY = "(?:sidepick|\"sidepick\"|'sidepick')";
// The keys Sidepick owns in its table: they are replaced; the others (a
// timeout, enabled_tools…) and the per-tool approvals are the user's and stay.
const OWNED_KEY = /^\s*(?:command|args|env|default_tools_approval_mode)\s*[=.]/;

// The lines of a config, cut into the root part and one section per table:
// [{ key, lines }], the header line first in each table's lines.
function tomlSections(lines) {
  const out = [{ key: "", lines: [] }];
  for (const line of lines) {
    const key = tomlTable(line);
    if (key !== null) out.push({ key, lines: [] });
    out[out.length - 1].lines.push(line);
  }
  return out;
}

// lines without the key lines that match "owned" (a value that runs over
// several lines, such as an array, goes with its key).
function withoutKeys(lines, owned) {
  const out = [];
  let depth = 0;
  for (const line of lines) {
    if (depth <= 0 && !owned.test(line)) {
      out.push(line);
      continue;
    }
    // Brackets outside strings say whether the value continues on the next line.
    const bare = line.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, "").replace(/#.*$/, "");
    depth += (bare.match(/[[{]/g) || []).length - (bare.match(/[\]}]/g) || []).length;
  }
  return out;
}

// Whether the config defines Sidepick's server in any spelling: its table, or
// a key of the mcp_servers table.
function codexHasMcp(text) {
  const sections = tomlSections(text.split(/\r?\n/));
  const inline = (s, re) => s.lines.some(l => re.test(l));
  return sections.some(
    s =>
      s.key === CODEX_TABLE ||
      (s.key === "" && inline(s, new RegExp("^\\s*mcp_servers\\s*\\.\\s*" + SIDEPICK_KEY + "\\s*[=.]"))) ||
      (s.key === "mcp_servers" && inline(s, new RegExp("^\\s*" + SIDEPICK_KEY + "\\s*[=.]")))
  );
}

// The config text with Sidepick's server set to "entry" (see codexMcpKeys).
// Only what Sidepick owns changes: its command, args, env and approval of all
// tools. The rest of its table, the per-tool approvals under it and the rest
// of the file stay as they are. Throws when the file defines mcp_servers in a
// way a table can't be added to.
function withCodexMcp(text, entry) {
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  const keys = codexMcpKeys(entry);
  const sections = tomlSections(text.split(/\r?\n/));
  if (sections[0].lines.some(l => /^\s*mcp_servers\s*=/.test(l))) throw new Error("mcp_servers is written on one line in this file; add Sidepick there by hand");
  let written = false;
  const out = [];
  for (const s of sections) {
    if (s.key === CODEX_TABLE && !written) {
      // Sidepick's table: its header (and a comment on it) stays, then
      // Sidepick's keys, then whatever else was in the table.
      written = true;
      out.push(s.lines[0], ...keys, ...withoutKeys(s.lines.slice(1), OWNED_KEY));
    } else if (s.key === CODEX_TABLE || s.key === CODEX_TABLE + ".env") {
      // A second table, or env as a table of its own: both would clash with
      // the keys just written. Comments that lead up to the next table stay.
      const rest = s.lines.slice(1);
      let last = rest.length;
      while (last > 0 && /^\s*(#.*)?$/.test(rest[last - 1])) last--;
      const tail = rest.slice(last);
      const comment = tail.findIndex(l => /^\s*#/.test(l));
      if (comment >= 0) out.push(...tail.slice(comment));
    } else if (s.key === "") {
      // Sidepick written as keys of the root: mcp_servers.sidepick.command = …
      out.push(...withoutKeys(s.lines, new RegExp("^\\s*mcp_servers\\s*\\.\\s*" + SIDEPICK_KEY + "\\s*[=.]")));
    } else if (s.key === "mcp_servers") {
      // …or of the mcp_servers table: sidepick = { command = … }
      out.push(s.lines[0], ...withoutKeys(s.lines.slice(1), new RegExp("^\\s*" + SIDEPICK_KEY + "\\s*[=.]")));
    } else out.push(...s.lines);
  }
  if (written) return out.join(eol);
  const head = out.join(eol).replace(/\s+$/, "");
  return (head ? head + eol + eol : "") + ["[" + CODEX_TABLE + "]", ...keys, ""].join(eol);
}

// Whether Sidepick's table approves every tool.
function codexApprovesAll(text) {
  const table = tomlSections(text.split(/\r?\n/)).find(s => s.key === CODEX_TABLE);
  return !!table && table.lines.some(l => /^\s*default_tools_approval_mode\s*=\s*"approve"/.test(l));
}

// ---------- which agent gets the picks ----------
// agents: [{ id, installed }], in order of preference. The agent the setting
// names when its extension is installed, else the first one installed (else
// the named one, so a message can say that it isn't there).
function chooseAgent(setting, agents) {
  const named = agents.find(a => a.id === setting);
  if (named && named.installed) return named.id;
  return (agents.find(a => a.installed) || named || agents[0]).id;
}

// ---------- Cursor: ~/.cursor/mcp.json ----------
// Cursor's own agent reads its MCP servers from the "mcpServers" object of
// this JSON file. Only Sidepick's entry is set; the other servers, and keys
// the user added to Sidepick's entry, stay.
const plainObject = v => !!v && typeof v === "object" && !Array.isArray(v);
function cursorMcpConfig(text) {
  const body = (text || "").replace(/^\uFEFF/, "");
  if (!body.trim()) return {};
  let conf;
  try {
    conf = JSON.parse(body);
  } catch {
    conf = null;
  }
  if (!plainObject(conf) || ("mcpServers" in conf && !plainObject(conf.mcpServers))) throw new Error("~/.cursor/mcp.json is not in the form Sidepick knows; add the sidepick server to it by hand");
  return conf;
}
function withCursorMcp(text, { nodePath, env = {}, script }) {
  const conf = cursorMcpConfig(text);
  const was = JSON.stringify(conf);
  const servers = conf.mcpServers || {};
  const old = plainObject(servers.sidepick) ? servers.sidepick : {};
  // The editor's own runtime needs ELECTRON_RUN_AS_NODE; a real Node must not keep it from an earlier registration.
  const oldEnv = plainObject(old.env) ? { ...old.env } : {};
  delete oldEnv.ELECTRON_RUN_AS_NODE;
  const entry = { ...old, command: nodePath, args: [script], env: { ...oldEnv, ...env } };
  if (!Object.keys(entry.env).length) delete entry.env;
  delete entry.url;
  conf.mcpServers = { ...servers, sidepick: entry };
  // Nothing to change: the file stays as the user formatted it.
  if (JSON.stringify(conf) === was && (text || "").trim()) return text;
  const indent = (/^([ \t]+)"/m.exec(text || "") || [])[1] || "  ";
  const out = JSON.stringify(conf, null, indent) + "\n";
  return /\r\n/.test(text || "") ? out.replace(/\n/g, "\r\n") : out;
}
function cursorHasMcp(text) {
  try {
    return plainObject(cursorMcpConfig(text).mcpServers && cursorMcpConfig(text).mcpServers.sidepick);
  } catch {
    return false;
  }
}

// ---------- Claude Code: hooks in ~/.claude/settings.json ----------
// A Claude Code subagent calls Sidepick's tools through its chat's MCP server,
// and only a hook can tell which agent made a call (mcp/hook.js). Sidepick's
// two hooks: PreToolUse on its own tools only, and SubagentStop. Claude Code
// runs hook commands in a shell (bash, also on Windows), hence the quoting.
const CLAUDE_HOOK_EVENTS = { PreToolUse: { matcher: "mcp__sidepick__.*", mode: "pre" }, SubagentStop: { mode: "subagent-stop" } };
const shQuote = s => `"${String(s).replace(/(["\\$`])/g, "\\$1")}"`;
function claudeHookCommand({ nodePath, env = {}, script }, mode) {
  const envs = Object.entries(env).map(([k, v]) => `${k}=${shQuote(v)} `).join("");
  return `${envs}${shQuote(nodePath)} ${shQuote(script)} ${mode}`;
}
// A hook entry Sidepick wrote: its command runs Sidepick's hook script.
const isSidepickHook = h => plainObject(h) && typeof h.command === "string" && /sidepick[\\/]+claude-hook\.js/i.test(h.command);
function claudeSettings(text) {
  const body = (text || "").replace(/^\uFEFF/, "");
  if (!body.trim()) return {};
  let conf;
  try {
    conf = JSON.parse(body);
  } catch {
    conf = null;
  }
  if (!plainObject(conf) || ("hooks" in conf && !plainObject(conf.hooks))) throw new Error("~/.claude/settings.json is not in the form Sidepick knows (it must be plain JSON)");
  for (const ev of Object.keys(CLAUDE_HOOK_EVENTS)) if (conf.hooks && ev in conf.hooks && !Array.isArray(conf.hooks[ev])) throw new Error(`~/.claude/settings.json: hooks.${ev} is not a list`);
  return conf;
}
// The settings text with Sidepick's hooks set (or taken out: remove), every
// other setting and hook as it was. Unchanged settings keep the user's formatting.
function withClaudeHooks(text, { nodePath, env = {}, script, remove = false }) {
  const conf = claudeSettings(text);
  const was = JSON.stringify(conf);
  const hooks = { ...(conf.hooks || {}) };
  for (const [ev, { matcher, mode }] of Object.entries(CLAUDE_HOOK_EVENTS)) {
    // Earlier Sidepick entries out (an older path, or another Node), the user's own kept.
    const list = (hooks[ev] || [])
      .map(g => (plainObject(g) && Array.isArray(g.hooks) && g.hooks.some(isSidepickHook) ? { ...g, hooks: g.hooks.filter(h => !isSidepickHook(h)) } : g))
      .filter(g => !(plainObject(g) && Array.isArray(g.hooks) && !g.hooks.length));
    if (!remove) list.push({ ...(matcher ? { matcher } : {}), hooks: [{ type: "command", command: claudeHookCommand({ nodePath, env, script }, mode), timeout: 10 }] });
    if (list.length) hooks[ev] = list;
    else delete hooks[ev];
  }
  if (Object.keys(hooks).length) conf.hooks = hooks;
  else delete conf.hooks;
  if (JSON.stringify(conf) === was && (text || "").trim()) return text;
  const indent = (/^([ \t]+)"/m.exec(text || "") || [])[1] || "  ";
  const out = JSON.stringify(conf, null, indent) + "\n";
  return /\r\n/.test(text || "") ? out.replace(/\n/g, "\r\n") : out;
}
// Both of Sidepick's hooks are there, running this script.
function claudeHasHooks(text, script) {
  try {
    const hooks = claudeSettings(text).hooks || {};
    return Object.keys(CLAUDE_HOOK_EVENTS).every(ev => (hooks[ev] || []).some(g => plainObject(g) && Array.isArray(g.hooks) && g.hooks.some(h => isSidepickHook(h) && (!script || h.command.includes(shQuote(script))))));
  } catch {
    return false;
  }
}

// Cursor's hooks (~/.cursor/hooks.json): the same script, Cursor's own modes.
// preToolUse's matcher "MCP" matches every MCP tool ("MCP:<tool>"); the script
// answers {} (no change) for anything but a Sidepick subagent's call.
const CURSOR_HOOK_EVENTS = { preToolUse: { matcher: "MCP", mode: "cursor-pre" }, subagentStop: { mode: "cursor-subagent-stop" } };
function cursorHooksConf(text) {
  const body = (text || "").replace(/^\uFEFF/, "");
  if (!body.trim()) return {};
  let conf;
  try {
    conf = JSON.parse(body);
  } catch {
    conf = null;
  }
  if (!plainObject(conf) || ("hooks" in conf && !plainObject(conf.hooks))) throw new Error("~/.cursor/hooks.json is not in the form Sidepick knows (it must be plain JSON)");
  for (const ev of Object.keys(CURSOR_HOOK_EVENTS)) if (conf.hooks && ev in conf.hooks && !Array.isArray(conf.hooks[ev])) throw new Error(`~/.cursor/hooks.json: hooks.${ev} is not a list`);
  return conf;
}
// Not installed on Windows: Cursor runs hook commands through PowerShell there
// (Cursor 3.34's hook runner), and that is untested.
function withCursorHooks(text, { nodePath, env = {}, script, remove = false }) {
  const conf = cursorHooksConf(text);
  const was = JSON.stringify(conf);
  const hooks = { ...(conf.hooks || {}) };
  for (const [ev, { matcher, mode }] of Object.entries(CURSOR_HOOK_EVENTS)) {
    const list = (hooks[ev] || []).filter(h => !isSidepickHook(h));
    if (!remove) list.push({ command: claudeHookCommand({ nodePath, env, script }, mode), ...(matcher ? { matcher } : {}), timeout: 10 });
    if (list.length) hooks[ev] = list;
    else delete hooks[ev];
  }
  if (Object.keys(hooks).length) conf.hooks = hooks;
  else delete conf.hooks;
  if (JSON.stringify(conf) === was && (text || "").trim()) return text;
  const indent = (/^([ \t]+)"/m.exec(text || "") || [])[1] || "  ";
  const out = JSON.stringify(conf.hooks && !("version" in conf) ? { version: 1, ...conf } : conf, null, indent) + "\n";
  return /\r\n/.test(text || "") ? out.replace(/\n/g, "\r\n") : out;
}
function cursorHasHooks(text, script) {
  const quoted = shQuote(script);
  try {
    const hooks = cursorHooksConf(text).hooks || {};
    return Object.keys(CURSOR_HOOK_EVENTS).every(ev => (hooks[ev] || []).some(h => isSidepickHook(h) && (!script || h.command.includes(quoted))));
  } catch {
    return false;
  }
}

// The line above a pick in browser_picked's answer: how old it is, and for the
// newest one a caution once it is old. An agent asks for the last pick whenever
// the user says "the one I picked" and no card is in the prompt, also when the
// user picked with another tool (Cursor's own picker pastes a DOM path), so an
// hour-old pick must not read as the answer.
const OLD_PICK_MS = 10 * 60 * 1000;
function pickAge(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s}s`;
  if (s < 90 * 60) return `${Math.round(s / 60)} min`;
  return `${Math.round(s / 3600)} h`;
}
function pickedHeading(index, ageMs) {
  const head = `${index === 0 ? "Most recent" : `#${index + 1}`} (${pickAge(ageMs)} ago):`;
  if (index !== 0 || ageMs <= OLD_PICK_MS) return head;
  return `${head}\nAn old pick: it may not be what the user means now. If the prompt itself describes an element (a DOM path or its HTML), go by the prompt.`;
}

module.exports.withCursorMcp = withCursorMcp;
module.exports.withClaudeHooks = withClaudeHooks;
module.exports.claudeHasHooks = claudeHasHooks;
module.exports.withCursorHooks = withCursorHooks;
module.exports.cursorHasHooks = cursorHasHooks;
module.exports.claudeHookCommand = claudeHookCommand;
module.exports.pickAge = pickAge;
module.exports.pickedHeading = pickedHeading;
module.exports.cursorHasMcp = cursorHasMcp;
module.exports.codexMcpToml = codexMcpToml;
module.exports.withCodexMcp = withCodexMcp;
module.exports.codexApprovesAll = codexApprovesAll;
module.exports.codexHasMcp = codexHasMcp;
module.exports.chooseAgent = chooseAgent;
module.exports.mcpAddArgs = mcpAddArgs;
module.exports.mcpEntryBroken = mcpEntryBroken;

// Listening TCP ports and the program behind each: [{ port, cmd }], one entry
// per port. macOS: lsof. Windows: netstat for the ports, tasklist for the names
// (lsof does not exist there). Never throws: an empty list when neither works.
function parseLsof(out) {
  const found = [];
  let cmd = "";
  for (const line of out.split("\n")) {
    if (line[0] === "c") cmd = line.slice(1);
    else if (line[0] === "n") {
      const m = /:(\d+)$/.exec(line);
      if (m) found.push({ port: Number(m[1]), cmd });
    }
  }
  return found;
}

// `netstat -ano` lines: "  TCP    [::1]:5173    [::]:0    LISTENING    1234".
// `tasklist /fo csv /nh` lines: "\"node.exe\",\"1234\",\"Console\",\"1\",\"40,000 K\"".
function parseNetstat(netstat, tasklist) {
  const names = new Map();
  for (const line of tasklist.split(/\r?\n/)) {
    const m = /^"([^"]*)","(\d+)"/.exec(line);
    if (m) names.set(Number(m[2]), m[1].replace(/\.exe$/i, ""));
  }
  const found = [];
  for (const line of netstat.split(/\r?\n/)) {
    const m = /^\s*TCP\s+(\S+):(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i.exec(line);
    if (m) found.push({ port: Number(m[2]), cmd: names.get(Number(m[3])) || "" });
  }
  return found;
}

function listeningPorts() {
  const run = (file, args) =>
    new Promise(res => execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 8 << 20 }, (_e, stdout) => res(String(stdout || ""))));
  if (IS_WIN) return Promise.all([run("netstat.exe", ["-ano", "-p", "TCP"]), run("netstat.exe", ["-ano", "-p", "TCPv6"]), run("tasklist.exe", ["/fo", "csv", "/nh"])]).then(([v4, v6, tl]) => parseNetstat(v4 + "\n" + v6, tl));
  return run("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"]).then(parseLsof);
}

module.exports.listeningPorts = listeningPorts;
module.exports.parseNetstat = parseNetstat;
module.exports.parseLsof = parseLsof;

// An image file onto the system clipboard, as a picture (for pasting into the
// Claude prompt). macOS: osascript. Windows: WinForms, which needs an STA thread
// (-STA). Returns whether it worked.
function copyImageFile(file) {
  if (!file) return false;
  try {
    if (process.platform === "darwin") {
      execFileSync("/usr/bin/osascript", ["-e", `set the clipboard to (read (POSIX file ${JSON.stringify(file)}) as «class PNGf»)`], { timeout: 5000, stdio: "ignore" });
      return true;
    }
    if (IS_WIN) {
      const script = "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $i = [System.Drawing.Image]::FromFile($env:SIDEPICK_IMAGE); [System.Windows.Forms.Clipboard]::SetImage($i); $i.Dispose()";
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", script], { timeout: 15000, stdio: "ignore", windowsHide: true, env: { ...process.env, SIDEPICK_IMAGE: file } });
      return true;
    }
  } catch {}
  return false;
}

// How the user pastes, for messages.
const PASTE_KEY = process.platform === "darwin" ? "⌘V" : "Ctrl+V";

module.exports.copyImageFile = copyImageFile;
module.exports.PASTE_KEY = PASTE_KEY;

// Windows: brings the visible window of a process whose command line contains
// `fragment` to the front. Chrome's own bringToFront cannot do it there: a
// process that is not in front may only flash its taskbar button. A tapped
// Alt key lifts that lock for the SetForegroundWindow that follows (the usual
// workaround). Prefers the window whose title starts with `title`. Resolves to
// whether a window came to the front.
function raiseWindowOf(fragment, title = "") {
  if (!IS_WIN) return Promise.resolve(false);
  const script = [
    'Add-Type @"',
    "using System; using System.Runtime.InteropServices;",
    "public class SidepickFg {",
    '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);',
    '  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);',
    '  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);',
    '  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);',
    "}",
    '"@',
    "$f = $env:SIDEPICK_RAISE_MATCH; $t = $env:SIDEPICK_RAISE_TITLE",
    "$ids = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($f) } | ForEach-Object { $_.ProcessId }",
    "$w = @(Get-Process -Id $ids -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })",
    "if (!$w.Count) { 'none'; exit }",
    "$p = ($w | Where-Object { $t -and $_.MainWindowTitle.StartsWith($t) } | Select-Object -First 1); if (!$p) { $p = $w[0] }",
    "$h = $p.MainWindowHandle",
    "[SidepickFg]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [SidepickFg]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)",
    "if ([SidepickFg]::IsIconic($h)) { [SidepickFg]::ShowWindow($h, 9) | Out-Null }",
    "[SidepickFg]::SetForegroundWindow($h)",
  ].join("\n");
  return new Promise(resolve => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 15000, windowsHide: true, env: { ...process.env, SIDEPICK_RAISE_MATCH: fragment, SIDEPICK_RAISE_TITLE: title } },
      (_e, stdout) => resolve(/True/.test(stdout || ""))
    );
  });
}

module.exports.raiseWindowOf = raiseWindowOf;
