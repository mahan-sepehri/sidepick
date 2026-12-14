// Unit tests that run on every OS (`npm test`). The Windows-only ones are
// skipped elsewhere and run on the windows-latest CI runner.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const platform = require("../daemon/platform.js");
const { displayPath, fromUrlPath } = require("../daemon/sourcemap.js");

const onWindows = { skip: process.platform !== "win32" && "Windows only" };

// ---------- source paths ----------

test("Windows paths written as URL paths lose their leading slash", () => {
  assert.strictEqual(fromUrlPath("/C:/proj/src/App.tsx"), "C:/proj/src/App.tsx");
  assert.strictEqual(fromUrlPath("/d:\\proj\\a.ts"), "d:\\proj\\a.ts");
  assert.strictEqual(fromUrlPath("/Users/me/proj/a.ts"), "/Users/me/proj/a.ts");
  assert.strictEqual(fromUrlPath("src/a.ts"), "src/a.ts");
});

test("Vite /@fs/ URLs of a Windows project", () => {
  assert.strictEqual(displayPath("http://localhost:5173/@fs/C:/proj/src/App.tsx?t=1", ""), "C:/proj/src/App.tsx");
  assert.strictEqual(displayPath("http://localhost:5173/@fs/Users/me/proj/src/App.tsx", ""), "/Users/me/proj/src/App.tsx");
  // Spaces in the folder are URL-encoded by the dev server.
  assert.strictEqual(displayPath("http://localhost:5173/@fs/C:/My%20Projects/app/src/App.tsx", ""), "C:/My Projects/app/src/App.tsx");
});

test("webpack / Next source paths of a Windows project", () => {
  const bundle = "http://localhost:3000/_next/static/chunks/app/page.js";
  assert.strictEqual(displayPath(bundle, "webpack:///C:/proj/src/app/page.tsx"), "C:/proj/src/app/page.tsx");
  assert.strictEqual(displayPath(bundle, "file:///C:/proj/src/app/page.tsx"), "C:/proj/src/app/page.tsx");
  assert.strictEqual(displayPath(bundle, "webpack://_N_E/./src/app/page.tsx"), "src/app/page.tsx");
  assert.strictEqual(displayPath(bundle, "file:///Users/me/proj/src/page.tsx"), "/Users/me/proj/src/page.tsx");
});

test("the `file:line:col` of a pick parses with a drive letter", () => {
  // The same pattern as resolveSource (extension.js) and srcFile (daemon.js).
  const m = /^(.*?):(\d+)(?::(\d+))?$/.exec("C:\\proj\\src\\App.tsx:12:5");
  assert.deepStrictEqual([m[1], m[2], m[3]], ["C:\\proj\\src\\App.tsx", "12", "5"]);
  assert.ok(path.win32.isAbsolute(m[1]));
});

// ---------- MCP registration ----------

test("registration with the editor's runtime tells it to act as Node", () => {
  const args = platform.mcpAddArgs({ nodePath: "C:\\Users\\a\\AppData\\Local\\Programs\\cursor\\Cursor.exe", env: { ELECTRON_RUN_AS_NODE: "1" }, script: "C:\\Users\\a\\.sidepick\\mcp-server.js" });
  assert.deepStrictEqual(args, ["mcp", "add", "--scope", "user", "sidepick", "-e", "ELECTRON_RUN_AS_NODE=1", "--", "C:\\Users\\a\\AppData\\Local\\Programs\\cursor\\Cursor.exe", "C:\\Users\\a\\.sidepick\\mcp-server.js"]);
  // The env option takes several values: the server name must come before it.
  assert.ok(args.indexOf("sidepick") < args.indexOf("-e"));
  assert.deepStrictEqual(platform.mcpAddArgs({ nodePath: "/usr/local/bin/node", script: "/x/mcp-server.js" }), ["mcp", "add", "--scope", "user", "sidepick", "--", "/usr/local/bin/node", "/x/mcp-server.js"]);
});

