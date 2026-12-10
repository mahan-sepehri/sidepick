// Sidepick: "Tweak" for the window mode toolbar — the part without UI.
// The user changes the live page by hand (text, font size, font weight, text
// colour); every change is recorded, so it can be undone, compared with the
// page as it was, thrown away, or described to the coding agent.
// The choices offered for size, weight and colour are read from the page's own
// CSS (custom properties, utility classes, font files), so what the user picks
// exists in the project and the agent can be told its name.
// Hand edits are inline styles and text-node data: the page's own elements and
// text nodes stay the same objects, so a framework rendering them isn't upset.
// Exposes window.__cbTweak; ui.js draws the panel.
(() => {
  if (window.__cbTweak) return;
  try {
    if (window.top !== window) return;
  } catch {
    return;
  }

  // ---------- reading the project's CSS ----------
  // Custom properties are collected only where themes define them (":root",
  // "html", ".dark", "[data-theme]"…): a property set on one component is not
  // a design token.
  const THEME_SCOPE = /:root|:host|(^|[\s,>])(html|body|\*)(?![\w-])|\.(dark|light)(?![\w-])|\[data-(theme|mode|color|bs-theme)/i;
  const SINGLE_CLASS = /^\.((?:\\.|[\w-])+)$/;
  // A name a build tool made up (".css-1x2y3z" of CSS-in-JS, ".H0Sjqq_label" of
  // CSS modules, ".m_bb8e875b"): it is in the page's CSS but nobody can write
  // it in the code, so it is no name for a value.
  function madeUp(name) {
    const n = String(name).replace(/^[.-]+/, "").replace(/\[[^\]]*\]/g, "");
    if (/^(css|sc|acss|jsx|jss|svelte|astro|emotion|go)-?[a-z0-9]{4,}$/i.test(n) && /\d/.test(n)) return true;
    if (/^(css|sc|acss|jsx|svelte|astro|emotion)-[a-z0-9]+$/i.test(n)) return true;
    if (/^jss\d+$|^makeStyles-/i.test(n)) return true;
    // "block__element" names a part of one component, not a value.
    if (n.includes("__")) return true;
    for (const seg of n.split(/[^a-zA-Z0-9]+/)) {
      // "uL", "SyW": a capital that ends the piece; "GSMYBW": capitals that spell nothing; "90794832".
      if (/[a-z][A-Z]$/.test(seg) || /^[A-Z]{4,}$/.test(seg) && !/[AEIOU]/.test(seg) || /^\d{5,}$/.test(seg)) return true;
      // "16864e19": a hash; "OgcdSW", "yiZmWW": capitals piled at the end.
      if (/^[0-9a-f]{6,}$/i.test(seg) && (seg.match(/\d/g) || []).length >= 4) return true;
      if (/[a-z][A-Z]{2,}$/.test(seg)) return true;
      if (seg.length < 5) continue;
      const digit = /\d/.test(seg);
      const mixed = /[a-z]/.test(seg) && /[A-Z]/.test(seg);
      // "bb8e875b": letters and digits taking turns.
      if (digit && (seg.match(/[a-z]\d|\d[a-z]/gi) || []).length >= 2) return true;
      if (digit && mixed) return true;
      // "RpsDiq", "mIVuiW": capitals where no word starts.
      if (mixed) {
        const words = seg.match(/[A-Z]+[a-z]*|[a-z]+/g) || [];
        if (words.some(w => w.length >= 3 && !/[aeiouy]/i.test(w)) || words.filter(w => w.length === 1).length >= 2) return true;
      }
    }
    return false;
  }
  const className = sel => {
    const m = SINGLE_CLASS.exec(String(sel || "").trim());
    const name = m ? "." + m[1].replace(/\\(.)/g, "$1") : "";
    return name && !madeUp(name) ? name : "";
  };

  // Properties with a value for each side or corner.
  const SIDES = {
    padding: { t: "padding-top", r: "padding-right", b: "padding-bottom", l: "padding-left" },
    margin: { t: "margin-top", r: "margin-right", b: "margin-bottom", l: "margin-left" },
    gap: { y: "row-gap", x: "column-gap" },
    radius: { tl: "border-top-left-radius", tr: "border-top-right-radius", br: "border-bottom-right-radius", bl: "border-bottom-left-radius" },
    bwidth: { t: "border-top-width", r: "border-right-width", b: "border-bottom-width", l: "border-left-width" },
  };
  // longhand → [family, side, the shorthand it may be written in, its place there].
  // "s" and "e" are the inline start and end: which side that is depends on
  // the element's direction.
  const LONG = new Map();
  for (const f of ["padding", "margin"]) {
    ["t", "r", "b", "l"].forEach((side, i) => LONG.set(SIDES[f][side], [f, side, f, i, 4]));
    LONG.set(`${f}-inline-start`, [f, "s", `${f}-inline`, 0, 2]).set(`${f}-inline-end`, [f, "e", `${f}-inline`, 1, 2]);
    LONG.set(`${f}-block-start`, [f, "t", `${f}-block`, 0, 2]).set(`${f}-block-end`, [f, "b", `${f}-block`, 1, 2]);
  }
  LONG.set("row-gap", ["gap", "y", "gap", 0, 2]).set("column-gap", ["gap", "x", "gap", 1, 2]);
  for (const side in SIDES.radius) LONG.set(SIDES.radius[side], ["radius", side, "border-radius", 0, 1]);
  ["t", "r", "b", "l"].forEach((side, i) => LONG.set(SIDES.bwidth[side], ["bwidth", side, "border-width", i, 4]));
  LONG.set("border-inline-start-width", ["bwidth", "s", "border-inline-width", 0, 2]).set("border-inline-end-width", ["bwidth", "e", "border-inline-width", 1, 2]);
  // The first word of a utility class for each kind (".px-4", ".rounded-lg", ".bg-muted").
  const UTIL = {
    padding: /^(p[xytrblse]?|pad|padding|inset)$/i,
    margin: /^(m[xytrblse]?|mar|margin)$/i,
    gap: /^(gap|g|gutter|space)$/i,
    radius: /^(rounded|round|radius|rad|corner|corners)$/i,
    bwidth: /^(border|bd|bw|b[xytrblse]?)$/i,
    bg: /^(bg|background|fill|surface)$/i,
    size: /^(text|fs|fz|font|size)$/i,
    weight: /^(font|fw|weight|text)$/i,
    color: /^(text|color|fg|c|ink|link)$/i,
    lead: /^(leading|lh|line)$/i,
    align: /^(text|align|ta)$/i,
    wrap: /^(text|whitespace|ws|wrap|nowrap)$/i,
    trunc: /^(truncate|text|line|clamp|ellipsis)$/i,
    bcolor: /^(border|bd|outline|divide|stroke)$/i,
  };
  // What a rule that only wraps text, or only cuts it short, may set.
  const WRAP_ALL = ["white-space", "white-space-collapse", "text-wrap", "text-wrap-mode", "text-wrap-style"];
  const TRUNC_ALL = [...WRAP_ALL, "overflow", "overflow-x", "overflow-y", "text-overflow", "display", "-webkit-box-orient", "-webkit-line-clamp"];
  // What cutting text short is made of, as it is set by hand.
  // (The sides of "overflow" and of "text-wrap", not the pair: a pair can't
  // be put back when the code wrote only one side of it.)
  const CUT = ["overflow-x", "overflow-y", "text-overflow", "display", "-webkit-box-orient", "-webkit-line-clamp"];
  const WRAP = ["text-wrap-mode", "text-wrap-style"];
  const TRUNC = [...CUT, "text-wrap-mode"];
  const BCOLORS = ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"];
  // "1px calc(2px + 1px)" → ["1px", "calc(2px + 1px)"]
  function parts(v) {
    const out = [];
    let d = 0;
    let cur = "";
    for (const ch of v) {
      if (ch === "(") d++;
      else if (ch === ")") d--;
      if (/\s/.test(ch) && !d) {
        if (cur) out.push(cur);
        cur = "";
      } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }
  // A longhand reads empty when its shorthand is written with var()
  // ("padding: calc(var(--spacing) * 4)"): then the shorthand tells.
  const BOX4 = [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]];
  function fromShort(st, hit) {
    const v = st.getPropertyValue(hit[2]).trim();
    if (!v || v.includes("/")) return "";
    const ps = parts(v);
    if (!ps.length || ps.length > hit[4]) return "";
    if (hit[4] === 4) return ps[BOX4[ps.length - 1][hit[3]]];
    return ps[ps.length === 1 ? 0 : hit[3]];
  }

  let scanned = null;
  let scanSig = "";
  function sheets() {
    const list = [...document.styleSheets];
    try {
      list.push(...(document.adoptedStyleSheets || []));
    } catch {}
    return list;
  }
  function signature() {
    let n = 0;
    const list = sheets();
    for (const s of list) {
      try {
        n += s.cssRules.length;
      } catch {}
    }
    return list.length + ":" + n;
  }
  function scan() {
    const sig = signature();
    if (scanned && sig === scanSig) return scanned;
    const out = { vars: new Set(), wraps: new Map(), sizes: new Map(), weights: new Map(), colors: new Map(), textVars: new Set(), leads: new Map(), aligns: new Map(), wrapNames: new Map(), truncs: new Map(), bgs: new Map(), bgVars: new Set(), bcolors: new Map(), borderVars: new Set(), box: [], boxSeen: new Set(), unread: 0, rules: 0 };
    // A class is the project's name for a value only when that value is all
    // the class is for (".text-xl", ".font-bold"): ".card-title" sets a size
    // too, but nobody would put it on another element to get that size.
    const only = (st, allowed) => {
      for (let i = 0; i < st.length; i++) if (!st[i].startsWith("--") && !allowed.includes(st[i])) return false;
      return true;
    };
    // Inside "@media" or "@container" it is an override for some window sizes,
    // not a name for the value.
    let cond = 0;
    const add = (map, value, sel, st, allowed, lh) => {
      let e = map.get(value);
      if (!e) map.set(value, (e = { names: new Map() }));
      const name = !cond && only(st, allowed) ? className(sel) : "";
      // With the line height that class sets next to the size, if any.
      if (name && !e.names.has(name)) e.names.set(name, lh || "");
    };
    const wrapsIn = v => {
      // "hsl(var(--primary))": the token holds bare channels and this is how the project reads it.
      for (const m of v.matchAll(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*var\(\s*(--[\w-]+)/gi)) out.wraps.set(m[2], m[1].toLowerCase().replace(/a$/, ""));
    };
    const rule = r => {
      const st = r.style;
      const sel = r.selectorText;
      let v;
      if ((v = st.getPropertyValue("font-size"))) add(out.sizes, v.trim(), sel, st, ["font-size", "line-height", "letter-spacing"], st.getPropertyValue("line-height").trim());
      if ((v = st.getPropertyValue("font-weight"))) add(out.weights, v.trim(), sel, st, ["font-weight"]);
      if ((v = st.getPropertyValue("line-height"))) add(out.leads, v.trim(), sel, st, ["line-height"]);
      if ((v = st.getPropertyValue("text-align"))) add(out.aligns, v.trim(), sel, st, ["text-align"]);
      // Wrapping, and text cut short with "…" (one line, or a number of lines).
      const mode = st.getPropertyValue("text-wrap-mode").trim();
      const style = st.getPropertyValue("text-wrap-style").trim();
      const clamp = st.getPropertyValue("-webkit-line-clamp").trim();
      if (/^\d+$/.test(clamp)) add(out.truncs, clamp, sel, st, TRUNC_ALL);
      else if (st.getPropertyValue("text-overflow").trim() === "ellipsis" && mode === "nowrap") add(out.truncs, "one", sel, st, TRUNC_ALL);
      // (Not "white-space: pre-wrap": that class keeps spaces and line breaks too.)
      else if ((mode || style) && /^(|collapse)$/.test(st.getPropertyValue("white-space-collapse").trim())) add(out.wrapNames, style === "balance" || style === "pretty" ? style : mode === "nowrap" ? "nowrap" : "wrap", sel, st, WRAP_ALL);
      if ((v = st.getPropertyValue("color"))) {
        v = v.trim();
        add(out.colors, v, sel, st, ["color"]);
        for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) out.textVars.add(m[1]);
        wrapsIn(v);
      }
      if ((v = st.getPropertyValue("background-color").trim())) {
        add(out.bgs, v, sel, st, ["background-color"]);
        for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) out.bgVars.add(m[1]);
        wrapsIn(v);
      }
      if ((v = st.getPropertyValue("border-top-color").trim() || fromShort(st, [0, 0, "border-color", 0, 4]))) {
        add(out.bcolors, v, sel, st, BCOLORS);
        for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) out.borderVars.add(m[1]);
        wrapsIn(v);
      }
      // Spacing, corner radius, border width: each value with the sides it is for.
      let box = null;
      for (let i = 0; i < st.length; i++) {
        const hit = LONG.get(st[i]);
        if (!hit) continue;
        const val = st.getPropertyValue(st[i]).trim() || fromShort(st, hit);
        if (!val || val.length > 80) continue;
        if (!out.spacingCalc && /var\(\s*--spacing\s*\)\s*\*|\*\s*var\(\s*--spacing\s*\)/.test(val)) out.spacingCalc = true;
        if (!box) box = {};
        const fam = box[hit[0]] || (box[hit[0]] = new Map());
        if (!fam.has(val)) fam.set(val, []);
        if (!fam.get(val).includes(hit[1])) fam.get(val).push(hit[1]);
      }
      if (box && out.box.length < 20000) {
        for (const f in box) {
          // The class is a name only when the family is all it sets (".px-4", ".rounded-lg").
          let util = !cond;
          for (let i = 0; util && i < st.length; i++) {
            const h = LONG.get(st[i]);
            util = st[i].startsWith("--") || (h && h[0] === f) || (f === "bwidth" && /^border-.*-style$/.test(st[i]));
          }
          const name = util ? className(sel) : "";
          for (const [val, sides] of box[f]) {
            const key = `${f}|${val}|${sides.sort().join()}|${name}`;
            if (out.boxSeen.has(key)) continue;
            out.boxSeen.add(key);
            out.box.push({ fam: f, value: val, sides: sides.join(), name });
          }
        }
      }
      if (THEME_SCOPE.test(sel) && st.length < 4000) {
        // "--tw-…" are Tailwind's own working variables, not the project's tokens.
        for (let i = 0; i < st.length; i++) if (st[i].startsWith("--") && !st[i].startsWith("--tw-") && !madeUp(st[i])) out.vars.add(st[i]);
      }
    };
    const walk = (rules, depth) => {
      for (const r of rules) {
        if (++out.rules > 60000) return;
        if (r.style && typeof r.selectorText === "string") rule(r);
        let kids = null;
        try {
          kids = r.styleSheet ? r.styleSheet.cssRules : r.cssRules;
        } catch {}
        if (kids && kids.length && depth < 10) {
          const c = r.type === 4 || /^CSS(Media|Container)Rule$/.test(r.constructor.name) ? 1 : 0;
          cond += c;
          walk(kids, depth + 1);
          cond -= c;
        }
      }
    };
    for (const s of sheets()) {
      let rules = null;
      try {
        rules = s.cssRules;
      } catch {
        out.unread++; // a stylesheet from another site, without CORS: the browser won't show its rules
      }
      if (rules) walk(rules, 0);
    }
    // ".logo { padding: 8px }" and ".error { color: red }" set one thing only,
    // yet nobody puts them on another element to get that value. A class is
    // a name only when it is one of a set (".p-1 .p-2 .p-3"): its first word
    // says the property, or three or more classes share it.
    const stem = n => n.replace(/^\.-*/, "").split("-")[0];
    const sets = new Map();
    const seen = (fam, name) => {
      const k = fam + "|" + stem(name);
      if (!sets.has(k)) sets.set(k, new Set());
      sets.get(k).add(name);
    };
    for (const r of out.box) if (r.name) seen(r.fam, r.name);
    const maps = [["bg", out.bgs], ["bcolor", out.bcolors], ["size", out.sizes], ["weight", out.weights], ["color", out.colors], ["lead", out.leads], ["align", out.aligns], ["wrap", out.wrapNames], ["trunc", out.truncs]];
    for (const [fam, map] of maps) for (const e of map.values()) for (const n of e.names.keys()) seen(fam, n);
    const utility = (fam, name) => UTIL[fam].test(stem(name)) || sets.get(fam + "|" + stem(name)).size >= 3;
    for (const r of out.box) if (r.name && !utility(r.fam, r.name)) r.name = "";
    for (const [fam, map] of maps) for (const e of map.values()) for (const n of [...e.names.keys()]) if (!utility(fam, n)) e.names.delete(n);
    scanned = out;
    scanSig = sig;
    return out;
  }

  // "var(--a, var(--b))" with the values the element sees; null when one has none.
  function subVars(str, cs, depth = 0) {
    let out = "";
    let i = 0;
    while (i < str.length) {
      const at = str.indexOf("var(", i);
      if (at < 0) {
        out += str.slice(i);
        break;
      }
      out += str.slice(i, at);
      let d = 1;
      let j = at + 4;
      for (; j < str.length && d; j++) {
        if (str[j] === "(") d++;
        else if (str[j] === ")") d--;
      }
      const inner = str.slice(at + 4, j - 1);
      let comma = -1;
      for (let k = 0, dd = 0; k < inner.length; k++) {
        if (inner[k] === "(") dd++;
        else if (inner[k] === ")") dd--;
        else if (inner[k] === "," && !dd) {
          comma = k;
          break;
        }
      }
      const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
      let v = cs.getPropertyValue(name).trim();
      if (!v && comma >= 0 && depth < 6) v = subVars(inner.slice(comma + 1).trim(), cs, depth + 1) || "";
      if (!v) return null;
      out += v;
      i = j;
    }
    return out;
  }

  // ---------- resolving values ----------
  // Lengths ("1.25rem", "clamp(…)") are measured on a hidden element of our own.
  let probeParent = null;
  let probe = null;
  function probeEl() {
    if (probe && probe.isConnected) return probe;
    if (!probeParent || !probeParent.isConnected) return null;
    probe = document.createElement("span");
    probe.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;";
    probeParent.append(probe);
    return probe;
  }
  // Relative to the element's own font or box: no fixed size to offer.
  const RELATIVE = /[\d.](em|ex|ch|cap|ic|lh|%)(?![\w%])|\b(inherit|initial|unset|revert|revert-layer|smaller|larger)\b/i;
  const sizeCache = new Map();
  function sizePx(value, cs) {
    const p = probeEl();
    if (!p) return null;
    const v = value.includes("var(") ? subVars(value, cs) : value;
    if (!v || RELATIVE.test(v)) return null;
    if (sizeCache.has(v)) return sizeCache.get(v);
    p.style.fontSize = "";
    p.style.fontSize = v;
    let px = null;
    if (p.style.fontSize) {
      px = parseFloat(getComputedStyle(p).fontSize);
      px = px >= 6 && px <= 400 ? Math.round(px * 100) / 100 : null;
    }
    if (sizeCache.size > 5000) sizeCache.clear();
    sizeCache.set(v, px);
    return px;
  }
  // A length in px ("1rem", "calc(var(--spacing) * 4)"); null for one that has
  // no fixed size (percent, em, the window's width) or is negative.
  const lenCache = new Map();
  function lenPx(value, cs) {
    const v = value.includes("var(") ? subVars(value, cs) : value;
    if (!v || RELATIVE.test(v) || /\b(auto|normal|none|thin|medium|thick)\b|\d[sld]?v(w|h|i|b|min|max)\b|\dcq/i.test(v)) return null;
    if (lenCache.has(v)) return lenCache.get(v);
    const p = probeEl();
    if (!p) return null;
    // Through margin, which keeps a minus: "calc(var(--spacing) * -4)" is
    // not 0px, it is no step at all.
    p.style.marginLeft = "";
    p.style.marginLeft = v;
    let px = null;
    if (p.style.marginLeft) {
      px = Math.round(parseFloat(getComputedStyle(p).marginLeft) * 100) / 100;
      if (!(px >= 0)) px = null;
    }
    p.style.marginLeft = "";
    if (lenCache.size > 5000) lenCache.clear();
    lenCache.set(v, px);
    return px;
  }
  // A line height as it would come out at a font size ("1.5", "calc(1 / .75)", "28px").
  function linePx(value, size, cs) {
    const p = probeEl();
    if (!p || !value) return "";
    const v = value.includes("var(") ? subVars(value, cs) : value;
    if (!v || /\b(inherit|initial|unset|revert)\b/i.test(v)) return "";
    p.style.fontSize = size + "px";
    p.style.lineHeight = "";
    p.style.lineHeight = v;
    if (!p.style.lineHeight) return "";
    const lh = getComputedStyle(p).lineHeight;
    p.style.lineHeight = "";
    return /px$/.test(lh) ? Math.round(parseFloat(lh) * 100) / 100 + "px" : "";
  }

  // Any CSS colour → [r, g, b, a], by painting it.
  let ctx = null;
  const colorCache = new Map();
  function rgba(css, scheme) {
    const key = scheme ? css + "|" + scheme : css;
    if (colorCache.has(key)) return colorCache.get(key);
    if (!ctx) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      ctx = c.getContext("2d", { willReadFrequently: true });
    }
    let out = null;
    const paint = v => {
      ctx.fillStyle = "#010203";
      ctx.fillStyle = v;
      const s = String(ctx.fillStyle);
      let m;
      if (s === "#010203" && !/^(#010203|rgb\(1,\s*2,\s*3\))$/i.test(v.trim())) return null; // the canvas didn't take it
      if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s))) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16), 1];
      if ((m = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(s))) return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]), m[4] === undefined ? 1 : Math.round(+m[4] * 100) / 100];
      // A colour outside sRGB notation ("oklch(…)", "color(display-p3 …)"): paint it and read the pixel.
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], Math.round((d[3] / 255) * 100) / 100];
    };
    if (ctx && CSS.supports("color", css)) {
      // "light-dark(#111, #eee)" depends on where it is used: the browser
      // works it out on our hidden element, set to the element's colour scheme.
      if (!/light-dark\(/i.test(css)) out = paint(css);
      const p = out ? null : probeEl();
      if (p) {
        p.style.colorScheme = scheme || "";
        p.style.color = "";
        p.style.color = css;
        const c = p.style.color ? getComputedStyle(p).color : "";
        p.style.color = "";
        if (c && c !== css) out = paint(c);
      }
    }
    if (colorCache.size > 6000) colorCache.clear();
    colorCache.set(key, out);
    return out;
  }
  const hex = c => (c[3] >= 1 ? "#" + c.slice(0, 3).map(n => n.toString(16).padStart(2, "0")).join("") : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c[3]})`);
  const cssOf = c => (c[3] >= 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c[3]})`);
  const COLOR_WORDS = new Set(["inherit", "initial", "unset", "revert", "revert-layer", "currentcolor", "transparent", "none", "auto"]);
  const CHANNELS = /^[\d.]+(deg|turn|rad|grad)?[\s,]+[\d.]+%?[\s,]+[\d.]+%?(\s*[/,]\s*[\d.]+%?)?$/;

  const WEIGHT_WORDS = { 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black" };
  const weightOf = v => {
    v = String(v).trim().toLowerCase();
    if (v === "normal") return 400;
    if (v === "bold") return 700;
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 && n <= 1000 ? Math.round(n) : null;
  };

  // The font files behind the element's font family: [family, [[from, to], …]],
  // or null for a system font (any weight is drawn).
  function faces(cs) {
    const fams = cs.fontFamily.split(",").map(f => f.trim().replace(/^["']|["']$/g, "").toLowerCase());
    const by = new Map();
    try {
      for (const f of document.fonts) {
        const fam = String(f.family).replace(/^["']|["']$/g, "").toLowerCase();
        const parts = String(f.weight || "400").split(/\s+/).map(weightOf).filter(Boolean);
        if (!parts.length) continue;
        if (!by.has(fam)) by.set(fam, []);
        by.get(fam).push([Math.min(...parts), Math.max(...parts)]);
      }
    } catch {}
    for (const f of fams) if (by.has(f)) return { family: f, ranges: by.get(f) };
    return null;
  }

  const SIZE_NAME = /^--(text|font-size|fontsize|fs|type|typography|step)-|font-?size|-fs-|text-size|typescale.*-size$/i;
  const NOT_SIZE = /line-height|leading|letter|tracking|weight|shadow|family|color|decoration|opacity|align|transform/i;
  // The plain class first (".text-xl"), then the token, then the special
  // forms (".text-xl/6", ".text-[20px]", ".text-sm!").
  const plain = c => !/[/[\]!:]/.test(c);
  const special = list => list.filter(c => !plain(c)).sort((a, b) => a.includes("/") - b.includes("/"));
  // One class (what goes on the element) and up to two tokens (what goes in CSS).
  const names = e => [[...e.classes.filter(plain), ...special(e.classes)][0], ...e.tokens.slice(0, 2)].filter(Boolean).join(", ");
  // The name of the value an element has now: the class that gives it, if the
  // element (or what it sits in) carries one; else the tokens that equal it.
  // Never a class it doesn't carry: the agent would look for it in the code.
  const nameOn = (el, e, up = 4) => {
    if (!e) return "";
    for (let n = el, i = 0; n && n.nodeType === 1 && i < up; n = n.parentElement, i++) {
      const c = e.classes.find(c => n.classList.contains(c.slice(1)));
      if (c) return c;
    }
    return e.tokens.slice(0, 2).join(", ");
  };

  // What the text on the page uses now: the fallback when the CSS says little
  // (styles written inline, or stylesheets that can't be read).
  let usage = null;
  let usageAt = 0;
  function pageUsage() {
    if (usage && Date.now() - usageAt < 3000) return usage;
    const sizes = new Set();
    const colors = new Set();
    const weights = new Set();
    const seen = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = 0; n < 2500 && w.nextNode(); ) {
      const e = w.currentNode.parentElement;
      // Not what was changed by hand: that is no sign of what the project uses.
      if (!e || seen.has(e) || !w.currentNode.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName)) continue;
      seen.add(e);
      // …nor what sits inside it, which takes the hand-set value over.
      let ours = false;
      if (base.size) for (let x = e; x && !ours; x = x.parentElement) ours = base.has(x);
      if (ours) continue;
      n++;
      const cs = getComputedStyle(e);
      sizes.add(Math.round(parseFloat(cs.fontSize) * 100) / 100);
      weights.add(weightOf(cs.fontWeight));
      const c = rgba(cs.color);
      if (c) colors.add(c.join());
    }
    // …but what those elements had before counts.
    for (const b of base.values()) {
      const st = b.styles;
      if (st["font-size"]) sizes.add(Math.round(parseFloat(st["font-size"].computed) * 100) / 100);
      if (st["font-weight"]) weights.add(weightOf(st["font-weight"].computed));
      const c = st.color ? rgba(st.color.computed) : null;
      if (c) colors.add(c.join());
    }
    usage = { sizes, colors, weights };
    usageAt = Date.now();
    return usage;
  }

  // A value set by hand counts as it is, also while the page still animates
  // towards it (a "transition: color .3s" would report a colour in between).
  function now(el, prop, cs) {
    const b = base.get(el);
    const v = b && b.styles[prop] && el.style.getPropertyPriority(prop) === "important" ? el.style.getPropertyValue(prop) : "";
    return v || cs.getPropertyValue(prop);
  }

  const hsl = c => {
    const [r, g, b] = c.map(v => v / 255);
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    const d = mx - mn;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  };
  // Greys first, dark to light; then by hue.
  const order = e => {
    const [h, s, l] = hsl(e.c);
    return s < 0.12 ? [0, 0, l] : [1, Math.round(h / 20), l];
  };
  const sortC = (a, b) => {
    const x = order(a);
    const y = order(b);
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };
  // The project's colours as swatches for one use (text, fill, border):
  // "primary" are the ones its CSS gives to that use, "other" the rest of its
  // colour tokens. declared: what rules set for that use; usedVars: the tokens
  // those rules read; usage: the colours the page's text has now (text only).
  function palette(el, cs, declared, usedVars, curCss, usage, hadCss) {
    const sc = scan();
    const scheme = cs.colorScheme && cs.colorScheme !== "normal" ? cs.colorScheme : "";
    const colors = new Map();
    const color = (css, cls, token, primary) => {
      const c = rgba(css, scheme);
      if (!c || c[3] === 0) return;
      const key = c.join();
      let e = colors.get(key);
      if (!e) colors.set(key, (e = { key, c, css: cssOf(c), hex: hex(c), classes: [], tokens: [], primary: false }));
      if (cls && !e.classes.includes(cls)) e.classes.push(cls);
      if (token && !e.tokens.includes(token)) e.tokens.push(token);
      if (primary) e.primary = true;
    };
    let seen = 0;
    for (const name of sc.vars) {
      if (++seen > 2500) break;
      const v = cs.getPropertyValue(name).trim();
      if (!v || v.length > 120) continue;
      if (CHANNELS.test(v)) {
        const fn = sc.wraps.get(name) || (v.includes("%") ? "hsl" : "");
        if (fn) color(`${fn}(${v})`, "", `${fn}(var(${name}))`, usedVars.has(name));
      } else if (!COLOR_WORDS.has(v.toLowerCase()) && /^(#|[a-z-]+\(|[a-z]+$)/i.test(v) && CSS.supports("color", v)) color(v, "", `var(${name})`, usedVars.has(name));
    }
    for (const [value, e] of declared) {
      // Tailwind 3 writes "rgb(71 85 105 / var(--tw-text-opacity))".
      let v = value.replace(/\s*\/\s*var\(--tw-[\w-]+(\s*,[^)]*)?\)/g, "");
      if (v.includes("var(")) {
        v = subVars(v, cs);
        if (!v) continue;
      }
      if (COLOR_WORDS.has(v.toLowerCase())) continue;
      if (e.names.size) for (const n of e.names.keys()) color(v, n, "", true);
      else color(v, "", "", true);
    }
    let fromPage = false;
    if (usage && [...colors.values()].filter(e => e.primary).length < 4) {
      for (const c of usage) color(`rgba(${c})`, "", "", true), (fromPage = true);
    }
    const cur = rgba(curCss, scheme);
    const curKey = cur ? cur.join() : "";
    if (cur && !colors.has(curKey)) color(curCss, "", "", true);
    const hadC = hadCss ? rgba(hadCss, scheme) : null;
    if (hadC && !colors.has(hadC.join())) color(hadCss, "", "", true);
    const all = [...colors.values()].map(e => ({ ...e, names: names(e), cur: e.key === curKey, used: !!usage && usage.has(e.key) }));
    return { all, primary: all.filter(e => e.primary).sort(sortC).slice(0, 48), other: all.filter(e => !e.primary).sort(sortC).slice(0, 96), cur, none: !cur || cur[3] === 0, fromPage };
  }

  // The line-height class the element (or what it sits in) carries; no token:
  // one that happens to hold the same number says nothing about this text.
  const carriedLead = (el, e) => {
    if (!e) return "";
    for (let n = el, i = 0; n && n.nodeType === 1 && i < 4; n = n.parentElement, i++) {
      const c = e.classes.find(c => n.classList.contains(c.slice(1)));
      if (c) return c;
    }
    return "";
  };
  // What the project offers for this element, and what it has now.
  function options(el) {
    const sc = scan();
    const cs = getComputedStyle(el);

    // Font sizes: tokens that hold a size, and every font-size a rule sets.
    const sizes = new Map();
    // The line height that goes with a size is the one its best name has.
    const size = (px, cls, token, lh) => {
      let e = sizes.get(px);
      if (!e) sizes.set(px, (e = { px, classes: [], tokens: [], lh: "", rank: 9 }));
      if (cls && !e.classes.includes(cls)) e.classes.push(cls);
      if (token && !e.tokens.includes(token)) e.tokens.push(token);
      const rank = cls ? (plain(cls) ? 0 : cls.includes("/") ? 3 : 2) : token ? 1 : 4;
      if (rank < e.rank) {
        e.rank = rank;
        e.lh = lh || "";
      }
    };
    for (const name of sc.vars) {
      if (!SIZE_NAME.test(name) || NOT_SIZE.test(name)) continue;
      const px = sizePx(`var(${name})`, cs);
      if (px == null) continue;
      // Tailwind 4 keeps a size's line height next to it.
      const lh = cs.getPropertyValue(name + "--line-height").trim();
      size(px, "", name, lh ? linePx(lh, px, cs) : "");
    }
    for (const [value, e] of sc.sizes) {
      const px = sizePx(value, cs);
      if (px == null) continue;
      if (e.names.size) for (const [n, lh] of e.names) size(px, n, "", lh ? linePx(lh, px, cs) : "");
      // Without a name, only a plain length: "clamp(…)" or "4vw" is a different size in every window.
      else if (/^[\d.]+(px|rem|pt)$/i.test(value)) size(px, "", "", "");
    }
    const curSize = Math.round(parseFloat(now(el, "font-size", cs)) * 100) / 100;
    let fromPage = false;
    if (sizes.size < 5) {
      for (const px of pageUsage().sizes) if (px >= 6 && !sizes.has(px)) size(px, "", "", ""), (fromPage = true);
    }
    if (!sizes.has(curSize)) size(curSize, "", "", "");
    // What it had before its changes stays on offer: the chips keep their
    // places, and there is a way back.
    const had = prop => {
      const b = base.get(el);
      return b && b.styles[prop] ? b.styles[prop].computed : "";
    };
    const hadSize = Math.round(parseFloat(had("font-size")) * 100) / 100;
    if (hadSize && !sizes.has(hadSize)) size(hadSize, "", "", "");
    const sizeList = [...sizes.values()].sort((a, b) => a.px - b.px).map(e => ({ ...e, names: names(e), cur: e.px === curSize, used: pageUsage().sizes.has(e.px) }));

    // Line heights: the ones classes and tokens name. A plain number is a
    // share of the font size ("1.5"); the chips are in the order they come
    // out at this element's size.
    const leads = new Map();
    const lead = (value, cls, token) => {
      const a = parseFloat(linePx(value, 16, cs));
      const b = parseFloat(linePx(value, 32, cs));
      if (!a || !b) return;
      const ratio = Math.abs(b - 2 * a) < 0.03 ? Math.round((a / 16) * 1000) / 1000 : 0;
      // "calc(1em + 8px)": no share of the size, and not the same at every size.
      const px = Math.round((ratio ? ratio * curSize : Math.abs(b - a) < 0.03 ? a : parseFloat(linePx(value, curSize, cs)) || a) * 100) / 100;
      let e = leads.get(px);
      if (!e) leads.set(px, (e = { px, ratio: 0, css: px + "px", classes: [], tokens: [] }));
      if (ratio && !e.ratio) {
        e.ratio = ratio;
        e.css = String(ratio);
      }
      if (cls && !e.classes.includes(cls)) e.classes.push(cls);
      if (token && !e.tokens.includes(token)) e.tokens.push(token);
    };
    for (const name of sc.vars) {
      // Not "--text-xl--line-height": that one belongs to its size.
      if (!/(^--|[-_])(leading|line-?height|lh)([-_]|$)/i.test(name) || name.slice(2).includes("--")) continue;
      // Nor "--h1-line-height": the line height of one kind of text, not a step for any.
      if (/(^--|[-_])(h[1-6]|heading|title|display|body|caption|button|label|input|code)([-_]|$)/i.test(name)) continue;
      lead(`var(${name})`, "", name);
    }
    for (const [value, e] of sc.leads) for (const n of e.names.keys()) lead(value, n, "");
    // A project that names few gets the plain numbers its rules use.
    if (leads.size < 3) for (const value of sc.leads.keys()) if (/^[\d.]+$/.test(value) && +value >= 0.8 && +value <= 3) lead(value, "", "");
    const leadPx = v => {
      v = String(v).trim();
      const n = /^[\d.]+$/.test(v) ? parseFloat(v) * curSize : /px$/.test(v) ? parseFloat(v) : 0;
      return Math.round(n * 100) / 100;
    };
    const curLead = leadPx(now(el, "line-height", cs));
    for (const px of [curLead, leadPx(had("line-height"))]) if (px && ![...leads.keys()].some(k => Math.abs(k - px) < 0.06)) leads.set(px, { px, ratio: 0, css: px + "px", classes: [], tokens: [] });
    const short = n => String(Math.round(n * 1000) / 1000);
    const leadList = [...leads.values()]
      .sort((a, b) => a.px - b.px)
      .map(e => ({ ...e, names: names(e), label: e.ratio ? short(e.ratio) : e.classes.length || e.tokens.length ? short(e.px) + "px" : short(Math.round((e.px / curSize) * 100) / 100), cur: !!curLead && Math.abs(e.px - curLead) < 0.06 }));

    // Font weights: the ones the font files have, and the ones the CSS uses.
    const weights = new Map();
    const weight = (w, cls, token) => {
      let e = weights.get(w);
      if (!e) weights.set(w, (e = { w, classes: [], tokens: [] }));
      if (cls && !e.classes.includes(cls)) e.classes.push(cls);
      if (token && !e.tokens.includes(token)) e.tokens.push(token);
    };
    for (const name of sc.vars) {
      if (!/weight/i.test(name)) continue;
      const w = weightOf(cs.getPropertyValue(name));
      if (w) weight(w, "", name);
    }
    for (const [value, e] of sc.weights) {
      const w = weightOf(value.includes("var(") ? subVars(value, cs) || "" : value);
      if (!w) continue;
      if (e.names.size) for (const n of e.names.keys()) weight(w, n, "");
      else weight(w, "", "");
    }
    const f = faces(cs);
    const real = w => !f || f.ranges.some(r => w >= r[0] && w <= r[1]);
    if (f) for (let w = 100; w <= 900; w += 100) if (real(w)) weight(w, "", "");
    if (weights.size < 2) for (const w of [400, 500, 600, 700]) weight(w, "", "");
    const curWeight = weightOf(now(el, "font-weight", cs)) || 400;
    if (!weights.has(curWeight)) weight(curWeight, "", "");
    const hadWeight = weightOf(had("font-weight"));
    if (hadWeight && !weights.has(hadWeight)) weight(hadWeight, "", "");
    const weightList = [...weights.values()].sort((a, b) => a.w - b.w).map(e => ({ ...e, names: names(e), word: WEIGHT_WORDS[e.w] || "", real: real(e.w), cur: e.w === curWeight, used: pageUsage().weights.has(e.w) }));

    // Colours: colour tokens, and every colour a rule gives to text.
    const pal = palette(el, cs, sc.colors, sc.textVars, now(el, "color", cs), pageUsage().colors, had("color"));
    if (pal.fromPage) fromPage = true;
    const all = pal.all;
    const textColors = pal.primary;
    const otherColors = pal.other;
    const cur = pal.cur;
    const curCss = now(el, "color", cs);

    // The names of what the element has now, for "before → after".
    const was = { "font-size": nameOn(el, sizeList.find(e => e.cur)), "font-weight": nameOn(el, weightList.find(e => e.cur)), color: nameOn(el, all.find(e => e.cur)), "line-height": carriedLead(el, leadList.find(e => e.cur)) };
    return { leads: leadList, lead: curLead ? `${short(curLead)}px · ${short(Math.round((curLead / curSize) * 100) / 100)} × the size` : "normal", sizes: sizeList, weights: weightList, textColors, otherColors, font: f ? f.family : "", unread: sc.unread, fromPage, size: curSize, weight: curWeight, color: cur ? hex(cur) : curCss, was };
  }

  // Spacing, fill, border and corners: what the project offers for this
  // element, and what it has now.
  const SPACE_NAME = /^--(spacing|space|gap|gutter)(-|$)|[-_](spacing|space|gap|gutter)([-_]|$)/i;
  const RADIUS_NAME = /radius|rounded/i;
  const STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32];
  function boxOptions(el) {
    const sc = scan();
    const cs = getComputedStyle(el);
    const rtl = cs.direction === "rtl";
    const phys = side => (side === "s" ? (rtl ? "r" : "l") : side === "e" ? (rtl ? "l" : "r") : side);
    const keyOf = sides => sides.split(",").map(phys).sort().join("");
    // css: the amount is in the project's CSS (not just what this element has).
    const slot = (map, px, css) => {
      let e = map.get(px);
      if (!e) map.set(px, (e = { px, cls: {}, tokens: [], css: false }));
      if (css) e.css = true;
      return e;
    };
    const scale = new Map();
    const radii = new Map();
    const widths = new Map();
    const odd = n => /[!\[\]\/:]/.test(n);
    // "9999px", "50rem", "calc(infinity * 1px)": all of them mean fully round.
    const FULL = 9999;
    const round = (fam, px) => (fam === "radius" && px >= 500 ? FULL : px);
    for (const r of sc.box) {
      let px = lenPx(r.value, cs);
      if (px == null) continue;
      px = round(r.fam, px);
      const e = slot(r.fam === "radius" ? radii : r.fam === "bwidth" ? widths : scale, px, true);
      if (!r.name) continue;
      const o = e.cls[r.fam] || (e.cls[r.fam] = {});
      const k = keyOf(r.sides);
      // ".p-0" rather than ".p-0!" or ".p-[0px]".
      if (!o[k] || (odd(o[k]) && !odd(r.name))) o[k] = r.name;
    }
    for (const name of sc.vars) {
      const sp = SPACE_NAME.test(name) && !/letter|word|line|font/i.test(name);
      const ra = !sp && RADIUS_NAME.test(name);
      if (!sp && !ra) continue;
      let px = lenPx(`var(${name})`, cs);
      if (px == null) continue;
      if (ra) px = round("radius", px);
      const e = slot(sp ? scale : radii, px, true);
      if (e.tokens.length < 3) e.tokens.push(name);
    }
    // Tailwind 4: every spacing step is a multiple of one token.
    const unit = sc.vars.has("--spacing") && sc.spacingCalc ? lenPx("var(--spacing)", cs) : null;
    if (unit && unit >= 1 && unit <= 16) {
      slot(scale, 0);
      for (const n of STEPS) {
        const e = slot(scale, Math.round(unit * n * 100) / 100, true);
        if (e.tokens.length < 3) e.tokens.push(`--spacing × ${n}`);
      }
    }
    const box = el.getBoundingClientRect();
    const num = prop => {
      const v = now(el, prop, cs);
      // "50%" corners: half of the shorter side.
      const n = /%/.test(v) ? (parseFloat(v) / 100) * Math.min(box.width, box.height) : parseFloat(v);
      return Math.round((n || 0) * 100) / 100;
    };
    const mapOf = f => (f === "radius" ? radii : f === "bwidth" ? widths : scale);
    // What the element has, and what it had before its changes: those stay
    // on offer, so the chips keep their places and there is a way back.
    const b0 = base.get(el);
    const had = prop => (b0 && b0.styles[prop] ? b0.styles[prop].computed : "");
    const mine = {};
    const cur = {};
    for (const f in SIDES) {
      cur[f] = {};
      mine[f] = new Set();
      for (const side in SIDES[f]) {
        const prop = SIDES[f][side];
        // "margin: 0 auto": auto, not the pixels it comes to. (A margin set
        // by hand here is a length again.)
        const hand = el.style.getPropertyPriority(prop) === "important" && el.style.getPropertyValue(prop);
        if (!hand && isAuto(el, prop)) {
          cur[f][side] = "auto";
          continue;
        }
        cur[f][side] = round(f, num(prop));
        mine[f].add(cur[f][side]);
        const v = had(prop);
        if (v && v !== "auto" && !/%/.test(v)) mine[f].add(round(f, Math.round((parseFloat(v) || 0) * 100) / 100));
      }
      for (const px of mine[f]) slot(mapOf(f), px);
    }
    slot(scale, 0, true);
    slot(radii, 0, true);
    slot(widths, 0, true);
    if (widths.size < 3) for (const w of [1, 2]) slot(widths, w, true);
    // A one-off like ".p-[7px]" is an amount the project uses, not a step of its scale.
    const named = e => e.tokens.length > 0 || Object.values(e.cls).some(o => Object.values(o).some(n => !odd(n)));
    const sorted = map => [...map.values()].sort((a, b) => a.px - b.px);
    // A project with a named scale gets that scale; one without gets the
    // amounts its CSS uses. What another kind of spacing of this element has
    // is not on the list (its margin under Padding), nor a minus for padding.
    let steps = sorted(scale).filter(e => e.css && e.px >= 0 && e.px <= 400);
    if (steps.filter(named).length >= 4) steps = steps.filter(e => named(e) || e.px === 0);
    else if (steps.length > 32) steps = steps.filter(e => named(e) || Number.isInteger(e.px)).slice(0, 40);
    const keep = new Set(steps);
    const spacing = {};
    for (const f of ["padding", "margin", "gap"]) spacing[f] = sorted(scale).filter(e => keep.has(e) || (mine[f].has(e.px) && (e.px >= 0 || f === "margin")));
    // Corners and widths the element has, or that the CSS has.
    for (const f of ["radius", "bwidth"]) for (const e of [...mapOf(f).values()]) if (!e.css && !mine[f].has(e.px)) mapOf(f).delete(e.px);
    const ALL4 = "blrt";
    const CORNERS = "blbrtltr";
    const one = (e, f, key) => [e.cls[f] && e.cls[f][key], ...e.tokens.slice(0, 2)].filter(Boolean).join(", ");
    const radiiList = sorted(radii).map(e => ({ ...e, label: e.px >= FULL ? "full" : String(e.px), names: one(e, "radius", CORNERS) }));
    const widthList = sorted(widths).filter(e => e.px <= 32).map(e => ({ ...e, names: one(e, "bwidth", ALL4) }));
    const bg = palette(el, cs, sc.bgs, sc.bgVars, now(el, "background-color", cs), null, had("background-color"));
    const border = palette(el, cs, sc.bcolors, sc.borderVars, now(el, "border-top-color", cs), null, had("border-top-color"));

    // The names of what the element has now: a class it carries that sets
    // that side, else a token of the same size.
    const carried = name => el.classList.contains(name.slice(1));
    const was = {};
    for (const f in SIDES) {
      const map = f === "radius" ? radii : f === "bwidth" ? widths : scale;
      for (const side in SIDES[f]) {
        const e = map.get(cur[f][side]);
        const own = e && e.cls[f] ? Object.entries(e.cls[f]).filter(([k]) => (f === "radius" ? k === CORNERS : k.includes(side))).map(x => x[1]) : [];
        was[SIDES[f][side]] = own.find(carried) || (e && cur[f][side] ? e.tokens.filter(t => !t.includes("×"))[0] || "" : "");
      }
    }
    was["background-color"] = nameOn(el, bg.all.find(e => e.cur), 1);
    for (const p of BCOLORS) was[p] = nameOn(el, border.all.find(e => e.cur), 1);
    return { spacing, radii: radiiList, widths: widthList, cur, flex: /flex|grid/.test(cs.display), bstyle: cs.borderTopStyle, bg, border, was, sides: SIDES };
  }
  // The project's name for a spacing value on these sides ("lr" of "padding"):
  // the class for exactly that, else a token, else a class that has the same
  // size for other sides ("like .p-4": the step is the same).
  function spaceName(e, fam, key) {
    if (!e) return "";
    const own = e.cls[fam] || {};
    if (own[key]) return [own[key], e.tokens[0]].filter(Boolean).join(", ");
    if (e.tokens.length) return e.tokens.slice(0, 2).join(", ");
    const plainName = n => !/[!\[\]\/:]/.test(n);
    const near = Object.values(own).find(plainName) || Object.values(e.cls).flatMap(o => Object.values(o)).find(plainName);
    return near ? `like ${near}` : "";
  }
  // Alignment, wrapping and cutting text short: what the element has, and
  // the project's class for each choice.
  const truncFrom = get => {
    const hidden = /hidden|clip/.test(get("overflow-x"));
    const clamp = String(get("-webkit-line-clamp")).trim();
    // (Chrome gives the display of such a box as "flow-root".)
    if (hidden && /^\d+$/.test(clamp) && /box|flow-root/.test(get("display"))) return clamp;
    if (hidden && String(get("text-overflow")).trim() === "ellipsis" && String(get("text-wrap-mode")).trim() === "nowrap") return "one";
    return "off";
  };
  const wrapFrom = get => {
    const style = String(get("text-wrap-style")).trim();
    return String(get("text-wrap-mode")).trim() === "nowrap" ? "nowrap" : style === "balance" || style === "pretty" ? style : "wrap";
  };
  // As the code has it (before anything set by hand), and as it is now.
  const hadOf = (el, cs) => {
    const b = base.get(el);
    return p => (b && b.styles[p] ? b.styles[p].computed : cs.getPropertyValue(p));
  };
  const truncBase = (el, cs) => truncFrom(hadOf(el, cs));
  const firstName = e => (e ? [...e.names.keys()].sort((a, b) => plain(b) - plain(a))[0] || "" : "");
  // The class among these that the element (or what it sits in) carries.
  const carriedOf = (el, e, up) => {
    if (!e) return "";
    for (let n = el, i = 0; n && n.nodeType === 1 && i < up; n = n.parentElement, i++) for (const c of e.names.keys()) if (n.classList.contains(c.slice(1))) return c;
    return "";
  };
  // How an element wraps and where its text is cut, now.
  function paraState(el) {
    const cs = getComputedStyle(el);
    const get = p => cs.getPropertyValue(p);
    return { wrap: wrapFrom(get), trunc: truncFrom(get) };
  }
  function paraOptions(el) {
    const sc = scan();
    const cs = getComputedStyle(el);
    const rtl = cs.direction === "rtl";
    // Start and end, whichever side that is here; a project that only has
    // ".text-right" gets that as the name for its side.
    const side = v => (v === "start" ? (rtl ? "right" : "left") : v === "end" ? (rtl ? "left" : "right") : v);
    const logical = v => {
      v = String(v).replace(/^-webkit-/, "");
      return v === "left" ? (rtl ? "end" : "start") : v === "right" ? (rtl ? "start" : "end") : v;
    };
    const raw = now(el, "text-align", cs).trim();
    const align = logical(raw);
    const aligns = ["start", "center", "end", "justify"].map(id => {
      const own = sc.aligns.get(id);
      const phys = sc.aligns.get(side(id));
      const useSide = !firstName(own) && !!firstName(phys);
      return { id, value: useSide ? side(id) : id, names: firstName(own) || firstName(phys), cur: id === align };
    });
    const { wrap, trunc } = paraState(el);
    const wraps = ["wrap", "nowrap", "balance", "pretty"].map(id => ({ id, names: firstName(sc.wrapNames.get(id)), cur: id === wrap }));
    const ids = ["off", "one", "2", "3", "4"];
    // (Not ".line-clamp-1": "1 line" is here already.)
    for (const k of sc.truncs.keys()) if (/^\d+$/.test(k) && +k > 1 && +k <= 10 && firstName(sc.truncs.get(k)) && !ids.includes(k)) ids.push(k);
    // What it has now and what the code has: always a way back.
    for (const k of [trunc, truncBase(el, cs)]) if (!ids.includes(k)) ids.push(k);
    const truncs = ["off", "one", ...ids.slice(2).sort((a, b) => a - b)].map(id => ({ id, names: firstName(sc.truncs.get(id)), cur: id === trunc }));
    // The "…" shows only when there is more text than room.
    const wide = el.scrollWidth <= el.clientWidth;
    const fits = trunc === "off" ? true : trunc === "one" ? wide : el.scrollHeight <= el.clientHeight + 1 && (wrap !== "nowrap" || wide);
    // Inline text (a span, a link) has no box of its own to align or cut in.
    let block = null;
    if (cs.display === "inline") for (block = el.parentElement; block && /^(inline|contents)$/.test(getComputedStyle(block).display); ) block = block.parentElement;
    const was = { "text-align": carriedOf(el, sc.aligns.get(raw) || sc.aligns.get(align), 4) };
    return { aligns, align, wraps, wrap, truncs, trunc, fits, block, rtl, was };
  }
  // The styles for cutting an element's text short ("off", "one" line, or a
  // number of lines): back to what the code has when that is what is asked.
  // → [styles, names]; for each element its own, as what it takes depends on
  // what the element has.
  function truncMap(el, id) {
    const cs = getComputedStyle(el);
    const had = hadOf(el, cs);
    const B = truncFrom(had);
    const cur = truncFrom(p => cs.getPropertyValue(p));
    const lines = v => /^\d+$/.test(v);
    let map;
    if (id === B) map = Object.fromEntries(CUT.map(p => [p, null]));
    else if (id === "off") map = { "overflow-x": "visible", "overflow-y": "visible", "text-overflow": "clip", display: lines(B) ? "block" : null, "-webkit-box-orient": null, "-webkit-line-clamp": lines(B) ? "none" : null };
    else if (id === "one") map = { "overflow-x": "hidden", "overflow-y": "hidden", "text-overflow": "ellipsis", display: lines(B) ? "block" : null, "-webkit-box-orient": null, "-webkit-line-clamp": lines(B) ? "none" : null };
    else map = { "overflow-x": "hidden", "overflow-y": "hidden", "text-overflow": null, display: "-webkit-box", "-webkit-box-orient": "vertical", "-webkit-line-clamp": id };
    // Wrapping only where the cut needs it: one line doesn't wrap, several
    // lines do. A way of wrapping chosen by hand stays otherwise; one that an
    // earlier cut brought ("cut") goes with it.
    const nowrap = String(had("text-wrap-mode")).trim() === "nowrap";
    const mine = byHand(el, "text-wrap-mode") === "cut";
    let mode;
    if (id === "one") mode = nowrap ? null : "nowrap";
    else if (id === B) mode = mine || cur === "one" ? null : undefined;
    else if (id !== "off") mode = nowrap ? "wrap" : null;
    else if (B === "one") mode = "wrap";
    else if (mine || cur === "one") mode = null;
    if (mode !== undefined) map["text-wrap-mode"] = mode;
    return [map, mode !== undefined ? { "text-wrap-mode": "cut" } : {}];
  }
  // The styles for a way of wrapping. Text cut short on one line can't wrap,
  // and text that doesn't wrap has no second line to be cut at: the cut
  // follows.
  function wrapMap(el, id) {
    const cs = getComputedStyle(el);
    const had = hadOf(el, cs);
    const val = (p, v) => (String(had(p)).trim() === v ? null : v);
    const cur = truncFrom(p => cs.getPropertyValue(p));
    const B = truncFrom(had);
    let map = {};
    if (id !== "nowrap" && cur === "one") map = truncMap(el, B === "one" ? "off" : B)[0];
    else if (id === "nowrap" && /^\d+$/.test(cur)) map = truncMap(el, "one")[0];
    map = { ...map, "text-wrap-mode": val("text-wrap-mode", id === "nowrap" ? "nowrap" : "wrap") };
    if (id !== "nowrap") map["text-wrap-style"] = val("text-wrap-style", id === "wrap" ? "auto" : id);
    return [map, { "text-wrap-mode": "wrap" }];
  }
  const TYPE = new Set(["font-size", "font-weight", "color", "line-height"]);
  const PARA = new Set(["text-align", ...CUT, ...WRAP]);
  function wasOf(el, props) {
    const out = {};
    try {
      if (props.some(p => TYPE.has(p))) Object.assign(out, options(el).was);
      if (props.some(p => !TYPE.has(p) && !PARA.has(p))) Object.assign(out, boxOptions(el).was);
      if (props.some(p => PARA.has(p))) Object.assign(out, paraOptions(el).was);
    } catch {}
    return out;
  }

  // ---------- the recorder ----------
  // base: what each touched element was before its first change.
  // hist: the changes in order; ptr: how many of them are applied.
  const base = new Map();
  let hist = [];
  let ptr = 0;
  let before = false;
  let onChange = null;
  // While several changes are made in one go, the toolbar is told once, at the end.
  let hold = 0;
  const changed = () => !hold && onChange && onChange();

  const collapse = s => String(s).replace(/\s+/g, " ").trim();
  // The text nodes of an element itself (not of its children) that hold words.
  const textNodes = el => [...el.childNodes].filter(n => n.nodeType === 3 && n.data.trim());

  function entry(el) {
    let b = base.get(el);
    if (!b) base.set(el, (b = { styles: {}, texts: new Map(), bare: !el.hasAttribute("style"), attr0: el.getAttribute("style") }));
    return b;
  }
  // No style="" left behind on an element that had none. Chrome writes the
  // attribute from the styles lazily: read it first, or removing it does
  // nothing and an empty one appears later.
  function dropStyleAttr(el) {
    if (el.style.length) return;
    el.getAttribute("style");
    el.removeAttribute("style");
  }
  function apply(op, dir) {
    const v = dir > 0 ? op.to : op.from;
    if (op.kind === "move") {
      put(op.el, v);
    } else if (op.kind === "style") {
      const b = base.get(op.el);
      if (v[0] === "" && b && b.attr0 && b.attr0.includes("var(") && b.styles[op.prop] && !b.styles[op.prop].inline) {
        // style="padding: var(--p)": its sides read as empty, and removing one
        // would take the padding away. The style as it was, then what is
        // still changed by hand on top.
        const el = op.el;
        const keep = Object.keys(b.styles)
          .filter(p => p !== op.prop)
          .map(p => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)])
          .filter(([p, val, prio]) => val && (val !== b.styles[p].inline || prio !== b.styles[p].prio));
        el.setAttribute("style", b.attr0);
        for (const [p, val, prio] of keep) el.style.setProperty(p, val, prio);
      } else if (v[0] === "") {
        op.el.style.removeProperty(op.prop);
        if (b && b.bare) dropStyleAttr(op.el);
      } else op.el.style.setProperty(op.prop, v[0], v[1]);
    } else op.node.data = v;
  }
  const same = (a, b) => (Array.isArray(a) ? a[0] === b[0] && a[1] === b[1] : a === b);
  const differs = o => (o.kind === "move" ? o.from.parent !== o.to.parent || o.from.next !== o.to.next : !same(o.from, o.to));
  function commit(key, ops) {
    ops = ops.filter(differs);
    if (!ops.length) return changed();
    hist.length = ptr;
    const last = hist[hist.length - 1];
    // Typing, or stepping through sizes, is one step to undo.
    if (key && last && last.key === key && Date.now() - last.t < 1500 && last.ops.length === ops.length && last.ops.every((o, i) => o.el === ops[i].el && o.prop === ops[i].prop && o.node === ops[i].node)) {
      last.ops.forEach((o, i) => {
        o.to = ops[i].to;
        o.names = ops[i].names;
      });
      last.t = Date.now();
      // Earlier, then Later: back where it started, and no step is left.
      if (last.ops.every(o => !differs(o))) hist.pop();
    } else hist.push({ key, t: Date.now(), ops });
    ptr = hist.length;
    changed();
  }
  // map: { property: value }; a null value puts back what the element had.
  // named: { property: "the class or token this value has in the project" }.
  // A look at a value before choosing it (the pointer is over its chip): on
  // the page only, not in the record.
  let peek = null;
  function preview(els, map) {
    endPreview();
    if (before || !map) return;
    peek = [];
    const each = map;
    for (const el of Array.isArray(els) ? els : [els]) {
      if (!el || !el.style || !el.isConnected) continue;
      if (typeof each === "function") map = each(el)[0];
      const b = base.get(el);
      // "transition" too: the look comes and goes at once, so what the element
      // has when it ends is what it had, not a value on its way back.
      const attr = el.getAttribute("style");
      peek.push({ el, bare: attr == null, attr: attr && attr.includes("var(") ? attr : null, was: [...Object.keys(map), "transition"].map(p => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]) });
      el.style.setProperty("transition", "none", "important");
      for (const p in map) {
        if (map[p] != null) el.style.setProperty(p, String(map[p]), "important");
        else if (b && b.styles[p]) b.styles[p].inline ? el.style.setProperty(p, b.styles[p].inline, b.styles[p].prio) : el.style.removeProperty(p);
      }
    }
  }
  function endPreview() {
    if (!peek) return;
    const put = ([p, v, prio], el) => (v ? el.style.setProperty(p, v, prio) : el.style.removeProperty(p));
    // A style written with var() goes back as it was written: its sides
    // can't be put back one by one (see apply).
    for (const { el, was, attr } of peek) attr ? el.setAttribute("style", attr + ";transition:none !important") : was.slice(0, -1).forEach(w => put(w, el));
    // Let the values land while transitions are still off, then give those back.
    for (const { el } of peek) void getComputedStyle(el).opacity;
    for (const { el, bare, was, attr } of peek) {
      if (attr) el.setAttribute("style", attr);
      else put(was[was.length - 1], el);
      if (bare) dropStyleAttr(el);
    }
    peek = null;
  }
  // The computed value as the code has it: "auto" for an auto margin, where
  // getComputedStyle gives the pixels it comes to.
  const isAuto = (el, prop) => {
    if (!/^margin-/.test(prop) || !el.computedStyleMap) return false;
    try {
      const v = el.computedStyleMap().get(prop);
      return !!v && v.value === "auto";
    } catch {
      return false;
    }
  };
  // What a style was last set to by hand goes by (its name); null when it
  // is as the code has it.
  function byHand(el, prop) {
    const b = base.get(el);
    const st = b && b.styles[prop];
    if (!st || (el.style.getPropertyValue(prop) === st.inline && el.style.getPropertyPriority(prop) === st.prio)) return null;
    return nameFor(el, prop);
  }
  // map may be a function: element → [map, named], where the styles depend
  // on what each element has.
  function setStyles(els, map, key, named = {}) {
    endPreview();
    if (before) return;
    const ops = [];
    // Two hundred links of one menu have the same names for what they had.
    const memo = new Map();
    const each = map;
    for (const el of Array.isArray(els) ? els : [els]) {
      if (!el || !el.style || !el.isConnected) continue;
      if (typeof each === "function") [map, named = {}] = each(el);
      const b = entry(el);
      const cs = getComputedStyle(el);
      // All of them first: a new font size changes the computed line height.
      const fresh = Object.keys(map).filter(prop => !b.styles[prop]);
      let was = {};
      if (fresh.length) {
        const up = el.parentElement;
        const k = [el.tagName, el.getAttribute("class") || "", up ? up.getAttribute("class") || "" : "", ...fresh.map(p => p + ":" + cs.getPropertyValue(p))].join("|");
        if (!memo.has(k)) memo.set(k, wasOf(el, fresh));
        was = memo.get(k);
      }
      for (const prop of fresh) b.styles[prop] = { inline: el.style.getPropertyValue(prop), prio: el.style.getPropertyPriority(prop), computed: isAuto(el, prop) ? "auto" : cs.getPropertyValue(prop), names: was[prop] || "" };
      for (const prop in map) {
        const from = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
        const to = map[prop] == null ? [b.styles[prop].inline, b.styles[prop].prio] : [String(map[prop]), "important"];
        const op = { el, kind: "style", prop, from, to, names: named[prop] || "" };
        apply(op, 1);
        // What the browser kept (it rewrites "#fff" as "rgb(255, 255, 255)").
        op.to = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
        ops.push(op);
      }
    }
    commit(key || null, ops);
  }
  // pairs: [[text node, new text], …], one step to undo.
  function setText(el, pairs, key) {
    endPreview();
    if (before) return;
    const b = entry(el);
    const ops = [];
    for (const [node, value] of pairs) {
      if (!node) continue;
      if (!b.texts.has(node)) b.texts.set(node, node.data);
      const op = { el, kind: "text", node, from: node.data, to: String(value) };
      apply(op, 1);
      ops.push(op);
    }
    commit(key || null, ops);
  }
  // ---------- moving an element to another place in the page ----------
  // In the markup, as the agent will do it in the code: among the elements
  // beside it, or into another container. Never with CSS.
  // What can't hold elements, what must sit in a certain parent, and what
  // takes only certain children.
  const VOID = /^(IMG|INPUT|BR|HR|TEXTAREA|VIDEO|AUDIO|CANVAS|IFRAME|EMBED|OBJECT|PICTURE|METER|PROGRESS|SCRIPT|STYLE|TEMPLATE|HEAD|HTML)$/;
  const NEEDS = { LI: /^(UL|OL|MENU)$/, TR: /^(TBODY|THEAD|TFOOT|TABLE)$/, TD: /^TR$/, TH: /^TR$/, TBODY: /^TABLE$/, THEAD: /^TABLE$/, TFOOT: /^TABLE$/, CAPTION: /^TABLE$/, COLGROUP: /^TABLE$/, COL: /^COLGROUP$/, OPTION: /^(SELECT|OPTGROUP|DATALIST)$/, OPTGROUP: /^SELECT$/, DT: /^(DL|DIV)$/, DD: /^(DL|DIV)$/, SUMMARY: /^DETAILS$/, FIGCAPTION: /^FIGURE$/, LEGEND: /^FIELDSET$/ };
  const ONLY = { UL: /^LI$/, OL: /^LI$/, MENU: /^LI$/, TABLE: /^(TBODY|THEAD|TFOOT|TR|CAPTION|COLGROUP)$/, TBODY: /^TR$/, THEAD: /^TR$/, TFOOT: /^TR$/, TR: /^(TD|TH)$/, COLGROUP: /^COL$/, SELECT: /^(OPTION|OPTGROUP)$/, OPTGROUP: /^OPTION$/, DATALIST: /^OPTION$/, DL: /^(DT|DD|DIV)$/ };
  // A paragraph or a heading holds words and what sits in a line of them.
  const TEXTY = /^(P|H[1-6]|SPAN|EM|STRONG|B|I|U|S|SMALL|LABEL|CODE|MARK|SUB|SUP|ABBR|CITE|Q|TIME|BUTTON)$/;
  const BLOCKY = /^(DIV|P|UL|OL|DL|SECTION|ARTICLE|HEADER|FOOTER|NAV|MAIN|ASIDE|H[1-6]|TABLE|FORM|BLOCKQUOTE|PRE|FIGURE|HR|FIELDSET|DETAILS|ADDRESS)$/;
  const inSvg = el => typeof SVGElement !== "undefined" && el instanceof SVGElement;
  function canMove(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected || !el.parentElement) return false;
    // (Nor Sidepick's own toolbar, which sits in the page as an element.)
    if (el === document.body || el === document.documentElement || /^(HEAD|HTML|BODY|SCRIPT|STYLE|LINK|META|TEMPLATE|CB-.*)$/.test(el.tagName)) return false;
    // A piece of a drawing stays in its drawing.
    return !(inSvg(el) && el.ownerSVGElement);
  }
  function canHold(parent, el) {
    if (!parent || parent.nodeType !== 1 || parent === el || el.contains(parent) || !parent.isConnected) return false;
    if (parent === document.documentElement || inSvg(parent) || parent.getRootNode() !== el.getRootNode()) return false;
    const p = parent.tagName;
    const t = el.tagName;
    if (NEEDS[t] && !NEEDS[t].test(p)) return false;
    if (ONLY[p]) return ONLY[p].test(t);
    if (VOID.test(p)) return false;
    // No link in a link, nothing to press in a button, no form in a form.
    if ((/^(A|BUTTON)$/.test(t) || el.querySelector("a, button")) && parent.closest("a, button")) return false;
    if ((t === "FORM" || el.querySelector("form")) && parent.closest("form")) return false;
    return !(TEXTY.test(p) && BLOCKY.test(t));
  }
  // The elements a container had before anything was moved in or out of it:
  // an element's place as the code has it is counted among these.
  const kids0 = new Map();
  const placeOf = el => ({ parent: el.parentNode, next: el.nextSibling, prev: el.previousSibling, first: !el.previousSibling });
  // at: { parent, next, prev, … }: before "next" if that is still there (last,
  // if it had none), else after "prev", else (the element ones) before nextEl
  // or after prevEl, else last.
  function put(el, at) {
    const p = at.parent;
    if (!p || p === el || el.contains(p)) return;
    // The page drew its old container again, with a new one of it inside:
    // this one would stay behind as a second. It goes with its container.
    if (!p.isConnected && el.isConnected) return el.remove();
    const there = n => n && n !== el && n.parentNode === p;
    let next = null;
    if (there(at.next)) next = at.next;
    // It was the last one: it is again, whatever the page has added since.
    else if (at.next === null) next = null;
    else if (there(at.prev)) next = at.prev.nextSibling;
    else if (there(at.nextEl)) next = at.nextEl;
    else if (there(at.prevEl)) next = at.prevEl.nextSibling;
    else if (at.first) next = p.firstChild;
    if (next === el) next = el.nextSibling;
    if (el.parentNode === p && el.nextSibling === next) return;
    try {
      p.insertBefore(el, next);
    } catch {}
  }
  // A page drawn by a framework (React, Vue) keeps its own record of which
  // container each element is in. When it takes away an element that was
  // moved to another container here, or adds one before it, the browser
  // refuses ("not a child of this node") and React then clears the whole
  // page. So while elements are moved, those calls are met halfway, for the
  // moved elements only: taken away from where it is now; added where the
  // moved one was. Everything else goes to the browser untouched.
  let guard = null;
  const strayed = (n, from) => {
    if (!n || n.parentNode === from) return false;
    const b = base.get(n);
    return !!(b && b.home && b.home.parent === from);
  };
  function guardOn() {
    if (guard) return;
    const P = Node.prototype;
    const own = {};
    guard = { removeChild: P.removeChild, insertBefore: P.insertBefore, moveBefore: P.moveBefore, own };
    // Where the moved one was: before the first that came after it and is still there.
    const spot = (parent, ref) => {
      const orig = kids0.get(parent) || [];
      const i = orig.indexOf(ref);
      return (i < 0 ? null : orig.slice(i + 1).find(e => e.parentNode === parent)) || null;
    };
    own.removeChild = P.removeChild = function (child) {
      if (strayed(child, this)) return child.parentNode ? guard.removeChild.call(child.parentNode, child) : child;
      return guard.removeChild.call(this, child);
    };
    own.insertBefore = P.insertBefore = function (node, ref) {
      return guard.insertBefore.call(this, node, strayed(ref, this) ? spot(this, ref) : ref);
    };
    if (guard.moveBefore)
      own.moveBefore = P.moveBefore = function (node, ref) {
        return guard.moveBefore.call(this, node, strayed(ref, this) ? spot(this, ref) : ref);
      };
  }
  function guardOff() {
    if (!guard) return;
    const P = Node.prototype;
    // (Only what is still ours: a page may have put its own on top since.)
    for (const k of ["removeChild", "insertBefore", "moveBefore"]) if (guard.own[k] && P[k] === guard.own[k]) P[k] = guard[k];
    guard = null;
  }
  // Which of the touched elements are away from where the code has them. In
  // another container: that one. In its own: the ones that are out of the
  // order the container had, the untouched ones taken as the fixed points
  // (A dragged past B and B dragged past A again: nothing is moved).
  function movedNow() {
    const out = new Set();
    const own = new Map();
    for (const [el, b] of base) {
      if (!b.home || !el.isConnected) continue;
      if (el.parentNode !== b.home.parent) out.add(el);
      else own.set(b.home.parent, [...(own.get(b.home.parent) || []), el]);
    }
    for (const [parent, touched] of own) {
      const at = new Map((kids0.get(parent) || []).map((e, i) => [e, i]));
      const cur = [...parent.children].filter(e => at.has(e));
      const T = new Set(touched);
      // The heaviest run that is still in the code's order stays; an
      // untouched element outweighs every touched one.
      const w = cur.map(e => (T.has(e) ? 1 : 1e4));
      const best = w.slice();
      const from = cur.map(() => -1);
      let end = -1;
      for (let i = 0; i < cur.length; i++) {
        for (let k = 0; k < i; k++) {
          if (at.get(cur[k]) < at.get(cur[i]) && best[k] + w[i] > best[i]) {
            best[i] = best[k] + w[i];
            from[i] = k;
          }
        }
        if (end < 0 || best[i] > best[end]) end = i;
      }
      const stay = new Set();
      for (let i = end; i >= 0; i = from[i]) stay.add(cur[i]);
      for (const e of touched) if (!stay.has(e)) out.add(e);
    }
    return out;
  }
  // Where the code has an element, in the page as it is now: before the first
  // of the elements that came after it and are still in place, else after
  // the last that came before it.
  function homeSpot(el, moved) {
    const parent = base.get(el).home.parent;
    const orig = kids0.get(parent) || [];
    const i = orig.indexOf(el);
    const inPlace = e => e !== el && e.parentNode === parent && !moved.has(e);
    const next = i < 0 ? null : orig.slice(i + 1).find(inPlace);
    if (next) return { parent, next };
    const prev = i < 0 ? null : orig.slice(0, i).reverse().find(inPlace);
    return prev ? { parent, next: prev.nextSibling } : { parent, next: i === 0 ? parent.firstChild : null };
  }
  // One move, made and written down (not yet a step to undo: see commit).
  function moveOp(el, parent, next) {
    const b = entry(el);
    guardOn();
    for (const p of [el.parentNode, parent]) if (!kids0.has(p)) kids0.set(p, [...p.children]);
    if (!b.home) b.home = { parent: el.parentNode };
    let prev = next ? next.previousSibling : parent.lastChild;
    if (prev === el) prev = el.previousSibling;
    const op = { el, kind: "move", from: placeOf(el), to: { parent, next, prev, first: !prev } };
    apply(op, 1);
    op.to = placeOf(el);
    return op;
  }
  // Moves an element into "parent", before "next" (null: as its last one).
  // Returns whether it moved.
  function moveTo(el, parent, next, key) {
    endPreview();
    if (before || !canMove(el) || !canHold(parent, el)) return false;
    if (next && (next.parentNode !== parent || next === el)) return false;
    if (parent === el.parentNode && (next === el.nextSibling || (next || null) === el.nextElementSibling)) return false;
    commit(key || null, [moveOp(el, parent, next || null)]);
    return true;
  }
  // The steps the panel's buttons take, null for the ones that can't be taken.
  function moveSteps(el) {
    if (!canMove(el)) return null;
    const p = el.parentElement;
    const g = p.parentElement;
    const prev = el.previousElementSibling;
    const next = el.nextElementSibling;
    const out = !!g && p !== document.body && canHold(g, el);
    const kids = [...p.children];
    return {
      parent: p,
      index: kids.indexOf(el) + 1,
      count: kids.length,
      moved: movedNow().has(el),
      earlier: prev ? { parent: p, next: prev, by: prev } : null,
      later: next ? { parent: p, next: next.nextElementSibling, by: next } : null,
      outBefore: out ? { parent: g, next: p } : null,
      outAfter: out ? { parent: g, next: p.nextElementSibling } : null,
    };
  }
  // (The attributes, not e.id: on a form with a field named "id" that is the field.)
  const shortOf = e => {
    const id = e.getAttribute("id");
    const cls = (e.getAttribute("class") || "").trim().split(/\s+/)[0];
    return e.localName + (id ? "#" + id.slice(0, 24) : cls ? "." + cls.slice(0, 24) : "");
  };
  const labelOf = e => {
    const t = collapse(e.innerText || e.textContent || "");
    return shortOf(e) + (t ? ` “${t.length > 26 ? t.slice(0, 25) + "…" : t}”` : "");
  };
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  // "2nd of 3 in div.stats, after div.stat “12k teams”": its place among
  // the elements of its container, and the one it comes after.
  const whereIs = (parent, list, i) => (i < 0 ? `in ${shortOf(parent)}` : list.length < 2 ? `alone in ${shortOf(parent)}` : `${nth(i + 1)} of ${list.length} in ${shortOf(parent)}, ${i ? `after ${labelOf(list[i - 1])}` : `before ${labelOf(list[1])}`}`);
  // Where a dragged element would land with the pointer at (x, y) over "hit":
  // { parent, next, line: { x, y, len, across }, text } — or { same: true }
  // where that is its own place, or null where it can't go.
  function dropAt(el, hit, x, y) {
    if (!canMove(el) || !hit || hit.nodeType !== 1 || /^CB-/.test(hit.tagName)) return null;
    // Inside another element's own (shadow) tree: that element.
    for (let i = 0; i < 10 && hit.getRootNode() !== el.getRootNode() && hit.getRootNode().host; i++) hit = hit.getRootNode().host;
    if (hit === el || el.contains(hit)) return { same: true };
    if (inSvg(hit) && hit.ownerSVGElement) {
      while (hit.ownerSVGElement) hit = hit.ownerSVGElement;
    }
    const rectOf = n => n.getBoundingClientRect();
    const shown = n => {
      if (n === el || /^(SCRIPT|STYLE|TEMPLATE|LINK|META|CB-.*)$/.test(n.tagName)) return false;
      const r = rectOf(n);
      return r.width > 0 && r.height > 0;
    };
    // Something to put it in: a container with elements, or an empty one.
    const holds = n => canHold(n, el) && (n === el.parentElement || [...n.children].some(shown) || !collapse(n.textContent));
    let target = null;
    let ref = null;
    // Over one of its own kind (another card of the row, another link of the
    // menu): beside that one, never into it. An element with no classes has
    // no kind but the ones beside it (every plain div is not like every other).
    const cls = [...el.classList].sort().join(" ");
    const like = n => n !== el && !n.contains(el) && n.tagName === el.tagName && [...n.classList].sort().join(" ") === cls && (cls !== "" || n.parentElement === el.parentElement || /^(LI|TR|TD|TH|OPTION|DT|DD)$/.test(n.tagName));
    for (let n = hit, i = 0; n && n !== document.body && n.nodeType === 1 && i < 5; n = n.parentElement, i++) {
      if (!like(n) || !canHold(n.parentElement, el)) continue;
      ref = n;
      target = n.parentElement;
      break;
    }
    if (!target) {
      const ground = holds(hit);
      if (ground) target = hit;
      else {
        ref = hit;
        target = hit.parentElement;
      }
      // Near the edge of a container is beside it, not in it (its own
      // container aside: it leaves that one by landing somewhere else). On
      // the container's own ground that is a quarter of it; over what it
      // holds, only the very edge, so its first and last place can be reached.
      if (target && target !== document.body && target !== el.parentElement && target.parentElement && canHold(target.parentElement, el)) {
        const r = rectOf(target);
        const zone = ground ? Math.max(6, Math.min(24, Math.min(r.width, r.height) / 4)) : 6;
        if (r.width > 0 && r.height > 0 && (x - r.left < zone || r.right - x < zone || y - r.top < zone || r.bottom - y < zone)) {
          ref = target;
          target = target.parentElement;
        }
      }
    }
    while (target && !canHold(target, el)) {
      ref = target;
      target = target.parentElement;
    }
    if (!target || ref === document.body) return null;
    const kids = [...target.children].filter(k => k === ref || shown(k));
    const mid = r => [r.left + r.width / 2, r.top + r.height / 2];
    if (!ref && kids.length) {
      // On the container's own ground (its padding, a gap): by the nearest element in it.
      let best = Infinity;
      for (const k of kids) {
        const r = rectOf(k);
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        if (dx * dx + dy * dy < best) {
          best = dx * dx + dy * dy;
          ref = k;
        }
      }
    }
    let next = null;
    let line;
    const tr = rectOf(target);
    const cs = getComputedStyle(target);
    if (!ref) {
      // Empty: its first element.
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pt = parseFloat(cs.paddingTop) || 0;
      line = { x: tr.left + pl, y: tr.top + pt + 2, len: Math.max(8, tr.width - pl - (parseFloat(cs.paddingRight) || 0)), across: false };
    } else {
      // (A wrapper that draws no box of its own, "display: contents": by what is in it.)
      let rr = rectOf(ref);
      if (!rr.width && !rr.height) rr = rectOf(ref.contains(hit) ? hit : [...ref.querySelectorAll("*")].find(shown) || ref);
      const i = kids.indexOf(ref);
      const a = kids[i - 1];
      const z = kids[i + 1];
      const [rx, ry] = mid(rr);
      // Side by side or one under the other: as the elements beside it lie.
      const onLine = n => !!n && Math.abs(mid(rectOf(n))[1] - ry) < Math.max(rr.height, rectOf(n).height) / 2;
      const inColumn = n => !!n && Math.abs(mid(rectOf(n))[0] - rx) < Math.max(rr.width, rectOf(n).width) / 2;
      const rowDisplay = /flex/.test(cs.display) ? !/column/.test(cs.flexDirection) : !/grid/.test(cs.display) && /^inline/.test(getComputedStyle(ref).display);
      const across = onLine(a) || onLine(z) ? true : inColumn(a) || inColumn(z) ? false : rowDisplay;
      // "Before" is the side the element before it is on (the right, in a
      // right-to-left row); at the start of a wrapped row, the usual side.
      let sign = 0;
      if (across) sign = onLine(a) ? Math.sign(mid(rectOf(a))[0] - rx) : onLine(z) ? -Math.sign(mid(rectOf(z))[0] - rx) : 0;
      else sign = inColumn(a) ? Math.sign(mid(rectOf(a))[1] - ry) : inColumn(z) ? -Math.sign(mid(rectOf(z))[1] - ry) : 0;
      if (!sign) sign = across && cs.direction === "rtl" ? 1 : -1;
      const at = across ? x - rx : y - ry;
      const isBefore = Math.sign(at || -sign) === sign;
      next = isBefore ? ref : ref.nextElementSibling;
      if (next === el) next = el.nextElementSibling;
      // The line: halfway to the element on that side, or at this one's edge.
      const other = isBefore ? a : z;
      const or = other ? rectOf(other) : null;
      if (across) {
        const edge = sign * (isBefore ? 1 : -1) > 0 ? rr.right : rr.left;
        const far = or ? (edge === rr.right ? or.left : or.right) : edge;
        const gap = or && Math.abs(far - edge) < 200 && Math.abs(mid(or)[1] - ry) < rr.height ? (edge + far) / 2 : edge;
        line = { x: gap, y: rr.top, len: rr.height, across: true };
      } else {
        const edge = sign * (isBefore ? 1 : -1) > 0 ? rr.bottom : rr.top;
        const far = or ? (edge === rr.bottom ? or.top : or.bottom) : edge;
        const gap = or && Math.abs(far - edge) < 200 ? (edge + far) / 2 : edge;
        line = { x: rr.left, y: gap, len: rr.width, across: false };
      }
    }
    if (target === el.parentNode && (next === el.nextElementSibling || next === el)) return { same: true };
    const prevEl = next ? (next.previousElementSibling === el ? el.previousElementSibling : next.previousElementSibling) : [...target.children].filter(k => k !== el).pop() || null;
    const text = (next ? `before ${labelOf(next)}` : prevEl ? `after ${labelOf(prevEl)}` : `into ${shortOf(target)}`) + (target !== el.parentNode && (next || prevEl) ? ` · in ${shortOf(target)}` : "");
    return { parent: target, next, line, text };
  }

  function undo() {
    endPreview();
    if (before || ptr === 0) return false;
    const e = hist[--ptr];
    [...e.ops].reverse().forEach(o => apply(o, -1));
    changed();
    return true;
  }
  function redo() {
    endPreview();
    if (before || ptr >= hist.length) return false;
    hist[ptr++].ops.forEach(o => apply(o, 1));
    changed();
    return true;
  }
  // The page as it was (true) or with the changes (false), without losing them.
  function view(asBefore) {
    endPreview();
    asBefore = !!asBefore;
    if (asBefore === before) return;
    before = asBefore;
    if (before) for (let i = ptr - 1; i >= 0; i--) [...hist[i].ops].reverse().forEach(o => apply(o, -1));
    else for (let i = 0; i < ptr; i++) hist[i].ops.forEach(o => apply(o, 1));
    changed();
  }
  function discard() {
    endPreview();
    if (!before) for (let i = ptr - 1; i >= 0; i--) [...hist[i].ops].reverse().forEach(o => apply(o, -1));
    before = false;
    hist = [];
    ptr = 0;
    base.clear();
    kids0.clear();
    guardOff();
    changed();
  }

  const shown = (prop, v) => {
    v = String(v).trim();
    if (/color$/.test(prop)) {
      const c = rgba(v);
      return c ? (c[3] === 0 ? "transparent" : hex(c)) : v;
    }
    if (prop === "font-weight") return String(weightOf(v) || v);
    return v.replace(/(\d+\.\d\d)\d+px/g, "$1px").replace(/(\.\d*?)0+px/g, "$1px").replace(/\.px/g, "px");
  };
  // The name given with the change that is in effect for this property.
  function nameFor(el, prop) {
    for (let i = ptr - 1; i >= 0; i--) for (const o of hist[i].ops) if (o.el === el && o.prop === prop) return o.names || "";
    return "";
  }
  // What is different now, net: [{ el, rows: [{ prop, from, to, names }] }].
  // A value put back to what it was is no change. Read with the changes applied.
  let cache = [];
  function changes() {
    if (before || peek) return cache;
    const out = [];
    const moved = movedNow();
    for (const [el, b] of base) {
      if (!el.isConnected) continue;
      const cs = getComputedStyle(el);
      const rows = [];
      for (const [node, was] of b.texts) {
        const from = collapse(was);
        const to = collapse(node.data);
        if (from !== to) rows.push({ prop: "text", node, from, to, names: "", was: "" });
      }
      for (const prop in b.styles) {
        const st = b.styles[prop];
        // Back to what it had: no change, whatever the page is animating.
        if (el.style.getPropertyValue(prop) === st.inline && el.style.getPropertyPriority(prop) === st.prio) continue;
        const from = shown(prop, st.computed);
        let val = now(el, prop, cs);
        // "1.5" of the font size: in px like the before.
        if (prop === "line-height" && /^[\d.]+$/.test(val.trim())) val = Math.round(parseFloat(val) * parseFloat(cs.fontSize) * 100) / 100 + "px";
        const to = shown(prop, val);
        if (from !== to) rows.push({ prop, from, to, names: nameFor(el, prop), was: st.names || "" });
      }
      if (b.home && moved.has(el) && el.parentElement) {
        try {
          const up = el.parentElement;
          const was = kids0.get(b.home.parent) || [];
          const is = [...up.children];
          // Where it comes now, for the agent to find that place in the code.
          rows.push({ prop: "move", from: whereIs(b.home.parent, was, was.indexOf(el)), to: whereIs(up, is, is.indexOf(el)), names: "", was: "", near: { parent: up, prev: el.previousElementSibling, next: el.nextElementSibling, out: up !== b.home.parent } });
        } catch {}
      }
      if (rows.length) out.push({ el, rows: merge(paraRows(rows, el, b, cs)) });
    }
    cache = out;
    return out;
  }
  // Cutting text short is several styles at once, and so is a way of
  // wrapping: one row says what each is.
  function paraRows(rows, el, b, cs) {
    const mine = rows.filter(r => CUT.includes(r.prop) || WRAP.includes(r.prop));
    if (!mine.length) return rows;
    const sc = scan();
    const had = p => (b.styles[p] ? b.styles[p].computed : cs.getPropertyValue(p));
    const is = p => cs.getPropertyValue(p);
    const from = truncFrom(had);
    const to = truncFrom(is);
    const fromW = wrapFrom(had);
    const toW = wrapFrom(is);
    const label = v => (v === "off" ? "off" : v === "one" ? "one line" : v === "1" ? "1 line (line clamp)" : `${v} lines`);
    const set = list => list.filter(p => b.styles[p]);
    const add = [];
    // On one line the text doesn't wrap either: that is part of the cut.
    const part = from !== to && (to === "one" || (from === "one" && toW === "wrap"));
    if (from !== to) {
      // The cut taken away, the one line kept: said, or the agent takes
      // ".truncate" off and the text wraps.
      const still = from === "one" && to === "off" && toW === "nowrap";
      add.push({ prop: "truncate", props: set(part ? TRUNC : CUT), from: label(from), to: still ? "off, still on one line" : label(to), names: still ? firstName(sc.wrapNames.get("nowrap")) : to === "off" ? "" : firstName(sc.truncs.get(to)), was: carriedOf(el, sc.truncs.get(from), 1) });
    } else add.push(...mine.filter(r => CUT.includes(r.prop)));
    if (fromW !== toW && !part) add.push({ prop: "text-wrap", props: set(WRAP), from: fromW, to: toW, names: firstName(sc.wrapNames.get(toW)), was: carriedOf(el, sc.wrapNames.get(fromW), 4) });
    const at = rows.indexOf(mine[0]);
    rows = rows.filter(r => !mine.includes(r));
    rows.splice(Math.min(at, rows.length), 0, ...add);
    return rows;
  }
  // Sides with the very same change read as one row: "padding: 16px → 8px".
  const four = f => Object.values(SIDES[f]);
  const MERGE = [
    ["padding", four("padding")],
    ["margin", four("margin")],
    ["gap", four("gap")],
    ["border-radius", four("radius")],
    ["border-width", four("bwidth")],
    ["overflow", ["overflow-x", "overflow-y"]],
    ["border-style", ["border-top-style", "border-right-style", "border-bottom-style", "border-left-style"]],
    ["border-color", BCOLORS],
  ];
  function merge(rows) {
    const alike = (a, b) => a.from === b.from && a.to === b.to && a.names === b.names && a.was === b.was;
    const join = (list, label) => {
      const at = rows.indexOf(list[0]);
      rows = rows.filter(r => !list.includes(r));
      rows.splice(Math.min(at, rows.length), 0, { ...list[0], prop: label, props: list.map(r => r.prop) });
    };
    for (const [name, props] of MERGE) {
      const mine = rows.filter(r => props.includes(r.prop));
      if (mine.length < 2) continue;
      if (mine.length === props.length && mine.every(r => alike(r, mine[0]))) join(mine, name);
      else if (name === "padding" || name === "margin") {
        for (const [a, b, label] of [[1, 3, `${name} (left, right)`], [0, 2, `${name} (top, bottom)`]]) {
          const x = mine.find(r => r.prop === props[a]);
          const y = mine.find(r => r.prop === props[b]);
          if (x && y && alike(x, y)) join([x, y], label);
        }
      }
    }
    return rows;
  }
  // Puts one row, or everything about one element (or several), back.
  function revert(els, prop, node) {
    endPreview();
    if (before) return;
    const props = prop == null ? null : Array.isArray(prop) ? prop : [prop];
    const ops = [];
    // Each one made as it is written down, so the step can be undone and
    // made again in the same order.
    const make = o => {
      apply(o, 1);
      ops.push(o);
    };
    for (const el of Array.isArray(els) ? els : [els]) {
      const b = base.get(el);
      if (!b) continue;
      for (const [n, was] of b.texts) if ((!props || props.includes("text")) && (node == null || node === n)) make({ el, kind: "text", node: n, from: n.data, to: was });
      for (const p in b.styles) {
        if (props && !props.includes(p)) continue;
        make({ el, kind: "style", prop: p, from: [el.style.getPropertyValue(p), el.style.getPropertyPriority(p)], to: [b.styles[p].inline, b.styles[p].prio], names: "" });
      }
      // Back to where the code has it.
      if ((!props || props.includes("move")) && b.home && el.isConnected) {
        const moved = movedNow();
        if (moved.has(el)) {
          const o = { el, kind: "move", from: placeOf(el), to: homeSpot(el, moved) };
          make(o);
          o.to = placeOf(el);
        }
      }
    }
    commit(null, ops);
  }

  // Elements like this one: the same tag with the same classes. "near" are the
  // ones in the same group (a menu's links, a row of cards): the closest
  // container that holds more than this one. "page" is every one on the page.
  function similar(el) {
    const empty = { near: [], page: [] };
    if (!el || el.nodeType !== 1 || !el.isConnected) return empty;
    const cls = [...el.classList].sort().join(" ");
    const like = n => n.tagName === el.tagName && n.classList.length === el.classList.length && [...n.classList].sort().join(" ") === cls;
    const root = el.getRootNode();
    const all = [...(root.querySelectorAll ? root : document).querySelectorAll(el.tagName.toLowerCase())].filter(like);
    if (all.length < 2) return empty;
    // At most 200 at once, the selected one among them.
    const cap = list => (list.length <= 200 ? list : [el, ...list.filter(n => n !== el).slice(0, 199)]);
    let near = [];
    for (let p = el.parentElement, i = 0; p && i < 6 && p !== document.documentElement; p = p.parentElement, i++) {
      near = all.filter(n => p.contains(n));
      if (near.length > 1) break;
    }
    if (near.length < 2) near = [];
    return { near: cap(near), page: all.length > near.length ? cap(all) : [] };
  }

  // ---------- surviving a reload ----------
  // The changes as plain data, each element by its place in the page, so they
  // can be made again on the reloaded page. null while the "before" is shown.
  function pathOf(el) {
    if (!el.isConnected || el.getRootNode() !== document || !document.body.contains(el) || el === document.body) return "";
    const parts = [];
    for (let n = el; n !== document.body; n = n.parentElement) {
      let i = 1;
      for (let p = n.previousElementSibling; p; p = p.previousElementSibling) if (p.tagName === n.tagName) i++;
      parts.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${i})`);
    }
    return "body>" + parts.join(">");
  }
  // The same, as the code has the page: moved elements counted where they
  // were, and the ones around them as if nothing had moved.
  function pathOf0(el) {
    if (el === document.body) return "body";
    if (!el.isConnected || el.getRootNode() !== document || !document.body.contains(el)) return "";
    const parts = [];
    for (let n = el, i = 0; n !== document.body; i++) {
      const b = base.get(n);
      const up = (b && b.home && b.home.parent) || n.parentElement;
      if (!up || up.nodeType !== 1 || i > 200) return "";
      const list = kids0.has(up) && kids0.get(up).includes(n) ? kids0.get(up) : [...up.children];
      let k = 1;
      for (const sib of list) {
        if (sib === n) break;
        if (sib.tagName === n.tagName) k++;
      }
      parts.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${k})`);
      n = up;
    }
    return "body>" + parts.join(">");
  }
  // What tells an element from the ones around it: its id and classes, its
  // own words as the code has them, and how many elements it holds.
  function printOf(el) {
    const b = base.get(el);
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => (b && b.texts.has(n) ? b.texts.get(n) : n.data));
    // All the words in it too: three cards of a row differ only in those.
    const orig = new Map();
    for (const x of base.values()) for (const [node, was] of x.texts) orig.set(node, was);
    let deep = "";
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let i = 0; i < 80 && deep.length < 400 && w.nextNode(); i++) deep += " " + (orig.has(w.currentNode) ? orig.get(w.currentNode) : w.currentNode.data);
    return { id: el.getAttribute("id") || "", cls: [...el.classList].sort().join(" "), own: collapse(own.join(" ")).slice(0, 160), deep: collapse(deep).slice(0, 160), kids: (kids0.get(el) || el.children).length };
  }
  function save() {
    if (before || peek) return null;
    const out = [];
    // What had something moved into or out of it: its words and the count of
    // what it holds are not the code's.
    const mixed = new Set();
    const moved = movedNow();
    for (const [m, bm] of base) {
      if (!moved.has(m)) continue;
      for (let n = m.parentElement; n; n = n.parentElement) mixed.add(n);
      for (let n = bm.home.parent; n && n.nodeType === 1; n = n.parentElement) mixed.add(n);
    }
    for (const [el, b] of base) {
      const path = kids0.size ? pathOf0(el) : pathOf(el);
      if (!path) continue;
      // Each piece of text by its place among the element's nodes, as that
      // is the same after a reload; an emptied piece too.
      // (Among its pieces of text only: an element moved in or out shifts
      // the count of everything.)
      const nodes = [...el.childNodes].filter(n => n.nodeType === 3);
      const texts = [];
      for (const [node, was] of b.texts) {
        const i = nodes.indexOf(node);
        if (i >= 0 && collapse(was) !== collapse(node.data)) texts.push({ i, from: collapse(was), to: node.data });
      }
      const styles = [];
      for (const prop in b.styles) {
        const v = el.style.getPropertyValue(prop);
        if (v === b.styles[prop].inline && el.style.getPropertyPriority(prop) === b.styles[prop].prio) continue;
        styles.push({ prop, value: v, names: nameFor(el, prop) });
      }
      // Where it was moved to: the container as the code has it, and its
      // place among the elements that one holds now.
      let move = null;
      if (moved.has(el) && el.parentElement) {
        const parent = pathOf0(el.parentElement);
        if (parent) move = { parent, tag: el.parentElement.tagName, index: [...el.parentElement.children].indexOf(el) };
      }
      if (texts.length || styles.length || move) out.push({ path, tag: el.tagName, ...printOf(el), texts, styles, ...(move ? { move } : {}), ...(mixed.has(el) ? { mixed: true } : {}) });
    }
    return out;
  }
  // The element a saved change was made to, if the page still has it. At the
  // same place and looking the same: that one. Else the page has changed
  // around it: the only element that looks the same, wherever it is now (a
  // banner was added above it). Else the one at its place, if only what it
  // holds is different (a card was added to the row that was changed).
  function findSaved(it) {
    const fits = (el, loosely) => {
      if (!el || el.tagName !== it.tag) return false;
      const p = printOf(el);
      if (p.id !== (it.id || "") || p.cls !== (it.cls || "") || p.own !== (it.own || "")) return false;
      // (Something moved into or out of it: its words are not what they were.)
      if (!loosely && !it.mixed && (p.deep !== (it.deep || "") || p.kids !== (it.kids || 0))) return false;
      const pieces = [...el.childNodes].filter(n => n.nodeType === 3);
      return (it.texts || []).every(x => pieces[x.i] && collapse(pieces[x.i].data) === x.from);
    };
    let el = null;
    try {
      el = document.querySelector(it.path);
    } catch {}
    if (fits(el)) return el;
    if (it.id || it.cls || it.deep) {
      const like = [];
      for (const n of document.body.getElementsByTagName(it.tag)) {
        if (fits(n)) like.push(n);
        if (like.length > 1) return null; // no telling which
      }
      if (like.length) return like[0];
    }
    return fits(el, true) ? el : null;
  }
  // Makes saved changes again, as one round of drawing. Returns how many
  // elements were found.
  function restore(items) {
    let n = 0;
    hold++;
    try {
      const taken = new Set();
      const moves = [];
      for (const it of items || []) {
        const el = findSaved(it);
        if (!el || taken.has(el)) continue;
        taken.add(el);
        n++;
        if (it.move) {
          // Looked up now, while every element is where the code has it.
          let parent = null;
          try {
            parent = it.move.parent === "body" ? document.body : document.querySelector(it.move.parent);
          } catch {}
          if (parent && parent.tagName === it.move.tag) moves.push({ el, parent, index: it.move.index | 0 });
        }
        if (it.texts && it.texts.length) {
          const pieces = [...el.childNodes].filter(n => n.nodeType === 3);
          setText(el, it.texts.map(x => [pieces[x.i], x.to]));
        }
        const map = {};
        const named = {};
        for (const st of it.styles || []) {
          map[st.prop] = st.value === "" ? null : st.value;
          named[st.prop] = st.names || "";
        }
        if (Object.keys(map).length) setStyles(el, map, null, named);
      }
      // The moves, from the first place of each container on: every element
      // lands among the ones that are already where they belong.
      const waiting = new Set(moves.map(m => m.el));
      const ops = [];
      let todo = moves.sort((a, b) => a.index - b.index);
      // (One that can't go yet, into a container that is still inside it,
      // goes on a later round.)
      for (let round = 0; round < 6 && todo.length; round++) {
        const later = [];
        for (const m of todo) {
          if (!canMove(m.el) || !canHold(m.parent, m.el)) {
            later.push(m);
            continue;
          }
          waiting.delete(m.el);
          const next = [...m.parent.children].filter(k => k !== m.el && !waiting.has(k))[m.index] || null;
          ops.push(moveOp(m.el, m.parent, next));
        }
        if (later.length === todo.length) break;
        todo = later;
      }
      if (ops.length) commit(null, ops);
    } finally {
      hold--;
    }
    changed();
    return n;
  }

  window.__cbTweak = {
    init(o) {
      probeParent = (o && o.probeParent) || null;
      onChange = (o && o.onChange) || null;
    },
    options,
    boxOptions,
    canMove,
    moveTo,
    moveSteps,
    dropAt,
    paraOptions,
    paraState,
    truncMap,
    wrapMap,
    byHand,
    spaceName,
    textNodes,
    collapse,
    setStyles,
    preview,
    endPreview,
    peeking: () => !!peek,
    setText,
    undo,
    redo,
    view,
    discard,
    changes,
    revert,
    similar,
    save,
    restore,
    found: items => new Set((items || []).map(findSaved).filter(Boolean)).size,
    touched: el => base.has(el),
    state: () => ({ before, canUndo: !before && ptr > 0, canRedo: !before && ptr < hist.length, steps: hist.length }),
  };
})();
