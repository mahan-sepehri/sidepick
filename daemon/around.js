// browser_verify: what an edit did to the layout around the element.
//
// The page records the boxes of the element's parents and of the children next
// to its branch at each level (around() in inpage.js), once for the "before"
// and once for the "after". aroundDiff() turns the two lists into a few lines:
// what moved, changed size, wrapped, reaches out of its parent, overlaps
// something or is painted over. Nothing changed gives no lines at all.
"use strict";

const MAX_LINES = 8;
const SIDES = ["left", "top", "right", "bottom"];

const shown = r => r.b[2] > 0 && r.b[3] > 0;
// A difference of less than one px is layout rounding, not a change.
const step = v => (Math.abs(v) >= 1 ? Math.round(v) : 0);
const px = v => `${Math.round(v)} px`;
// The box as it is on screen (b is shifted by the scroll, so that scrolling is not a move).
const onScreen = r => {
  const s = r.s || [0, 0];
  return { x: r.b[0] - s[0], y: r.b[1] - s[1], w: r.b[2], h: r.b[3] };
};
const related = (p, q) => p.k === q.k || p.k.startsWith(q.k + "/") || q.k.startsWith(p.k + "/");

// The same elements in both lists: the same node, or after a reload (every
// node is new then) the same tag at the same place in the page.
function pairUp(before, after, sameDoc) {
  const byRef = new Map(after.map(r => [r.ref, r]));
  const byKey = new Map(after.map(r => [r.k, r]));
  const used = new Set();
  const pairs = [];
  const rest = [];
  for (const b of before) {
    const a = sameDoc ? byRef.get(b.ref) : null;
    if (a && a.tag === b.tag) {
      used.add(a);
      pairs.push({ b, a });
    } else rest.push(b);
  }
  for (const b of rest) {
    const a = byKey.get(b.k);
    if (a && !used.has(a) && a.tag === b.tag) {
      used.add(a);
      pairs.push({ b, a });
    }
  }
  return pairs;
}

// How deep two boxes run into each other (0 when they don't).
function overlap(p, q) {
  const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
  const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
  return w > 0 && h > 0 ? Math.min(w, h) : 0;
}

function moveText(dx, dy) {
  const parts = [];
  if (dx) parts.push(`${px(Math.abs(dx))} ${dx > 0 ? "right" : "left"}`);
  if (dy) parts.push(`${px(Math.abs(dy))} ${dy > 0 ? "down" : "up"}`);
  return parts.length ? `moved ${parts.join(" and ")}` : "";
}

function sizeText(dw, dh) {
  const parts = [];
  if (dw) parts.push(`${px(Math.abs(dw))} ${dw > 0 ? "wider" : "narrower"}`);
  if (dh) parts.push(`${px(Math.abs(dh))} ${dh > 0 ? "taller" : "shorter"}`);
  return parts.join(" and ");
}

// Where an element is, seen from the one that was checked.
function place(r) {
  if (r.rel === "anc") return r.lvl === 1 ? "its parent" : "contains it";
  if (r.lvl === 0) return "next to it";
  return r.side < 0 ? "before it" : "after it";
}