test("broken registrations (the editor without ELECTRON_RUN_AS_NODE) are recognized", () => {
  const broken = platform.mcpEntryBroken;
  assert.strictEqual(broken({ command: "C:\\Users\\a\\AppData\\Local\\Programs\\cursor\\Cursor.exe", args: ["x"] }), true);
  assert.strictEqual(broken({ command: "C:\\Program Files\\Microsoft VS Code\\Code.exe", args: ["x"] }), true);
  assert.strictEqual(broken({ command: "/Applications/Cursor.app/Contents/Frameworks/Cursor Helper (Plugin).app/Contents/MacOS/Cursor Helper (Plugin)", args: ["x"] }), true);
  assert.strictEqual(broken({ command: "C:\\Users\\a\\AppData\\Local\\Programs\\cursor\\Cursor.exe", env: { ELECTRON_RUN_AS_NODE: "1" } }), false);
  assert.strictEqual(broken({ command: "/opt/homebrew/bin/node", args: ["x"] }), false);
  assert.strictEqual(broken({ command: "C:\\Program Files\\nodejs\\node.exe" }), false);
  assert.strictEqual(broken(null), false);
});

// ---------- MCP registration with Codex (~/.codex/config.toml) ----------

test("Codex: Sidepick's table, with Windows paths and the editor's runtime", () => {
  const t = platform.codexMcpToml({ nodePath: "C:\\Program Files\\cursor\\Cursor.exe", env: { ELECTRON_RUN_AS_NODE: "1" }, script: "C:\\Users\\a\\.sidepick\\mcp-server.js" });
  assert.strictEqual(t, '[mcp_servers.sidepick]\ncommand = "C:\\\\Program Files\\\\cursor\\\\Cursor.exe"\nargs = ["C:\\\\Users\\\\a\\\\.sidepick\\\\mcp-server.js"]\nenv = { ELECTRON_RUN_AS_NODE = "1" }\n');
  assert.ok(!/approval/.test(t));
  assert.ok(/^default_tools_approval_mode = "approve"$/m.test(platform.codexMcpToml({ nodePath: "/n", script: "/s", approveAll: true })));
});

test("Codex: the config keeps everything but Sidepick's table", () => {
  const entry = { nodePath: "/opt/homebrew/bin/node", script: "/u/.sidepick/mcp-server.js" };
  const block = platform.codexMcpToml(entry);
  assert.strictEqual(platform.withCodexMcp("", entry), block);
  assert.strictEqual(platform.withCodexMcp('model = "a"', entry), 'model = "a"\n\n' + block);
  const before = 'model = "a"\n\n[mcp_servers.sidepick]\ncommand = "old"\nargs = ["old"]\n\n[mcp_servers.sidepick.env]\nA = "1"\n\n[mcp_servers.other]\ncommand = "o"\n';
  const after = platform.withCodexMcp(before, entry);
  assert.strictEqual(after, 'model = "a"\n\n' + block + '\n[mcp_servers.other]\ncommand = "o"\n');
  // Writing it again changes nothing.
  assert.strictEqual(platform.withCodexMcp(after, entry), after);
});

test("Codex: what the user set in Sidepick's table stays", () => {
  const entry = { nodePath: "/n", script: "/s", env: { ELECTRON_RUN_AS_NODE: "1" } };
  const before = [
    "# Sidepick's browser tools.",
    "[mcp_servers.sidepick] # the browser",
    'command = "old"',
    "args = [",
    '  "old",',
    "]",
    "tool_timeout_sec = 120",
    'env = { A = "1" }',
    "",
    "[mcp_servers.sidepick.tools.browser_click]",
    'approval_mode = "approve"',
    "",
    "[mcp_servers.sidepick.env]",
    'B = "2"',
    "",
    "# my projects",
    '[projects."/x"]',
    'trust_level = "trusted"',
    "",
  ].join("\n");
  const want = [
    "# Sidepick's browser tools.",
    "[mcp_servers.sidepick] # the browser",
    'command = "/n"',
    'args = ["/s"]',
    'env = { ELECTRON_RUN_AS_NODE = "1" }',
    "tool_timeout_sec = 120",
    "",
    "[mcp_servers.sidepick.tools.browser_click]",
    'approval_mode = "approve"',
    "",
    "# my projects",
    '[projects."/x"]',
    'trust_level = "trusted"',
    "",
  ].join("\n");
  const after = platform.withCodexMcp(before, entry);
  assert.strictEqual(after, want);
  assert.strictEqual(platform.withCodexMcp(after, entry), after);
  // Windows line ends are kept.
  assert.strictEqual(platform.withCodexMcp(before.replace(/\n/g, "\r\n"), entry), want.replace(/\n/g, "\r\n"));
});

