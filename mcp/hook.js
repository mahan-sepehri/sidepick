// Claude Code hooks for Sidepick (installed in ~/.claude/settings.json when
// Sidepick registers with Claude Code; see withClaudeHooks in daemon/platform.js).
//
// Why: a Claude Code subagent calls Sidepick's tools through its chat's MCP
// server, and nothing in the call says which agent made it (checked on Claude
// Code 2.1.336). Only a hook sees it.
//
//   pre            PreToolUse on mcp__sidepick__*: leaves a note in the
//                  callers folder, named by the call's tool_use_id, saying who
//                  calls ({ agent: <subagent id>, transcript }). Claude Code
//                  sends the same id to the MCP server with the call (_meta
//                  "claudecode/toolUseId"); the server reads the note and
//                  deletes it. The call's arguments are left alone, so an older
//                  MCP server still running in an open chat (one that refuses
//                  arguments it doesn't know) keeps working: it never looks.
//   subagent-stop  SubagentStop: tells the engine that subagent is done, so the
//                  tab it had to itself is closed.
//
// Cursor hooks (installed in ~/.cursor/hooks.json when Sidepick registers with
// Cursor; see withCursorHooks in daemon/platform.js). Cursor runs one MCP server
// for all of a window's chats and their subagents, and sends nothing with a call
// that says who made it (checked on Cursor 3.34). Its preToolUse hook can
// rewrite a call's arguments, though, and that does reach the server:
//
//   cursor-pre     preToolUse on a subagent's browser_* call: adds
//                  _sidepick: { agent, parent } to its arguments (the server
//                  takes it out before the tool sees them). Only when every
//                  Sidepick MCP server Cursor runs is new enough to take it out
//                  (it says so in the servers folder): an older one refuses
//                  arguments it doesn't know, and the call would fail.
//   cursor-subagent-stop  subagentStop: as subagent-stop above.
//
// A hook must never break the user's session: any failure exits 0 silently
// (for Cursor, with the empty answer "{}", which changes nothing).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const HOME = process.env.SIDEPICK_HOME || path.join(os.homedir(), ".sidepick");
// Always in the user's own ~/.sidepick, also when a test engine has another
// home: the hook and the MCP server must agree on it without being told.
const CALLERS = path.join(os.homedir(), ".sidepick", "callers");
const STALE_MS = 10 * 60 * 1000;
// Sidepick MCP servers that take _sidepick out of a call's arguments: one file per process.
const SERVERS = path.join(os.homedir(), ".sidepick", "servers");
const PROTO = 1;
const okId = id => typeof id === "string" && /^[\w-]{1,120}$/.test(id);
const noteFile = (id, dir = CALLERS) => path.join(dir, `${id}.json`);

// What the note says (null: nothing to say).
function callerOf(input) {
  if (!input || !okId(input.tool_use_id)) return null;
  const caller = {};
  if (typeof input.agent_id === "string" && input.agent_id) caller.agent = input.agent_id.slice(0, 80);
  if (typeof input.transcript_path === "string" && input.transcript_path) caller.transcript = input.transcript_path.slice(0, 1024);
  return caller;
}

function preToolUse(input, dir = CALLERS) {
  const caller = callerOf(input);
  if (!caller) return;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(noteFile(input.tool_use_id, dir), JSON.stringify(caller), { mode: 0o600 });
  // Notes nobody read (an older MCP server, a call refused before it ran): gone after a while.
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    try {
      if (Date.now() - fs.statSync(p).mtimeMs > STALE_MS) fs.rmSync(p, { force: true });
    } catch {}
  }
}

// For the MCP server: the note for this call, read once.
function takeNote(id, dir = CALLERS) {
  if (!okId(id)) return null;
  const p = noteFile(id, dir);
  try {
    const c = JSON.parse(fs.readFileSync(p, "utf8"));
    fs.rmSync(p, { force: true });
    return c && typeof c === "object" && !Array.isArray(c) ? c : null;
  } catch {
    return null;
  }
}

// The engine's port: the one it is listening on, else the default.
function enginePort(home = HOME) {
  try {
    const p = Number(fs.readFileSync(path.join(home, "engine.port"), "utf8").trim());
    if (p > 0 && p < 65536) return p;
  } catch {}
  return Number(process.env.SIDEPICK_PORT) || 47321;
}

function subagentStop(input, home = HOME) {
  const agent = input && (input.agent_id || input.child_conversation_id);
  if (typeof agent !== "string" || !agent) return Promise.resolve();
  let token;
  try {
    token = fs.readFileSync(path.join(home, "token"), "utf8").trim();
  } catch {
    return Promise.resolve(); // no engine has ever run
  }
  return new Promise(resolve => {
    const body = JSON.stringify({ agent: agent.slice(0, 80) });
    const req = http.request(
      { host: "127.0.0.1", port: enginePort(home), path: "/api/agent-end", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "x-cb-token": token }, timeout: 1500 },
      res => {
        res.resume();
        res.on("end", resolve);
      }
    );
    req.on("error", resolve);
    req.on("timeout", () => (req.destroy(), resolve()));
    req.end(body);
  });
}

