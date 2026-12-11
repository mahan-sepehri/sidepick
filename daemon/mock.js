// Request mocking (browser_mock): what a matching API call gets back instead
// of the real answer. Pure functions, so they can be tested without Chrome;
// the engine applies the answers with the DevTools protocol's Fetch domain.
"use strict";

const MAX_DELAY = 30000;
const MAX_BODY = 2 * 1024 * 1024;
const FAIL_REASON = "ConnectionFailed";

// A mock from the tool's arguments. Throws with a message for the agent.
function makeMock(args, id) {
  const url = String(args.url || "").trim();
  if (!url) throw new Error("Pass url: the text (or regex) the request's URL should contain, e.g. '/api/cart'");
  let re = null;
  try {
    re = new RegExp(url, "i");
  } catch {}
  const method = args.method ? String(args.method).trim().toUpperCase() : "";
  const hasBody = args.body !== undefined && args.body !== null;
  const body = hasBody ? (typeof args.body === "string" ? args.body : JSON.stringify(args.body)) : null;
  if (body != null && body.length > MAX_BODY) throw new Error(`body is too long (${body.length} chars; at most ${MAX_BODY})`);
  const status = args.status != null ? Number(args.status) : null;
  if (status != null && (!Number.isInteger(status) || status < 100 || status > 599)) throw new Error("status must be an HTTP status code between 100 and 599");
  const delayMs = args.delayMs != null ? Math.round(Number(args.delayMs)) : 0;
  if (!(delayMs >= 0)) throw new Error("delayMs must be a number of milliseconds");
  if (delayMs > MAX_DELAY) throw new Error(`delayMs is at most ${MAX_DELAY} (30 seconds)`);
  const fail = !!args.fail;
  if (fail && (hasBody || status != null)) throw new Error("fail makes the request fail without an answer: don't combine it with status or body");
  if (!fail && !hasBody && status == null && !delayMs) throw new Error("Say what the request should get: status and/or body, fail: true, or delayMs (a delay before the real answer)");
  const times = args.times != null ? Math.round(Number(args.times)) : null;
  if (times != null && !(times >= 1)) throw new Error("times must be 1 or more (leave it out for every matching request)");
  const headers = {};
  if (args.headers && typeof args.headers === "object") for (const [k, v] of Object.entries(args.headers)) headers[String(k)] = String(v);
  return {
    id,
    url,
    re,
    method,
    status,
    body,
    headers,
    fail,
    delayMs,
    times,
    left: times,
    hits: 0,
    at: Date.now(),
  };
}

// Whether a mock answers the request itself (not only delays the real one).
function answers(m) {
  return m.fail || m.body != null || m.status != null;
}

function urlMatches(m, url) {
  return m.re ? m.re.test(url) : url.toLowerCase().includes(m.url.toLowerCase());
}

function header(h, name) {
  if (!h) return undefined;
  const k = Object.keys(h).find(x => x.toLowerCase() === name);
  return k === undefined ? undefined : h[k];
}

// The first mock (newest first) that matches a paused request, or null.
// A CORS preflight (OPTIONS) matches by the method it asks permission for.
function findMock(mocks, req, resourceType) {
  const preflight = resourceType === "Preflight" || (req.method === "OPTIONS" && header(req.headers, "access-control-request-method"));
  const method = preflight ? String(header(req.headers, "access-control-request-method") || "").toUpperCase() : String(req.method || "").toUpperCase();
  for (let i = mocks.length - 1; i >= 0; i--) {
    const m = mocks[i];
    if (m.left === 0) continue;
    if (m.method && method && m.method !== method) continue;
    if (!urlMatches(m, req.url)) continue;
    if (preflight && !answers(m)) continue; // a delay only: the real server answers its preflight too
    return { mock: m, preflight: !!preflight };
  }
  return null;
}

// Headers that let a page on another origin read the mocked answer.
function corsHeaders(req) {
  const origin = header(req.headers, "origin");
  if (!origin || origin === "null") return [];
  return [
    { name: "Access-Control-Allow-Origin", value: origin },
    { name: "Access-Control-Allow-Credentials", value: "true" },
    { name: "Access-Control-Expose-Headers", value: "*" },
    { name: "Vary", value: "Origin" },
  ];
}

// The answer to a preflight for a mocked request.
function preflightResponse(req) {
  const h = corsHeaders(req);
  if (!h.length) h.push({ name: "Access-Control-Allow-Origin", value: "*" });
  h.push(
    { name: "Access-Control-Allow-Methods", value: String(header(req.headers, "access-control-request-method") || "GET, POST, PUT, PATCH, DELETE") },
    { name: "Access-Control-Allow-Headers", value: String(header(req.headers, "access-control-request-headers") || "*") },
    { name: "Access-Control-Max-Age", value: "0" }
  );
  return { responseCode: 204, responseHeaders: h, body: "" };
}

function looksJson(body) {
  if (!/^\s*[[{"]/.test(body) && !/^\s*(true|false|null|-?\d)/.test(body)) return false;
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
}

// Fetch.fulfillRequest parameters for a mock that answers.
function fulfillParams(m, req) {
  const body = m.body == null ? "" : m.body;
  const own = Object.entries(m.headers).map(([name, value]) => ({ name, value }));
  const has = n => own.some(h => h.name.toLowerCase() === n);
  const out = [...own];
  if (!has("content-type") && body) out.push({ name: "Content-Type", value: looksJson(body) ? "application/json; charset=utf-8" : "text/plain; charset=utf-8" });
  if (!has("cache-control")) out.push({ name: "Cache-Control", value: "no-store" });
  for (const h of corsHeaders(req)) if (!has(h.name.toLowerCase())) out.push(h);
  out.push({ name: "X-Sidepick-Mock", value: String(m.id) });
  return { responseCode: m.status || 200, responseHeaders: out, body: Buffer.from(body).toString("base64") };
}

// One line for a mock: what matches and what it gets.
function describe(m) {
  const what = m.fail
    ? "fails (network error)"
    : answers(m)
      ? `${m.status || 200}${m.body != null ? ` ${summarizeBody(m.body)}` : ""}`
      : "real answer";
  const slow = m.delayMs ? `, after ${m.delayMs >= 1000 ? `${+(m.delayMs / 1000).toFixed(1)}s` : `${m.delayMs}ms`}` : "";
  return `${m.method || "ANY"} ${m.url} → ${what}${slow}`;
}

function summarizeBody(body) {
  const t = body.replace(/\s+/g, " ").trim();
  if (!t) return "(empty body)";
  return t.length > 40 ? `${t.slice(0, 40)}…` : t;
}

module.exports = { makeMock, findMock, fulfillParams, preflightResponse, describe, answers, MAX_DELAY, FAIL_REASON };