test("Codex: Sidepick is never defined twice", () => {
  const entry = { nodePath: "/n", script: "/s" };
  const tables = text => text.split("\n").filter(l => /^\[mcp_servers\.sidepick\]/.test(l)).length;
  const sidepick = text => text.split("\n").filter(l => /sidepick/.test(l));
  // A table of Sidepick's own before its main table.
  const sub = platform.withCodexMcp('[mcp_servers.sidepick.tools.browser_click]\napproval_mode = "approve"\n\n[mcp_servers.other]\ncommand = "o"\n\n[mcp_servers.sidepick]\ncommand = "old"\n', entry);
  assert.strictEqual(tables(sub), 1);
  assert.ok(sub.endsWith('[mcp_servers.sidepick]\ncommand = "/n"\nargs = ["/s"]\n'));
  // Written as a key of the mcp_servers table, or of the root.
  const inline = platform.withCodexMcp('[mcp_servers]\nsidepick = { command = "old" }\nother = { command = "o" }\n', entry);
  assert.deepStrictEqual(sidepick(inline), ["[mcp_servers.sidepick]"]);
  assert.ok(inline.startsWith('[mcp_servers]\nother = { command = "o" }\n'));
  const dotted = platform.withCodexMcp('model = "a"\nmcp_servers.sidepick.command = "old"\nmcp_servers.sidepick.args = [\n  "x",\n]\n', entry);
  assert.strictEqual(dotted, 'model = "a"\n\n' + platform.codexMcpToml(entry));
  // Two tables: the first is the one kept.
  assert.strictEqual(tables(platform.withCodexMcp('[mcp_servers.sidepick]\ncommand = "a"\n\n[mcp_servers.sidepick]\ncommand = "b"\n', entry)), 1);
  // mcp_servers as a one-line value can't take a table: refused, nothing written.
  assert.throws(() => platform.withCodexMcp('mcp_servers = { other = { command = "o" } }\n', entry), /by hand/);
});

test("Codex: whether Sidepick is registered, in any spelling", () => {
  for (const text of ['[mcp_servers.sidepick]\n', '[mcp_servers.sidepick] # browser\n', '[ mcp_servers . "sidepick" ]\n', '[mcp_servers]\nsidepick = {}\n', 'mcp_servers.sidepick.command = "x"\n']) assert.strictEqual(platform.codexHasMcp(text), true, text);
  for (const text of ["", '[mcp_servers.other]\n', '[mcp_servers.sidepick.tools.browser_click]\n', '[mcp_servers.sidepick2]\n', '# [mcp_servers.sidepick]\n']) assert.strictEqual(platform.codexHasMcp(text), false, text);
});

test("picks go to the agent the setting names, when it is installed", () => {
  const agents = (claude, codex) => [{ id: "claude", installed: claude }, { id: "codex", installed: codex }];
  assert.strictEqual(platform.chooseAgent("claude", agents(true, true)), "claude");
  assert.strictEqual(platform.chooseAgent("codex", agents(true, true)), "codex");
  // The named one isn't installed: the one that is.
  assert.strictEqual(platform.chooseAgent("claude", agents(false, true)), "codex");
  assert.strictEqual(platform.chooseAgent("codex", agents(true, false)), "claude");
  // Neither is: the named one, so the message can say it isn't available.
  assert.strictEqual(platform.chooseAgent("codex", agents(false, false)), "codex");
  // A value from before ("auto"), or none: the first installed one.
  assert.strictEqual(platform.chooseAgent("auto", agents(true, true)), "claude");
  assert.strictEqual(platform.chooseAgent(undefined, agents(false, true)), "codex");
  assert.strictEqual(platform.chooseAgent("auto", agents(false, false)), "claude");
});