// For the MCP server: say this process takes _sidepick out (and forget it on exit).
function registerServer(version, dir = SERVERS, pid = process.pid) {
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const f of fs.readdirSync(dir)) if (!alive(Number(f.split(".")[0]))) fs.rmSync(path.join(dir, f), { force: true });
    fs.writeFileSync(path.join(dir, `${pid}.json`), JSON.stringify({ version, proto: PROTO }), { mode: 0o600 });
  } catch {}
}
function unregisterServer(dir = SERVERS, pid = process.pid) {
  try {
    fs.rmSync(path.join(dir, `${pid}.json`), { force: true });
  } catch {}
}
function alive(pid) {
  if (!(pid > 0)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}
const SIDEPICK_SERVER = /sidepick[\\/]+mcp-server\.js|sidepick[^\s"]*[\\/]mcp[\\/]server\.js/i;
// Every Sidepick MCP server Cursor runs takes _sidepick out, and there is one.
// procs: [{ pid, ppid, name, command }], name the program's file name (Cursor
// runs MCP servers from "Cursor Helper: mcp-process" on macOS; a Claude Code
// inside Cursor runs its own from "claude").
// servers: the pids that registered.
const CURSOR_PROGRAM = /^Cursor( Helper\b.*)?(\.exe)?$/i;
function cursorServersReady(procs, servers) {
  const byPid = new Map(procs.map(p => [p.pid, p]));
  const underCursor = p => CURSOR_PROGRAM.test((byPid.get(p.ppid) || {}).name || "");
  const known = procs.filter(p => underCursor(p) && (servers.has(p.pid) || SIDEPICK_SERVER.test(p.command)));
  return known.length > 0 && known.every(p => servers.has(p.pid));
}
const base = p => String(p || "").split(/[\\/]/).pop();
function processes() {
  const { execFileSync } = require("child_process");
  const rows = cmd => execFileSync("ps", ["-axo", `pid=,ppid=,${cmd}=`], { encoding: "utf8", timeout: 3000, maxBuffer: 8 << 20 }).split("\n").map(l => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean);
  const names = new Map(rows("comm").map(m => [Number(m[1]), base(m[3])]));
  return rows("command").map(m => ({ pid: Number(m[1]), ppid: Number(m[2]), name: names.get(Number(m[1])) || "", command: m[3] }));
}
function registeredServers(dir = SERVERS) {
  const set = new Set();
  try {
    for (const f of fs.readdirSync(dir)) {
      try {
        if (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).proto >= PROTO) set.add(Number(f.split(".")[0]));
      } catch {}
    }
  } catch {}
  return set;
}
// Another MCP server of this Cursor with browser_* tools of the same names
// (Playwright MCP, Browser MCP): its calls look the same to this hook.
function otherBrowserServer(roots, home = os.homedir()) {
  const files = [path.join(home, ".cursor", "mcp.json"), ...(Array.isArray(roots) ? roots : []).filter(r => typeof r === "string").map(r => path.join(r, ".cursor", "mcp.json"))];
  for (const f of files) {
    try {
      const servers = JSON.parse(fs.readFileSync(f, "utf8")).mcpServers || {};
      for (const [name, conf] of Object.entries(servers)) if (name !== "sidepick" && /playwright|browsermcp|browser-mcp|browser_use|browser-use/i.test(name + JSON.stringify(conf))) return true;
    } catch {}
  }
  return false;
}
// The answer to Cursor's preToolUse: {} changes nothing. Not on Windows: the
// hooks aren't installed there (untested in a real Windows Cursor).
function cursorPre(input, { procs = processes, servers = registeredServers, home, platform = process.platform } = {}) {
  if (platform === "win32") return {};
  if (!input || typeof input.tool_name !== "string" || !/^MCP:browser_\w+$/.test(input.tool_name)) return {};
  const agent = input.conversation_id;
  const parent = input.parent_agent_id;
  // Only a subagent's calls: the chat's own stay as they are.
  if (typeof agent !== "string" || !agent || typeof parent !== "string" || !parent || agent === parent) return {};
  const args = input.tool_input;
  if (!args || typeof args !== "object" || Array.isArray(args)) return {};
  if (otherBrowserServer(input.workspace_roots, home)) return {};
  if (!cursorServersReady(procs(), servers())) return {};
  return { updated_input: { ...args, _sidepick: { agent: agent.slice(0, 80), parent: parent.slice(0, 80) } } };
}

async function main(mode = process.argv[2]) {
  let answer = {};
  try {
    let input = null;
    try {
      input = JSON.parse(fs.readFileSync(0, "utf8"));
    } catch {}
    mode = mode || (input && input.hook_event_name === "SubagentStop" ? "subagent-stop" : "pre");
    if (mode === "pre") preToolUse(input);
    else if (mode === "subagent-stop") await subagentStop(input);
    else if (mode === "cursor-pre") answer = cursorPre(input);
    else if (mode === "cursor-subagent-stop") await subagentStop(input);
  } catch {}
  if (String(mode).startsWith("cursor-")) {
    try {
      fs.writeSync(1, JSON.stringify(answer));
    } catch {}
  }
  process.exit(0);
}

module.exports = { CALLERS, SERVERS, callerOf, preToolUse, takeNote, subagentStop, enginePort, registerServer, unregisterServer, cursorServersReady, otherBrowserServer, cursorPre, main };

if (require.main === module) main();