// before, after: the `around` of two snapshots of the same element.
// Returns the lines to show, most serious first; [] when nothing changed.
function aroundDiff(before, after) {
  if (!before || !after || !Array.isArray(before.list) || !Array.isArray(after.list)) return [];
  const pairs = pairUp(before.list, after.list, before.doc === after.doc);
  const selfPair = pairs.find(p => p.a.rel === "self");
  if (!selfPair) return []; // not the same place in the page any more: nothing to compare with
  const entry = new Map(); // after-record -> { r, geo, notes, bad }
  const of = r => {
    let e = entry.get(r);
    if (!e) entry.set(r, (e = { r, geo: "", size: "", notes: [], bad: false }));
    return e;
  };
  const parentName = r => {
    const up = r.k.slice(0, r.k.lastIndexOf("/"));
    const p = after.list.find(x => x.k === up);
    // Its class or id says which one it is: the words in it are left out here.
    return p ? p.name.replace(/^(\S*[.#]\S*) ".*"$/, "$1") : "its parent";
  };

  for (const { b, a } of pairs) {
    const self = a.rel === "self";
    const was = shown(b);
    const is = shown(a);
    if (was !== is) {
      // The element's own part of the result already says when it is hidden.
      if (!self) {
        const e = of(a);
        e.notes.push(is ? `now shown (${Math.round(a.b[2])}×${Math.round(a.b[3])})` : "no longer shown");
        e.bad = e.bad || !is;
      }
      continue;
    }
    if (!is) continue;

    // Moved, changed size. (The element's own are in its part of the result.)
    if (!self) {
      const pinned = a.pin || b.pin;
      const dx = pinned ? 0 : step(a.b[0] - b.b[0]);
      const dy = pinned ? 0 : step(a.b[1] - b.b[1]);
      const dw = step(a.b[2] - b.b[2]);
      const dh = step(a.b[3] - b.b[3]);
      const geo = [moveText(dx, dy), sizeText(dw, dh)].filter(Boolean).join(", ");
      if (geo) {
        const e = of(a);
        e.geo = geo;
        if (dw || dh) e.size = `${Math.round(b.b[2])}×${Math.round(b.b[3])} → ${Math.round(a.b[2])}×${Math.round(a.b[3])}`;
      }
    }

    // On a line of its own now, or back beside the one before it.
    if (b.join === true && a.join === false && a.b[1] - b.b[1] >= 1) of(a).notes.push(`wrapped onto a new line${b.pv ? ` (it was beside ${b.pv})` : ""}`);
    else if (b.join === false && a.join === true && a.pv) of(a).notes.push(`now on one line with ${a.pv}`);

    // Its text or its children take more rows, with the same content. (For
    // the element itself, its change in height already says it.)
    if (!self && b.rows && a.rows && b.rows.k === a.rows.k && b.rows.of === a.rows.of && b.rows.n !== a.rows.n) {
      of(a).notes.push(a.rows.k === "t" ? `its text now takes ${a.rows.n} line${a.rows.n === 1 ? "" : "s"} (was ${b.rows.n})` : `its children now make ${a.rows.n} row${a.rows.n === 1 ? "" : "s"} (was ${b.rows.n})`);
    }

    // Reaches out of its parent's box.
    if (b.out && a.out) {
      const out = [];
      const back = [];
      for (let i = 0; i < 4; i++) {
        const x = a.out[i];
        const y = b.out[i];
        if (x == null || y == null) continue;
        if (x >= 2 && x - y >= 2) out.push(`${px(x)} at the ${SIDES[i]}${y >= 2 ? ` (was ${px(y)})` : ""}`);
        else if (y >= 2 && x < 1) back.push(SIDES[i]);
      }
      if (out.length) {
        const e = of(a);
        e.notes.push(`now sticks out of ${parentName(a)} by ${out.join(" and ")}`);
        e.bad = true;
      } else if (back.length) of(a).notes.push(`back inside ${parentName(a)}`);
    }

    // A parent that clips or scrolls: its content no longer fits.
    if (b.ex && a.ex && a.ov) {
      for (const i of [1, 0]) {
        const x = a.ex[i];
        const y = b.ex[i];
        const dir = i ? "bottom" : "right";
        if (x >= 2 && y < 2) {
          const e = of(a);
          if (/^(hidden|clip)$/.test(a.ov[i])) {
            e.notes.push(`now cuts off ${px(x)} of its content at the ${dir}`);
            e.bad = true;
          } else e.notes.push(`now scrolls ${i ? "up and down" : "sideways"}: its content is ${px(x)} ${i ? "taller" : "wider"} than it`);
        } else if (y >= 2 && x < 1) of(a).notes.push(`its content fits again (${i ? "height" : "width"})`);
      }
    }
  }

  // Overlaps that are new, or gone. Only between elements that scroll together
  // and that no clipping parent keeps apart.
  const clipAt = new Set(after.list.filter(r => r.rel !== "sib" && r.ov).map(r => r.lvl));
  // Records at level n are children of the parent at level n + 1.
  const apart = (p, q) => {
    for (let m = Math.min(p.lvl, q.lvl) + 1; m <= Math.max(p.lvl, q.lvl); m++) if (clipAt.has(m)) return true;
    return false;
  };
  const shift = (p, q) => {
    const s = p.s || [0, 0];
    const t = q.s || [0, 0];
    return [s[0] - t[0], s[1] - t[1]];
  };
  const live = pairs.filter(p => shown(p.a) && shown(p.b) && !p.a.pin && !p.b.pin);
  const overlapping = new Set(); // elements with a new overlap
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const p = live[i];
      const q = live[j];
      if (related(p.a, q.a) || apart(p.a, q.a)) continue;
      const sa = shift(p.a, q.a);
      const sb = shift(p.b, q.b);
      if (Math.abs(sa[0] - sb[0]) > 1 || Math.abs(sa[1] - sb[1]) > 1) continue;
      const now = overlap(onScreen(p.a), onScreen(q.a));
      const then = overlap(onScreen(p.b), onScreen(q.b));
      if (!(now >= 3 && then < 1.5) && !(then >= 3 && now < 1)) continue;
      // Said about the element itself, else about the one of the two that moved.
      const moved = x => !!(entry.get(x.a) && entry.get(x.a).geo);
      let about = p;
      let other = q;
      if (q.a.rel === "self" || (p.a.rel !== "self" && !moved(p) && moved(q))) [about, other] = [q, p];
      const e = of(about.a);
      if (now >= 3) {
        e.notes.push(`now overlaps ${other.a.name} by ${px(now)}`);
        e.bad = true;
        overlapping.add(about.a);
        overlapping.add(other.a);
      } else e.notes.push(`no longer overlaps ${other.a.name}`);
    }
  }

  // Painted over by something else. With no clear "before" (it was off screen
  // then) only when it also overlaps something new.
  for (const { b, a } of pairs) {
    if (!shown(a) || !shown(b)) continue;
    const now = a.cover;
    const then = b.cover;
    if (now && now.n && (then === 0 || (then == null && overlapping.has(a)))) {
      const e = of(a);
      const most = now.n * 2 > now.of;
      e.notes.push(now.solid ? `now ${most ? "mostly" : "partly"} hidden under ${now.by}` : `now ${most ? "mostly" : "partly"} covered by ${now.by}`);
      e.bad = true;
    } else if (then && then.n && now === 0) of(a).notes.push(`no longer ${then.solid ? "hidden under" : "covered by"} ${then.by}`);
  }

  const lines = [];
  // The page as a whole: a horizontal scrollbar is the classic broken layout.
  if (before.page && after.page) {
    const now = after.page.sw - after.page.cw;
    const then = before.page.sw - before.page.cw;
    if (now >= 2 && then < 2) lines.push(`✗ The page now scrolls sideways: its content is ${px(now)} wider than the window.`);
    else if (then >= 2 && now < 1) lines.push("The page no longer scrolls sideways.");
  }

  // One line per element. Elements that only moved or changed size, all in
  // the same way and in the same place, share a line.
  const all = [...entry.values()].filter(e => e.geo || e.notes.length);
  const rank = e => (e.r.rel === "self" ? 0 : e.bad ? 1 : 2) * 100 + e.r.lvl * 2 + (e.r.rel === "anc" ? 1 : 0);
  all.sort((x, y) => rank(x) - rank(y));
  const groups = new Map();
  const rows = [];
  for (const e of all) {
    if (e.r.rel === "self") {
      rows.push({ bad: e.bad, text: `This element: ${e.notes.join("; ")}` });
      continue;
    }
    const where = place(e.r);
    if (e.notes.length) {
      rows.push({ bad: e.bad, text: `${e.r.name} (${where}): ${[e.geo && e.size ? `${e.geo} (${e.size})` : e.geo, ...e.notes].filter(Boolean).join("; ")}` });
      continue;
    }
    const key = `${where === "its parent" ? "contains it" : where}|${e.geo}`;
    let g = groups.get(key);
    if (!g) {
      g = { bad: false, items: [], geo: e.geo };
      groups.set(key, g);
      rows.push(g);
    }
    g.items.push(e);
  }
  for (const g of rows) {
    if (!g.items) continue;
    if (g.items.length === 1) {
      const e = g.items[0];
      g.text = `${e.r.name} (${place(e.r)}): ${e.size ? `${e.geo} (${e.size})` : e.geo}`;
      continue;
    }
    const names = g.items.slice(0, 4).map(e => (e.r.rel === "anc" && e.r.lvl === 1 ? `${e.r.name} (its parent)` : e.r.name));
    const more = g.items.length - names.length;
    const where = place(g.items[g.items.length - 1].r);
    g.text = `${names.join(", ")}${more > 0 ? ` and ${more} more` : ""} (${/parent|contains/.test(where) ? "contain it" : where}): ${g.geo}`;
  }
  for (const r of rows.slice(0, MAX_LINES)) lines.push(`${r.bad ? "✗ " : ""}${r.text}`);
  if (rows.length > MAX_LINES) lines.push(`… and ${rows.length - MAX_LINES} more around it changed`);
  return lines;
}

// "lines of text: 1 → 2" for the element itself, or "".
function textLines(before, after) {
  const self = x => x && Array.isArray(x.list) && x.list.find(r => r.rel === "self");
  const b = self(before);
  const a = self(after);
  if (!b || !a || !b.rows || !a.rows || b.rows.k !== "t" || a.rows.k !== "t" || b.rows.n === a.rows.n) return "";
  return `lines of text: ${b.rows.n} → ${a.rows.n}`;
}

module.exports = { aroundDiff, textLines };