test("picks go to Cursor's own agent when it is chosen, or the only one there", () => {
  const agents = (claude, codex, cursor) => [{ id: "claude", installed: claude }, { id: "codex", installed: codex }, { id: "cursor", installed: cursor }];
  assert.strictEqual(platform.chooseAgent("cursor", agents(true, true, true)), "cursor");
  // The default setting, in a Cursor with neither extension.
  assert.strictEqual(platform.chooseAgent("claude", agents(false, false, true)), "cursor");
  // The extensions come first when the setting names nothing that is there.
  assert.strictEqual(platform.chooseAgent("auto", agents(false, true, true)), "codex");
  // Outside Cursor its agent isn't in the list at all: the setting falls to one that is.
  assert.strictEqual(platform.chooseAgent("cursor", [{ id: "claude", installed: true }, { id: "codex", installed: false }]), "claude");
});

// ---------- MCP registration with Cursor (~/.cursor/mcp.json) ----------
test("Cursor: Sidepick's entry in an empty or missing mcp.json", () => {
  const want = { mcpServers: { sidepick: { command: "/n", args: ["/s"] } } };
  for (const before of ["", "  \n", "{}"]) assert.deepStrictEqual(JSON.parse(platform.withCursorMcp(before, { nodePath: "/n", script: "/s" })), want, JSON.stringify(before));
  // The editor's own runtime has to act as Node.
  const electron = JSON.parse(platform.withCursorMcp("", { nodePath: "C:\\Program Files\\cursor\\Cursor.exe", env: { ELECTRON_RUN_AS_NODE: "1" }, script: "C:\\Users\\a\\.sidepick\\mcp-server.js" }));
  assert.deepStrictEqual(electron.mcpServers.sidepick, { command: "C:\\Program Files\\cursor\\Cursor.exe", args: ["C:\\Users\\a\\.sidepick\\mcp-server.js"], env: { ELECTRON_RUN_AS_NODE: "1" } });
});

test("Cursor: the other servers and the file's look stay", () => {
  const before = '{\n\t"mcpServers": {\n\t\t"other": {\n\t\t\t"command": "npx",\n\t\t\t"args": ["-y", "x"]\n\t\t}\n\t},\n\t"somethingElse": true\n}\n';
  const after = platform.withCursorMcp(before, { nodePath: "/n", script: "/s" });
  const conf = JSON.parse(after);
  assert.deepStrictEqual(conf.mcpServers.other, { command: "npx", args: ["-y", "x"] });
  assert.strictEqual(conf.somethingElse, true);
  assert.deepStrictEqual(Object.keys(conf.mcpServers), ["other", "sidepick"]);
  assert.ok(/^\t"mcpServers"/m.test(after), "tabs stay tabs");
  // Registering again changes nothing, down to the formatting the user gave the file.
  assert.strictEqual(platform.withCursorMcp(after, { nodePath: "/n", script: "/s" }), after);
  const mine = '{"mcpServers":{"sidepick":{"command":"/n","args":["/s"]}}}';
  assert.strictEqual(platform.withCursorMcp(mine, { nodePath: "/n", script: "/s" }), mine);
  assert.ok(platform.withCursorMcp(before.replace(/\n/g, "\r\n"), { nodePath: "/n", script: "/s" }).includes("\r\n"));
});

