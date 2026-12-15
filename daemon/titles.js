// Readable names for Claude Code agents, for the notice in a tab an agent has
// to itself: the chat's title (the one /resume shows, or the user's /rename)
// and a subagent's description (what it was launched to do).
//
// Read from Claude Code's own files next to the chat's transcript. They are
// not an API and may change in any version (seen in 2.1.336): anything missing
// or unreadable gives null, and the caller falls back to "Claude chat 2".
// The transcript path comes from Sidepick's PreToolUse hook (mcp/hook.js);
// only a .jsonl file in a "projects" folder is read.
"use strict";

const fs = require("fs");
const path = require("path");

const MAX = 40;
const TAIL_START = 256 * 1024;
const TAIL_MAX = 16 * 1024 * 1024;

// A transcript path worth reading: absolute, .jsonl, inside a "projects" folder.
function okTranscript(p) {
  return typeof p === "string" && p.length < 1024 && path.isAbsolute(p) && p.endsWith(".jsonl") && path.normalize(p).split(path.sep).includes("projects");
}

// One line, no control characters, at most `max` characters (an ellipsis when cut).
function tidy(s, max = MAX) {
  if (typeof s !== "string") return null;
  const t = s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const chars = [...t];
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : t;
}

// The chat's title: the last "custom-title" (a /rename) wins over the last
// "ai-title". Reads the end of the file, more of it until a title shows up.
function sessionTitle(transcript) {
  if (!okTranscript(transcript)) return null;
  let fd;
  try {
    fd = fs.openSync(transcript, "r");
    const size = fs.fstatSync(fd).size;
    for (let want = TAIL_START; ; want *= 2) {
      const len = Math.min(size, want, TAIL_MAX);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      let custom = null;
      let ai = null;
      for (const line of buf.toString("utf8").split("\n")) {
        if (!line.includes('"custom-title"') && !line.includes('"ai-title"')) continue;
        let o;
        try {
          o = JSON.parse(line);
        } catch {
          continue; // the first line of a chunk may be cut
        }
        if (o && o.type === "custom-title" && typeof o.customTitle === "string") custom = o.customTitle;
        if (o && o.type === "ai-title" && typeof o.aiTitle === "string") ai = o.aiTitle;
      }
      if (custom || ai || len >= size || len >= TAIL_MAX) return tidy(custom) || tidy(ai);
    }
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

// Where Claude Code keeps a subagent's description. The hook may give the
// chat's transcript (…/<chat>.jsonl) or the subagent's own (…/subagents/agent-<id>.jsonl).
function subagentMetaPath(transcript, agent) {
  const b = path.basename(transcript, ".jsonl");
  if (b.startsWith("agent-")) return path.join(path.dirname(transcript), `agent-${agent}.meta.json`);
  return path.join(path.dirname(transcript), b, "subagents", `agent-${agent}.meta.json`);
}

// What the subagent was launched to do ("ping checker"), else its type.
function subagentTitle(transcript, agent) {
  if (!okTranscript(transcript) || !/^[\w.-]{1,80}$/.test(String(agent))) return null;
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(subagentMetaPath(transcript, agent), "utf8"));
  } catch {
    return null;
  }
  return (meta && (tidy(meta.description) || tidy(meta.agentType))) || null;
}

module.exports = { okTranscript, tidy, sessionTitle, subagentTitle, subagentMetaPath };
