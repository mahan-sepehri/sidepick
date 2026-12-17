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

// ---------- Claude Code hooks: a tab of its own for each subagent ----------

const SHIM = "/Users/a/.sidepick/claude-hook.js";

test("Sidepick's Claude Code hooks are added next to the user's own and keep the rest of the settings", () => {
  const before = JSON.stringify({ model: "opus", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo hi" }] }] } }, null, 2);
  const after = platform.withClaudeHooks(before, { nodePath: "/opt/node", script: SHIM });
  const conf = JSON.parse(after);
  assert.strictEqual(conf.model, "opus");
  assert.deepStrictEqual(conf.hooks.PreToolUse[0], { matcher: "Bash", hooks: [{ type: "command", command: "echo hi" }] });
  assert.deepStrictEqual(conf.hooks.PreToolUse[1], { matcher: "mcp__sidepick__.*", hooks: [{ type: "command", command: `"/opt/node" "${SHIM}" pre`, timeout: 10 }] });
  assert.deepStrictEqual(conf.hooks.SubagentStop, [{ hooks: [{ type: "command", command: `"/opt/node" "${SHIM}" subagent-stop`, timeout: 10 }] }]);
  assert.ok(platform.claudeHasHooks(after, SHIM));
  assert.ok(!platform.claudeHasHooks(before, SHIM));
  // Set again: the same file; with another Node: replaced, never doubled.
  assert.strictEqual(platform.withClaudeHooks(after, { nodePath: "/opt/node", script: SHIM }), after);
  const moved = JSON.parse(platform.withClaudeHooks(after, { nodePath: "/usr/bin/node", script: SHIM }));
  assert.strictEqual(moved.hooks.PreToolUse.length, 2);
  assert.match(moved.hooks.PreToolUse[1].hooks[0].command, /^"\/usr\/bin\/node" /);
  // Taken out: the settings as they were.
  assert.strictEqual(platform.withClaudeHooks(after, { remove: true }), before + "\n");
  assert.deepStrictEqual(JSON.parse(platform.withClaudeHooks("", { nodePath: "/n", script: SHIM })).hooks.SubagentStop.length, 1);
});

test("the hook command quotes paths for a shell, and the editor's runtime is told to act as Node", () => {
  const cmd = platform.claudeHookCommand({ nodePath: "C:\\Program Files\\Cursor\\Cursor.exe", env: { ELECTRON_RUN_AS_NODE: "1" }, script: "C:\\Users\\A B\\.sidepick\\claude-hook.js" }, "pre");
  assert.strictEqual(cmd, 'ELECTRON_RUN_AS_NODE="1" "C:\\\\Program Files\\\\Cursor\\\\Cursor.exe" "C:\\\\Users\\\\A B\\\\.sidepick\\\\claude-hook.js" pre');
  assert.ok(platform.claudeHasHooks(platform.withClaudeHooks("", { nodePath: "C:\\n.exe", script: "C:\\Users\\A B\\.sidepick\\claude-hook.js" }), "C:\\Users\\A B\\.sidepick\\claude-hook.js"));
  assert.strictEqual(platform.claudeHookCommand({ nodePath: "/a$b", script: '/x"y' }, "pre"), '"/a\\$b" "/x\\"y" pre');
});

test("settings Sidepick can't read are left alone", () => {
  for (const bad of ["{ // a comment\n}", "[]", '{"hooks": []}', '{"hooks": {"PreToolUse": {}}}']) assert.throws(() => platform.withClaudeHooks(bad, { nodePath: "/n", script: SHIM }), /settings\.json/, bad);
  assert.ok(!platform.claudeHasHooks("not json", SHIM));
});

test("the PreToolUse hook leaves a note for the call, read once by the MCP server", () => {
  const hook = require("../mcp/hook.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sp-callers-"));
  hook.preToolUse({ tool_use_id: "toolu_01A", tool_input: { url: "x" }, transcript_path: "/h/.claude/projects/p/s.jsonl" }, dir);
  hook.preToolUse({ tool_use_id: "toolu_01B", tool_input: {}, agent_id: "a04d33", transcript_path: "/t.jsonl" }, dir);
  assert.deepStrictEqual(hook.takeNote("toolu_01A", dir), { transcript: "/h/.claude/projects/p/s.jsonl" });
  assert.strictEqual(hook.takeNote("toolu_01A", dir), null);
  assert.deepStrictEqual(hook.takeNote("toolu_01B", dir), { agent: "a04d33", transcript: "/t.jsonl" });
  // Ids that could name another file are refused.
  hook.preToolUse({ tool_use_id: "../evil", tool_input: {} }, dir);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
  assert.strictEqual(hook.takeNote("../x", dir), null);
  // Notes nobody read go after ten minutes.
  fs.writeFileSync(path.join(dir, "old.json"), "{}");
  const t = new Date(Date.now() - 11 * 60 * 1000);
  fs.utimesSync(path.join(dir, "old.json"), t, t);
  hook.preToolUse({ tool_use_id: "toolu_01C", tool_input: {} }, dir);
  assert.deepStrictEqual(fs.readdirSync(dir), ["toolu_01C.json"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("agents' names come from Claude Code's files next to the transcript", () => {
  const titles = require("../daemon/titles.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sp-titles-"));
  const proj = path.join(dir, "projects", "-p");
  fs.mkdirSync(path.join(proj, "s1", "subagents"), { recursive: true });
  const tr = path.join(proj, "s1.jsonl");
  const line = o => JSON.stringify(o) + "\n";
  fs.writeFileSync(tr, line({ type: "user" }) + line({ type: "ai-title", aiTitle: "Fix the signup form" }));
  assert.strictEqual(titles.sessionTitle(tr), "Fix the signup form");
  // A /rename wins over Claude Code's own title.
  fs.appendFileSync(tr, line({ type: "custom-title", customTitle: "Signup\nwork" }) + line({ type: "ai-title", aiTitle: "Later" }));
  assert.strictEqual(titles.sessionTitle(tr), "Signup work");
  fs.writeFileSync(path.join(proj, "s1", "subagents", "agent-a1.meta.json"), JSON.stringify({ agentType: "general-purpose", description: "check the pricing page on mobile and tablet sizes" }));
  assert.strictEqual(titles.subagentTitle(tr, "a1"), "check the pricing page on mobile and ta…");
  assert.strictEqual(titles.subagentTitle(path.join(proj, "s1", "subagents", "agent-a1.jsonl"), "a1"), "check the pricing page on mobile and ta…");
  assert.strictEqual(titles.subagentTitle(tr, "../x"), null);
  assert.strictEqual(titles.subagentTitle(tr, "nope"), null);
  // Only a transcript in a projects folder is read.
  const outside = path.join(dir, "s.jsonl");
  fs.writeFileSync(outside, line({ type: "ai-title", aiTitle: "x" }));
  assert.strictEqual(titles.sessionTitle(outside), null);
  assert.strictEqual(titles.sessionTitle("relative/projects/s.jsonl"), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("Cursor's hooks go into ~/.cursor/hooks.json next to the user's own", () => {
  const SHIM = "/Users/a/.sidepick/claude-hook.js";
  const before = JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: "./mine.sh" }], stop: [{ command: "./done.sh" }] } }, null, 2);
  const after = platform.withCursorHooks(before, { nodePath: "/opt/node", script: SHIM });
  const conf = JSON.parse(after);
  assert.deepStrictEqual(conf.hooks.preToolUse[0], { command: "./mine.sh" });
  assert.deepStrictEqual(conf.hooks.preToolUse[1], { command: '"/opt/node" "/Users/a/.sidepick/claude-hook.js" cursor-pre', matcher: "MCP", timeout: 10 });
  assert.match(conf.hooks.subagentStop[0].command, /cursor-subagent-stop$/);
  assert.deepStrictEqual(conf.hooks.stop, [{ command: "./done.sh" }]);
  assert.ok(platform.cursorHasHooks(after, SHIM));
  assert.strictEqual(platform.withCursorHooks(after, { nodePath: "/opt/node", script: SHIM }), after);
  assert.strictEqual(platform.withCursorHooks(after, { remove: true }), before + "\n");
  assert.deepStrictEqual(Object.keys(JSON.parse(platform.withCursorHooks("", { nodePath: "/n", script: SHIM }))), ["version", "hooks"]);
  for (const bad of ["{ // x\n}", "[]", '{"hooks": []}', '{"hooks": {"subagentStop": {}}}']) assert.throws(() => platform.withCursorHooks(bad, { nodePath: "/n", script: SHIM }), /hooks\.json/, bad);
});

test("Cursor's preToolUse hook names a subagent's caller only when every Sidepick server takes it out", () => {
  const hook = require("../mcp/hook.js");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "sp-cursor-"));
  const cursorHelper = { pid: 10, ppid: 1, name: "Cursor Helper: mcp-process", command: "Cursor Helper: mcp-process" };
  const newServer = { pid: 11, ppid: 10, name: "node", command: "/opt/homebrew/bin/node /Users/a/.sidepick/mcp-server.js" };
  const oldServer = { pid: 12, ppid: 10, name: "node", command: "/opt/homebrew/bin/node /Users/a/.sidepick/mcp-server.js" };
  // A Claude Code inside Cursor runs its own MCP servers: an old one there is not Cursor's.
  const claudeInCursor = { pid: 20, ppid: 1, name: "claude", command: "/Users/a/.cursor/extensions/anthropic.claude-code-2.1/resources/native-binary/claude" };
  const claudeServer = { pid: 13, ppid: 20, name: "node", command: "/opt/homebrew/bin/node /Users/a/.sidepick/mcp-server.js" };
  const sub = { tool_name: "MCP:browser_navigate", tool_input: { url: "http://x" }, conversation_id: "child", parent_agent_id: "chat", workspace_roots: [] };
  const run = (input, procs, servers) => hook.cursorPre(input, { procs: () => procs, servers: () => new Set(servers), home, platform: "darwin" });
  const added = run(sub, [cursorHelper, newServer, claudeInCursor, claudeServer], [11]);
  assert.deepStrictEqual(added, { updated_input: { url: "http://x", _sidepick: { agent: "child", parent: "chat" } } });
  assert.deepStrictEqual(run(sub, [cursorHelper, newServer, oldServer], [11]), {}, "an older server in Cursor: leave the call alone");
  assert.deepStrictEqual(run(sub, [cursorHelper], []), {}, "no Sidepick server known in Cursor");
  assert.deepStrictEqual(hook.cursorPre(sub, { procs: () => [cursorHelper, newServer], servers: () => new Set([11]), home, platform: "win32" }), {}, "off on Windows");
  assert.deepStrictEqual(run({ ...sub, parent_agent_id: undefined }, [cursorHelper, newServer], [11]), {}, "a chat's own call");
  assert.deepStrictEqual(run({ ...sub, tool_name: "MCP:read_file" }, [cursorHelper, newServer], [11]), {}, "another server's tool");
  fs.mkdirSync(path.join(home, ".cursor"));
  fs.writeFileSync(path.join(home, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { playwright: { command: "npx", args: ["@playwright/mcp"] } } }));
  assert.deepStrictEqual(run(sub, [cursorHelper, newServer], [11]), {}, "Playwright MCP has browser_* tools of the same names");
  fs.rmSync(home, { recursive: true, force: true });
});