test("Cursor: an earlier Sidepick entry is replaced, what the user added to it stays", () => {
  const before = JSON.stringify({ mcpServers: { sidepick: { command: "/old/Cursor", args: ["/old.js"], env: { ELECTRON_RUN_AS_NODE: "1", DEBUG: "1" }, disabled: false, url: "http://x" } } });
  const entry = JSON.parse(platform.withCursorMcp(before, { nodePath: "/n", script: "/s" })).mcpServers.sidepick;
  assert.deepStrictEqual(entry, { command: "/n", args: ["/s"], env: { DEBUG: "1" }, disabled: false });
  const noEnv = JSON.parse(platform.withCursorMcp(JSON.stringify({ mcpServers: { sidepick: { command: "/old", args: [], env: { ELECTRON_RUN_AS_NODE: "1" } } } }), { nodePath: "/n", script: "/s" })).mcpServers.sidepick;
  assert.deepStrictEqual(noEnv, { command: "/n", args: ["/s"] });
});

test("Cursor: a file Sidepick can't read safely is left alone", () => {
  for (const text of ['{ "mcpServers": { // mine\n } }', "[]", '{"mcpServers": []}', '{"mcpServers": "x"}', "nonsense"]) assert.throws(() => platform.withCursorMcp(text, { nodePath: "/n", script: "/s" }), /by hand/, text);
});

test("Cursor: whether Sidepick is registered", () => {
  assert.strictEqual(platform.cursorHasMcp('{"mcpServers":{"sidepick":{"command":"n"}}}'), true);
  for (const text of ["", "{}", '{"mcpServers":{"other":{}}}', '{"mcpServers":{"sidepick":null}}', "nonsense"]) assert.strictEqual(platform.cursorHasMcp(text), false, text);
});

test("Codex: whether Sidepick's tools are all approved", () => {
  const all = platform.withCodexMcp('model = "a"\n', { nodePath: "/n", script: "/s", approveAll: true });
  assert.strictEqual(platform.codexApprovesAll(all), true);
  const ask = platform.withCodexMcp(all, { nodePath: "/n", script: "/s" });
  assert.strictEqual(platform.codexApprovesAll(ask), false);
  assert.ok(!/default_tools_approval_mode/.test(ask));
  // Another server's setting is not Sidepick's.
  assert.strictEqual(platform.codexApprovesAll('[mcp_servers.sidepick]\ncommand = "n"\n\n[mcp_servers.other]\ndefault_tools_approval_mode = "approve"\n'), false);
  assert.strictEqual(platform.codexApprovesAll(""), false);
});

test("`where` results: what Windows can run comes first", () => {
  assert.strictEqual(platform.pickWindowsHit(["C:\\Users\\a\\AppData\\Roaming\\npm\\claude", "C:\\Users\\a\\AppData\\Roaming\\npm\\claude.cmd"]), "C:\\Users\\a\\AppData\\Roaming\\npm\\claude.cmd");
  assert.strictEqual(platform.pickWindowsHit(["C:\\a\\claude.cmd", "C:\\b\\claude.exe"]), "C:\\b\\claude.exe");
  assert.strictEqual(platform.pickWindowsHit(["C:\\a\\claude"]), "");
});

test("Node is looked for where Windows installers put it", () => {
  const list = platform.nodeCandidates({ isWin: true, env: { ProgramFiles: "C:\\Program Files", LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local", NVM_SYMLINK: "C:\\nvm4w\\nodejs" } });
  assert.ok(list.includes("C:\\Program Files\\nodejs\\node.exe"));
  assert.ok(list.includes("C:\\nvm4w\\nodejs\\node.exe"));
  assert.ok(list.includes("C:\\Users\\a\\AppData\\Local\\Volta\\bin\\node.exe"));
});

test("findNode finds a real Node on this machine", () => {
  const p = platform.findNode("");
  assert.ok(p && fs.existsSync(p), `no node found (got ${JSON.stringify(p)})`);
});

test("cmd.exe arguments are quoted, and unsafe ones refused", () => {
  assert.strictEqual(platform.cmdQuote("C:\\Program Files\\a&b\\x.js"), '"C:\\Program Files\\a&b\\x.js"');
  assert.throws(() => platform.cmdQuote('a"b'));
  assert.throws(() => platform.cmdQuote("%PATH%"));
});

// ---------- processes ----------

function startSleeper(tag) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "--", `--sidepick-test-tag=${tag}`], { stdio: "ignore", windowsHide: true });
  return child;
}

const exited = child => new Promise(res => (child.exitCode !== null || child.signalCode ? res() : child.once("exit", res)));

test("commandLineOf reads a process's command line", async () => {
  const tag = `cl-${process.pid}-${Date.now()}`;
  const child = startSleeper(tag);
  await new Promise(r => setTimeout(r, 300));
  try {
    assert.match(platform.commandLineOf(child.pid), new RegExp(tag));
  } finally {
    child.kill();
  }
});

test("killByCommandLine stops exactly the processes that match", async () => {
  const tag = `kill-${process.pid}-${Date.now()}`;
  const target = startSleeper(tag);
  const bystander = startSleeper(`${tag}-other`.replace("kill-", "keep-"));
  await new Promise(r => setTimeout(r, 300));
  try {
    platform.killByCommandLine(`--sidepick-test-tag=${tag}`);
    await Promise.race([exited(target), new Promise((_, rej) => setTimeout(() => rej(new Error("target still running")), 5000))]);
    assert.strictEqual(bystander.exitCode, null, "the other process was stopped too");
  } finally {
    target.kill();
    bystander.kill();
  }
});

test("killPid stops a process", async () => {
  const child = startSleeper(`pid-${Date.now()}`);
  await new Promise(r => setTimeout(r, 300));
  platform.killPid(child.pid);
  await Promise.race([exited(child), new Promise((_, rej) => setTimeout(() => rej(new Error("still running")), 5000))]);
});

test("runCli runs an npm-style .cmd shim with awkward arguments", onWindows, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sidepick cli & test-"));
  const script = path.join(dir, "echo.js");
  fs.writeFileSync(script, "process.stdout.write(JSON.stringify(process.argv.slice(2)))");
  const shim = path.join(dir, "fake claude.cmd");
  fs.writeFileSync(shim, `@echo off\r\n"${process.execPath}" "${script}" %*\r\n`);
  const args = ["mcp", "add", "--", "C:\\Program Files\\nodejs\\node.exe", "C:\\Users\\a (b)\\x&y.js"];
  const r = await platform.runCli(shim, args);
  assert.strictEqual(r.code, 0, r.out);
  assert.deepStrictEqual(JSON.parse(r.out), args);
});

test("runCli reports an argument cmd.exe can't take instead of throwing", onWindows, async () => {
  const r = await platform.runCli("C:\\x\\fake.cmd", ["line\nbreak"]);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /not safe/);
});

test("runCli reports a failing program", async () => {
  const r = await platform.runCli(process.execPath, ["-e", "console.error('nope'); process.exit(3)"]);
  assert.strictEqual(r.code, 3);
  assert.match(r.out, /nope/);
});

test("netstat and tasklist output become ports with their program", () => {
  const netstat = [
    "Active Connections",
    "",
    "  Proto  Local Address          Foreign Address        State           PID",
    "  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       668",
    "  TCP    127.0.0.1:47321        0.0.0.0:0              LISTENING       7900",
    "  TCP    192.168.64.50:49800    140.82.121.4:443       ESTABLISHED     4120",
    "  TCP    [::1]:5173             [::]:0                 LISTENING       5512",
    "  TCP    [::]:3000              [::]:0                 LISTENING       99999",
  ].join("\r\n");
  const tasklist = ['"svchost.exe","668","Services","0","12,000 K"', '"node.exe","7900","Console","1","50,000 K"', '"node.exe","5512","Console","1","90,000 K"'].join("\r\n");
  assert.deepEqual(platform.parseNetstat(netstat, tasklist), [
    { port: 135, cmd: "svchost" },
    { port: 47321, cmd: "node" },
    { port: 5173, cmd: "node" },
    { port: 3000, cmd: "" },
  ]);
});

test("lsof -F output becomes ports with their program", () => {
  assert.deepEqual(platform.parseLsof("p123\ncnode\nn127.0.0.1:5173\nn[::1]:5173\np9\ncCursor\nn*:51000\n"), [
    { port: 5173, cmd: "node" },
    { port: 5173, cmd: "node" },
    { port: 51000, cmd: "Cursor" },
  ]);
});