test("the MCP server registers itself as taking the Cursor caller out", () => {
  const hook = require("../mcp/hook.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sp-servers-"));
  fs.writeFileSync(path.join(dir, "999999.json"), JSON.stringify({ proto: 1 })); // a server that is gone
  hook.registerServer("9.9.9", dir);
  assert.deepStrictEqual(fs.readdirSync(dir), [`${process.pid}.json`]);
  hook.unregisterServer(dir);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- browser_verify: the layout around the element ----------

const { aroundDiff, textLines } = require("../daemon/around.js");

// One recorded element, as around() in inpage.js gives it. k is its place in
// the page (child indexes from <html>), b its box [x, y, width, height].
const near = (k, name, rel, lvl, b, more = {}) => ({ k, ref: "e" + k, tag: name.split(/[.# ]/)[0], name, rel, lvl, b, ...more });

// A page like ~/Downloads/northwind-site: a headline and a paragraph in a hero
// of a fixed height, three cards under it.
function heroPage(headline) {
  const big = headline === 56;
  const push = big ? 79 : 0;
  return {
    doc: 1,
    page: { sw: 1440, cw: 1440 },
    list: [
      near("/1/1/0/0", 'h1 "Invoices that pay themselves."', "self", 0, [376, 118, 688, big ? 123 : 44], { out: [0, 0, 0, 0], rows: { k: "t", n: big ? 2 : 1 }, cover: 0 }),
      near("/1/1/0/1", 'p "Northwind sends the invoice, chases …"', "sib", 0, [376, 174 + push, 688, 54], { side: 1, out: [0, 0, 0, big ? 45 : 0], join: false, rows: { k: "t", n: 2 }, cover: big ? { by: 'article.card "Send" and 2 more', n: 4, of: 5, solid: true } : 0 }),
      near("/1/1/0", 'section.hero "Invoices that pay themselves."', "anc", 1, [360, 62, 720, 200], { out: [0, 0, 0, 0] }),
      near("/1/1/1", 'section.features "Send"', "sib", 1, [360, 262, 720, 171], { side: 1, out: [0, 0, 0, 0], join: false, cover: 0 }),
      near("/1/1", 'main "Invoices that pay themselves."', "anc", 2, [0, 62, 1440, 371]),
      near("/1/2", "footer.site-footer", "sib", 2, [360, 433, 720, 81], { side: 1, join: false, cover: 0 }),
      near("/1/0", "header.site-header", "sib", 2, [0, 0, 1440, 62], { side: -1, cover: 0 }),
    ],
  };
}

// The same page's header: logo, nav and a button in a wrapping flex row.
function headerPage(wrapped) {
  const d = wrapped ? 51 : 0;
  return {
    doc: 1,
    page: { sw: 1440, cw: 1440 },
    list: [
      near("/1/0/0/2", 'a.cta "Get started"', "self", 0, wrapped ? [913, 49, 151, 49] : [960, 14, 104, 33], { out: [0, 0, 0, 0], join: !wrapped, ...(wrapped ? {} : { pv: "nav.nav" }), rows: { k: "t", n: 1 }, cover: 0 }),
      near("/1/0/0/1", "nav.nav", "sib", 0, [487, wrapped ? 15 : 20, 377, 22], { side: -1, out: [0, 0, 0, 0], join: true, pv: 'a.logo "Northwind"', rows: { k: "c", n: 1, of: 6 }, cover: 0 }),
      near("/1/0/0/0", 'a.logo "Northwind"', "sib", 0, [376, wrapped ? 14 : 19, 87, 23], { side: -1, out: [0, 0, 0, 0], rows: { k: "t", n: 1 }, cover: 0 }),
      near("/1/0/0", "div.bar", "anc", 1, [360, 0, 720, 61 + d], { out: [0, 0, 0, 0], rows: { k: "c", n: wrapped ? 2 : 1, of: 3 } }),
      near("/1/1", 'main "Invoices that pay themselves."', "sib", 2, [0, 62 + d, 1440, 371], { side: 1, join: false, cover: 0 }),
      near("/1/2", "footer.site-footer", "sib", 2, [360, 433 + d, 720, 81], { side: 1, join: false, cover: 0 }),
      near("/1/0", "header.site-header", "anc", 2, [0, 0, 1440, 62 + d]),
    ],
  };
}

test("verify: an edit that changes nothing around the element adds no lines", () => {
  assert.deepStrictEqual(aroundDiff(heroPage(40), heroPage(40)), []);
  // Less than a pixel is layout rounding.
  const jitter = heroPage(40);
  for (const r of jitter.list) r.b = r.b.map(v => v + 0.4);
  assert.deepStrictEqual(aroundDiff(heroPage(40), jitter), []);
  // A "before" from an engine that did not record the neighbours yet.
  assert.deepStrictEqual(aroundDiff(undefined, heroPage(56)), []);
  assert.deepStrictEqual(aroundDiff(heroPage(40), null), []);
});

test("verify: a neighbour pushed out of its parent, into the next section and under it", () => {
  assert.deepStrictEqual(aroundDiff(heroPage(40), heroPage(56)), [
    '✗ p "Northwind sends the invoice, chases …" (next to it): moved 79 px down; now sticks out of section.hero by 45 px at the bottom; now overlaps section.features "Send" by 45 px; now mostly hidden under article.card "Send" and 2 more',
  ]);
  // The fix shows too, and is not marked as a problem.
  assert.deepStrictEqual(aroundDiff(heroPage(56), heroPage(40)), [
    'p "Northwind sends the invoice, chases …" (next to it): moved 79 px up; back inside section.hero; no longer overlaps section.features "Send"; no longer hidden under article.card "Send" and 2 more',
  ]);
});

test("verify: the element wraps onto a new line and pushes the page down", () => {
  assert.deepStrictEqual(aroundDiff(headerPage(false), headerPage(true)), [
    "This element: wrapped onto a new line (it was beside nav.nav)",
    'nav.nav, a.logo "Northwind" (next to it): moved 5 px up',
    "div.bar (its parent): 51 px taller (720×61 → 720×112); its children now make 2 rows (was 1)",
    'main "Invoices that pay themselves.", footer.site-footer (after it): moved 51 px down',
    "header.site-header (contains it): 51 px taller (1440×62 → 1440×113)",
  ]);
  assert.strictEqual(aroundDiff(headerPage(true), headerPage(false))[0], "This element: now on one line with nav.nav");
});

test("verify: after a reload the neighbours are found by their place in the page", () => {
  const after = heroPage(56);
  after.doc = 2;
  // Refs start again in a new document: the same ref is another element now.
  const refs = after.list.map(r => r.ref);
  after.list.forEach((r, i) => (r.ref = refs[(i + 3) % refs.length]));
  assert.match(aroundDiff(heroPage(40), after)[0], /^✗ p "Northwind sends .* moved 79 px down; now sticks out of section\.hero by 45 px/);
  assert.strictEqual(aroundDiff(heroPage(40), after).length, 1);
  // The checked element is somewhere else in the page now: nothing to compare.
  const moved = heroPage(56);
  moved.doc = 2;
  moved.list.forEach(r => (r.k = "/1/4" + r.k.slice(4)));
  assert.deepStrictEqual(aroundDiff(heroPage(40), moved), []);
});

test("verify: scrolling and sticky elements are not reported as moves or overlaps", () => {
  const before = heroPage(40);
  const after = heroPage(40);
  // A sticky header follows the scroll, and a fixed one stays while the rest scrolls under it.
  const header = after.list.find(r => r.name === "header.site-header");
  header.pin = 1;
  header.b = [0, 300, 1440, 62];
  before.list.find(r => r.name === "header.site-header").pin = 1;
  assert.deepStrictEqual(aroundDiff(before, after), []);
  // A list scrolled by 100 px between the two: its rows are where they were (b
  // has the scroll taken out), though on screen they now lie over the title above.
  const list = scrolled => ({
    doc: 1,
    page: { sw: 800, cw: 800 },
    list: [
      near("/1/1/0", 'li "One"', "self", 0, [0, 100, 300, 40], { s: [0, scrolled], cover: 0 }),
      near("/1/1/1", 'li "Two"', "sib", 0, [0, 140, 300, 40], { side: 1, s: [0, scrolled], cover: 0 }),
      near("/1/1", "ul.rows", "anc", 1, [0, 100, 300, 200], { ov: ["hidden", "auto"], ex: [0, 400] }),
      near("/1/0", 'h2 "Rows"', "sib", 1, [0, 40, 300, 60], { side: -1, cover: 0 }),
    ],
  });
  assert.deepStrictEqual(aroundDiff(list(0), list(100)), []);
});

test("verify: content that no longer fits a parent that clips or scrolls", () => {
  const card = (content, overflow) => ({
    doc: 1,
    page: { sw: 800, cw: 800 },
    list: [
      near("/1/0/0", 'p "Long text"', "self", 0, [20, 20, 260, content], { cover: 0 }),
      near("/1/0", "div.card", "anc", 1, [0, 0, 300, 120], { ov: ["visible", overflow], ex: [0, Math.max(0, content + 40 - 120)] }),
      near("/1/1", "div.next", "sib", 1, [0, 120, 300, 80], { side: 1, cover: 0 }),
    ],
  });
  // Cut off, and not an overlap with what follows: the parent keeps it in.
  assert.deepStrictEqual(aroundDiff(card(60, "hidden"), card(140, "hidden")), ["✗ div.card (its parent): now cuts off 60 px of its content at the bottom"]);
  assert.deepStrictEqual(aroundDiff(card(60, "auto"), card(140, "auto")), ["div.card (its parent): now scrolls up and down: its content is 60 px taller than it"]);
  assert.deepStrictEqual(aroundDiff(card(140, "hidden"), card(60, "hidden")), ["div.card (its parent): its content fits again (height)"]);
});

test("verify: the page starting to scroll sideways is said first", () => {
  const wide = heroPage(40);
  wide.page = { sw: 1480, cw: 1440 };
  assert.deepStrictEqual(aroundDiff(heroPage(40), wide), ["✗ The page now scrolls sideways: its content is 40 px wider than the window."]);
  assert.deepStrictEqual(aroundDiff(wide, heroPage(40)), ["The page no longer scrolls sideways."]);
});

test("verify: the list of changes around an element is capped", () => {
  const rows = shift => ({
    doc: 1,
    page: { sw: 800, cw: 800 },
    list: [
      near("/1/0/0", 'li "First"', "self", 0, [0, 0, 300, 40], { cover: 0 }),
      // Every row moves by another amount, so none of them share a line.
      ...Array.from({ length: 12 }, (_, i) => near(`/1/0/${i + 1}`, `li "Row ${i + 1}"`, "sib", 0, [0, 40 * (i + 1) + shift * (i + 1), 300, 40], { side: 1, cover: 0 })),
    ],
  });
  const lines = aroundDiff(rows(0), rows(3));
  assert.strictEqual(lines.length, 9);
  assert.strictEqual(lines[0], 'li "Row 1" (next to it): moved 3 px down');
  assert.strictEqual(lines[8], "… and 4 more around it changed");
  // Moved by the same amount, they are one line.
  const same = rows(0);
  same.list.slice(1).forEach(r => (r.b[1] += 20));
  assert.deepStrictEqual(aroundDiff(rows(0), same), ['li "Row 1", li "Row 2", li "Row 3", li "Row 4" and 8 more (next to it): moved 20 px down']);
});

test("verify: the element's own text taking more lines is part of its changes", () => {
  assert.strictEqual(textLines(heroPage(40), heroPage(56)), "lines of text: 1 → 2");
  assert.strictEqual(textLines(heroPage(40), heroPage(40)), "");
  assert.strictEqual(textLines(undefined, heroPage(56)), "");
});