test("listeningPorts finds a server listening on this machine", async () => {
  const http = require("http");
  const srv = http.createServer((_q, r) => r.end("ok"));
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  try {
    const found = await platform.listeningPorts();
    const me = found.find(f => f.port === port);
    assert(me, `port ${port} not in ${JSON.stringify(found.slice(0, 20))}`);
    assert.match(me.cmd, /node/i);
  } finally {
    srv.close();
  }
});

test("an image file goes onto the clipboard as a picture", onWindows, () => {
  // A 2×2 red PNG.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==", "base64");
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sidepick-clip-")), "shot.png");
  fs.writeFileSync(file, png);
  assert.strictEqual(platform.copyImageFile(file), true);
  const { execFileSync } = require("child_process");
  const has = execFileSync("powershell.exe", ["-NoProfile", "-STA", "-Command", "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::ContainsImage()"], { encoding: "utf8", windowsHide: true }).trim();
  assert.strictEqual(has, "True");
});

test("Windows browsers are looked for per user too, Chrome before Edge", onWindows, () => {
  const { windowsBrowsers, systemBrowsers } = require("../daemon/chromium.js");
  const list = windowsBrowsers();
  assert(list.includes(path.win32.join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe")), "per-user Chrome is not looked for");
  assert(list.some(p => /brave\.exe$/i.test(p)), "Brave is not looked for");
  const firstEdge = list.findIndex(p => /msedge\.exe$/i.test(p));
  assert(list.slice(firstEdge).every(p => /msedge\.exe$/i.test(p)), "Edge must come last");
  // Every Windows machine has Edge at least.
  assert(systemBrowsers().length > 0, "no browser found");
});

// ---------- request mocking (browser_mock) ----------

const mock = require("../daemon/mock.js");

test("a mock needs a url and something to do", () => {
  assert.throws(() => mock.makeMock({ status: 500 }, 1), /Pass url/);
  assert.throws(() => mock.makeMock({ url: "/api" }, 1), /Say what the request should get/);
  assert.throws(() => mock.makeMock({ url: "/api", fail: true, status: 500 }, 1), /don't combine/);
  assert.throws(() => mock.makeMock({ url: "/api", status: 42 }, 1), /status/);
  assert.throws(() => mock.makeMock({ url: "/api", delayMs: 31000 }, 1), /at most/);
  assert.throws(() => mock.makeMock({ url: "/api", status: 500, times: 0 }, 1), /times/);
  assert.ok(mock.makeMock({ url: "/api", delayMs: 3000 }, 1));
});

test("mocks match by URL text or regex, method, newest first", () => {
  const a = mock.makeMock({ url: "/api/cart", status: 500 }, 1);
  const b = mock.makeMock({ url: "/api/cart", method: "post", body: "{}" }, 2);
  const c = mock.makeMock({ url: "items\\?page=\\d+$", body: "[]" }, 3);
  const list = [a, b, c];
  const req = (method, url) => ({ method, url, headers: {} });
  assert.strictEqual(mock.findMock(list, req("GET", "http://x/api/cart"), "Fetch").mock, a);
  assert.strictEqual(mock.findMock(list, req("POST", "http://x/API/Cart"), "Fetch").mock, b);
  assert.strictEqual(mock.findMock(list, req("GET", "http://x/items?page=2"), "XHR").mock, c);
  assert.strictEqual(mock.findMock(list, req("GET", "http://x/other"), "Fetch"), null);
});

test("a mock with times stops matching when used up", () => {
  const m = mock.makeMock({ url: "/a", status: 500, times: 1 }, 1);
  const r = { method: "GET", url: "/a", headers: {} };
  assert.ok(mock.findMock([m], r, "Fetch"));
  m.left = 0;
  assert.strictEqual(mock.findMock([m], r, "Fetch"), null);
});

test("preflights match by the method they ask for, and only mocks that answer", () => {
  const post = mock.makeMock({ url: "/api", method: "POST", status: 500 }, 1);
  const slow = mock.makeMock({ url: "/slow", delayMs: 2000 }, 2);
  const pre = (url, m) => ({ method: "OPTIONS", url, headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": m } });
  const hit = mock.findMock([post], pre("http://localhost:4000/api", "POST"), "Preflight");
  assert.ok(hit && hit.preflight);
  assert.strictEqual(mock.findMock([post], pre("http://localhost:4000/api", "GET"), "Preflight"), null);
  assert.strictEqual(mock.findMock([slow], pre("http://localhost:4000/slow", "GET"), "Preflight"), null);
  const res = mock.preflightResponse(pre("http://localhost:4000/api", "POST"));
  assert.strictEqual(res.responseCode, 204);
  const h = Object.fromEntries(res.responseHeaders.map(x => [x.name, x.value]));
  assert.strictEqual(h["Access-Control-Allow-Origin"], "http://localhost:5173");
  assert.strictEqual(h["Access-Control-Allow-Methods"], "POST");
});

test("mocked answers get a content type, CORS headers and a marker", () => {
  const req = { method: "GET", url: "http://localhost:4000/api", headers: { origin: "http://localhost:5173" } };
  const h = p => Object.fromEntries(p.responseHeaders.map(x => [x.name, x.value]));
  const json = mock.fulfillParams(mock.makeMock({ url: "/api", body: { items: [] } }, 7), req);
  assert.strictEqual(json.responseCode, 200);
  assert.strictEqual(Buffer.from(json.body, "base64").toString(), '{"items":[]}');
  assert.match(h(json)["Content-Type"], /application\/json/);
  assert.strictEqual(h(json)["Access-Control-Allow-Origin"], "http://localhost:5173");
  assert.strictEqual(h(json)["X-Sidepick-Mock"], "7");
  const text = mock.fulfillParams(mock.makeMock({ url: "/api", status: 503, body: "down" }, 8), { ...req, headers: {} });
  assert.strictEqual(text.responseCode, 503);
  assert.match(h(text)["Content-Type"], /text\/plain/);
  assert.strictEqual(h(text)["Access-Control-Allow-Origin"], undefined);
  const own = mock.fulfillParams(mock.makeMock({ url: "/api", body: "<p>", headers: { "content-type": "text/html" } }, 9), req);
  assert.strictEqual(own.responseHeaders.filter(x => /content-type/i.test(x.name)).length, 1);
});

test("mock descriptions read as one line", () => {
  assert.strictEqual(mock.describe(mock.makeMock({ url: "/api/cart", method: "get", status: 500 }, 1)), "GET /api/cart → 500");
  assert.strictEqual(mock.describe(mock.makeMock({ url: "/api/cart", body: "[]" }, 1)), "ANY /api/cart → 200 []");
  assert.strictEqual(mock.describe(mock.makeMock({ url: "/x", fail: true }, 1)), "ANY /x → fails (network error)");
  assert.strictEqual(mock.describe(mock.makeMock({ url: "/x", delayMs: 3000 }, 1)), "ANY /x → real answer, after 3s");
});

test("browser_picked says how old a pick is, and warns once the newest one is old", () => {
  assert.strictEqual(platform.pickAge(4200), "4s");
  assert.strictEqual(platform.pickAge(5 * 60 * 1000), "5 min");
  assert.strictEqual(platform.pickAge(3 * 3600 * 1000), "3 h");
  assert.strictEqual(platform.pickedHeading(0, 30 * 1000), "Most recent (30s ago):");
  assert.strictEqual(platform.pickedHeading(0, 10 * 60 * 1000), "Most recent (10 min ago):");
  const old = platform.pickedHeading(0, 44 * 60 * 1000);
  assert.match(old, /^Most recent \(44 min ago\):\nAn old pick: /);
  assert.match(old, /go by the prompt\.$/);
  // Only the newest pick carries the caution: the older ones were asked for by count.
  assert.strictEqual(platform.pickedHeading(1, 44 * 60 * 1000), "#2 (44 min ago):");
});
