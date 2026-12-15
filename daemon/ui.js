// Sidepick toolbar for window mode (Chrome as a visible window).
// Injected into every document of every tab, but only the top frame shows it:
// a small floating bar over the page, or the toolbar row of the side-by-side
// view (a document marked with <meta name="cb-shell">). It lives in a closed
// shadow root in the top layer, so the page's CSS and z-indexes can't reach it.
// Talks to the engine through the exposed binding `__cbEmit(json)`, which
// returns the engine's answer.
(() => {
  if (window.__cbUi) return;
  try {
    if (window.top !== window) return;
  } catch {
    return;
  }

  const send = msg => {
    try {
      if (typeof window.__cbEmit !== "function") return Promise.resolve(null);
      return Promise.resolve(window.__cbEmit(JSON.stringify({ t: "ui", ...msg })))
        .then(r => (typeof r === "string" && r ? JSON.parse(r) : null))
        .catch(() => null);
    } catch {
      return Promise.resolve(null);
    }
  };

  const isMac = /Mac/.test(navigator.platform);
  const ICONS = {
    caret: '<svg viewBox="0 0 10 10"><path d="M2.5 4 5 6.5 7.5 4"/></svg>',
    grip: '<svg viewBox="0 0 16 16" class="fill"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>',
    pick: '<svg viewBox="0 0 16 16"><path d="M2.5 2.5h4M2.5 2.5v4M13.5 2.5h-4M13.5 2.5v4M2.5 13.5h3M2.5 13.5v-3M8 7l6 2.2-2.6 1.1L10.3 13 8 7Z"/></svg>',
    annotate: '<svg viewBox="0 0 16 16"><rect x="2" y="3" width="8.5" height="7" rx="1" stroke-dasharray="2 1.6"/><path d="M8.5 13.5 14 8M14 8h-3.2M14 8v3.2"/></svg>',
    multi: '<svg viewBox="0 0 16 16"><rect x="1.5" y="5.5" width="3" height="6" rx="0.8"/><rect x="6" y="4" width="4" height="8" rx="0.8"/><rect x="11.5" y="3" width="3" height="10" rx="0.8"/></svg>',
    shot: '<svg viewBox="0 0 16 16"><path d="M2 5.5A1.5 1.5 0 0 1 3.5 4h1.3l1-1.5h4.4l1 1.5h1.3A1.5 1.5 0 0 1 14 5.5v6A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z"/><circle cx="8" cy="8.5" r="2.3"/></svg>',
    tweak: '<svg viewBox="0 0 16 16"><path d="M2 4.5h6M11.5 4.5H14M2 11.5h2.5M8 11.5h6"/><circle cx="9.7" cy="4.5" r="1.7"/><circle cx="6.2" cy="11.5" r="1.7"/></svg>',
    measure: '<svg viewBox="0 0 16 16"><path d="M1.8 10.5 10.5 1.8l3.7 3.7-8.7 8.7z"/><path d="M4.4 7.9l1.4 1.4M6.4 5.9l1 1M8.4 3.9l1.4 1.4"/></svg>',
    phone: '<svg viewBox="0 0 16 16"><rect x="4" y="1.5" width="8" height="13" rx="1.6"/><path d="M7 12.3h2"/></svg>',
    fill: '<svg viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="9" height="3" rx=".8"/><rect x="1.5" y="8" width="6" height="3" rx=".8"/><path d="M9.5 13.8l.4-1.9 4.2-4.2a1 1 0 0 1 1.5 1.5l-4.2 4.2z"/></svg>',
    sweep: '<svg viewBox="0 0 16 16"><path d="M1.5 3v10M14.5 3v10M3.8 8h3M5.4 6.4 7 8l-1.6 1.6M12.2 8h-3M10.6 6.4 9 8l1.6 1.6"/></svg>',
    play: '<svg viewBox="0 0 16 16" class="fill"><path d="M5 3.2v9.6L12.6 8z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" class="fill"><rect x="4" y="3.2" width="2.8" height="9.6" rx=".6"/><rect x="9.2" y="3.2" width="2.8" height="9.6" rx=".6"/></svg>',
    replay: '<svg viewBox="0 0 16 16"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.4h2.4"/></svg>',
    close: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    mock: '<svg viewBox="0 0 16 16"><path d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13"/></svg>',
    more: '<svg viewBox="0 0 16 16"><path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2.2"/></svg>',
    dot: '<svg viewBox="0 0 16 16"><path d="M2.5 2.5h4M2.5 2.5v4M13.5 2.5h-4M13.5 2.5v4M2.5 13.5h3M2.5 13.5v-3M8 7l6 2.2-2.6 1.1L10.3 13 8 7Z"/></svg>',
  };

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .root { font: 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #ececec; direction: ltr; text-align: left; -webkit-font-smoothing: antialiased; }
    .bar { position: fixed; display: flex; align-items: center; gap: 2px; padding: 3px; background: #202022; border: 1px solid #3a3a3d; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.35), 0 1px 3px rgba(0,0,0,.3); pointer-events: auto; user-select: none; -webkit-user-select: none; }
    .bar.docked { left: 0; top: 0; height: 40px; padding: 0 8px; border: 0; border-radius: 0; box-shadow: none; background: transparent; gap: 2px; }
    .sbar { position: fixed; display: none; flex-direction: column; align-items: stretch; gap: 2px; padding: 3px; background: #202022; border: 1px solid #3a3a3d; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.35); pointer-events: auto; user-select: none; -webkit-user-select: none; }
    .sbar.show { display: flex; }
    .sbar .b { width: 26px; height: 26px; }
    .sbar .b svg { width: 15px; height: 15px; }
    .sbar .row { display: flex; align-items: center; justify-content: center; gap: 1px; }
    .sbar .info { display: flex; align-items: baseline; justify-content: center; gap: 6px; padding: 3px 6px 1px; white-space: nowrap; }
    .sbar .w { font: 600 12px/1.2 ui-monospace, Menlo, monospace; color: #fff; font-variant-numeric: tabular-nums; }
    .sbar .dev { font-size: 11.5px; color: #e2876a; }
    .sbar .spd { min-width: 38px; text-align: center; font: 11.5px/1 ui-monospace, Menlo, monospace; color: #c4c4c8; }
    .sbar .pm { font: 600 15px/1 -apple-system, sans-serif; }
    .sbar .b[disabled] { opacity: .35; pointer-events: none; }
    .bar.hidden, .root.capture .sbar, .root.capture .mlayer, .root.capture .bar, .root.capture .pop, .root.capture .abar, .root.capture .toast, .root.capture-all .layer { visibility: hidden !important; }
    .root.aside, .root.aside * { pointer-events: none !important; }
    button { all: unset; box-sizing: border-box; cursor: default; }
    .b { position: relative; width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border-radius: 7px; color: #d4d4d8; }
    .b:hover { background: #333337; color: #fff; }
    .b.on { background: #d97757; color: #fff; }
    .b.on:hover { background: #e2876a; }
    .b svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
    .b svg.fill, svg.fill { fill: currentColor; stroke: none; }
    .grip { width: 16px; height: 30px; display: inline-flex; align-items: center; justify-content: center; color: #6b6b70; cursor: grab; }
    .grip:active { cursor: grabbing; }
    .grip svg { width: 14px; height: 14px; }
    .sep { width: 1px; height: 18px; background: #3a3a3d; margin: 0 3px; }
    .errs { height: 22px; min-width: 22px; padding: 0 7px; margin: 0 2px; border-radius: 11px; background: #e5484d; color: #fff; font-weight: 600; font-size: 11.5px; display: none; align-items: center; justify-content: center; }
    .errs.show { display: inline-flex; }
    .agent { height: 22px; padding: 0 8px; margin: 0 2px; border-radius: 11px; background: #2c2c30; border: 1px solid #3a3a3d; color: #d4d4d8; font-size: 11.5px; font-weight: 500; display: none; align-items: center; gap: 4px; white-space: nowrap; }
    .agent.show { display: inline-flex; }
    .agent:hover { background: #333337; color: #fff; }
    .agent .to { color: #8b8b93; }
    .agent svg { width: 9px; height: 9px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; opacity: .7; }
    .agent.open { background: #333337; color: #fff; }
    .pop.agents { width: 340px; }
    .arow { display: grid; grid-template-columns: 14px 1fr; column-gap: 8px; width: 100%; padding: 7px 10px; border-radius: 6px; text-align: left; white-space: normal; }
    .arow:hover:not(:disabled) { background: #333337; }
    .arow .chk { grid-row: 1 / span 3; color: #d97757; font-weight: 700; padding-top: 1px; }
    .arow .an { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; color: #ececec; font-weight: 600; }
    .arow .kind { padding: 0 6px; border-radius: 4px; background: #34343a; color: #b4b4bb; font-size: 10.5px; font-weight: 500; }
    .arow .by { color: #8a8a90; font-size: 11px; margin-top: 1px; }
    .arow .ad { color: #a1a1a8; font-size: 11px; margin-top: 2px; line-height: 1.35; }
    .arow:disabled { opacity: .5; cursor: default; }
    .errs:hover { background: #f06064; }
    .mocks { height: 22px; padding: 0 7px 0 5px; margin: 0 2px; border-radius: 11px; background: #f5a524; color: #1b1b1d; font-weight: 600; font-size: 11.5px; display: none; align-items: center; gap: 3px; }
    .mocks.show { display: inline-flex; }
    .mocks:hover { background: #ffb940; }
    .mocks svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .pop.mockpop { width: 380px; }
    .mrow { display: flex; align-items: flex-start; gap: 6px; padding: 6px 6px 6px 10px; border-radius: 6px; }
    .mrow:hover { background: #2d2d30; }
    .mrow .mtxt { flex: 1; min-width: 0; }
    .mrow .emsg { color: #f5b971; font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; word-break: break-word; }
    .mrow .ewhere { color: #8a8a90; font-size: 11px; margin-top: 2px; }
    .mrow .mx { flex: none; width: 22px; height: 22px; border-radius: 5px; color: #a1a1a8; display: inline-flex; align-items: center; justify-content: center; }
    .mrow .mx:hover { background: #3f3f44; color: #fff; }
    .mrow .mx svg { width: 11px; height: 11px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
    .collapsed { position: fixed; width: 30px; height: 30px; border-radius: 15px; background: #d97757; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 16px rgba(0,0,0,.35); pointer-events: auto; opacity: .75; }
    .collapsed:hover { opacity: 1; }
    .collapsed svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .pop { position: fixed; min-width: 230px; max-width: min(560px, calc(100vw - 16px)); max-height: min(70vh, 520px); overflow: auto; background: #252527; border: 1px solid #3a3a3d; border-radius: 9px; padding: 4px; box-shadow: 0 10px 32px rgba(0,0,0,.45); pointer-events: auto; }
    .pop.menu { max-height: min(calc(100vh - 16px), 600px); }
    .mi { display: flex; align-items: center; gap: 16px; width: 100%; padding: 6px 10px; border-radius: 6px; white-space: nowrap; }
    .mi:hover { background: #d97757; color: #fff; }
    .mi .hint { margin-left: auto; color: #8a8a90; font-size: 11px; }
    .mi:hover .hint { color: #fff; }
    .mi.checked::before { content: "✓"; width: 10px; margin-left: -4px; }
    .mi:not(.checked)::before { content: ""; width: 10px; margin-left: -4px; }
    .msep { height: 1px; background: #3a3a3d; margin: 4px 6px; }
    .mhead { padding: 6px 10px 4px; color: #8a8a90; font-size: 11px; }
    .erow { display: block; width: 100%; padding: 6px 10px; border-radius: 6px; white-space: normal; }
    .erow:hover { background: #333337; }
    .erow .emsg { color: #ff8a8d; font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; word-break: break-word; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .erow.req .emsg { color: #f5b971; }
    .erow .ewhere { color: #8a8a90; font-size: 11px; margin-top: 2px; }
    .erow.act { color: #ececec; font-weight: 500; }
    .erow.act .emsg { color: inherit; font: inherit; }
    .erow.act:hover { background: #d97757; color: #fff; }
    .toast { position: fixed; max-width: min(520px, calc(100vw - 24px)); padding: 7px 12px; background: #2b2b2e; color: #fff; border: 1px solid #3a3a3d; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.4); opacity: 0; transform: translateY(4px); transition: opacity .15s, transform .15s; pointer-events: none; }
    .toast.show { opacity: 1; transform: none; }
    .acur { position: fixed; left: 0; top: 0; pointer-events: none; opacity: 0; transition: opacity .3s, transform .18s cubic-bezier(.2,.7,.3,1); will-change: transform; }
    .acur.on { opacity: 1; }
    .acur svg { position: absolute; left: -4px; top: -3px; width: 30px; height: 30px; overflow: visible; filter: drop-shadow(0 1px 2px rgba(0,0,0,.45)); }
    .acur .tag { position: absolute; left: 19px; top: 22px; padding: 1px 6px 2px; background: #d97757; color: #fff; border-radius: 6px; font-size: 10.5px; font-weight: 600; white-space: nowrap; box-shadow: 0 1px 3px rgba(0,0,0,.35); }
    .acur .ring { position: absolute; left: -11px; top: -11px; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #d97757; opacity: 0; }
    .acur.click .ring { animation: cb-ring .5s ease-out; }
    @keyframes cb-ring { from { transform: scale(.35); opacity: .95; } to { transform: scale(1.9); opacity: 0; } }
    .away { position: fixed; left: 50%; top: 10px; transform: translateX(-50%); display: none; align-items: center; gap: 6px; max-width: calc(100vw - 24px); padding: 4px 4px 4px 12px; background: #202022; border: 1px solid #3a3a3d; border-radius: 999px; box-shadow: 0 6px 24px rgba(0,0,0,.35), 0 1px 3px rgba(0,0,0,.3); pointer-events: auto; user-select: none; -webkit-user-select: none; white-space: nowrap; }
    .away.show { display: flex; }
    .away.own { padding-right: 12px; }
    .away.own button { display: none; }
    .away.docked { top: 48px; }
    .away .pulse { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #d97757; animation: cb-pulse 1.6s ease-in-out infinite; }
    @keyframes cb-pulse { 50% { opacity: .35; } }
    .away .txt { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: #ececec; }
    .away .txt b { font-weight: 600; color: #fff; }
    .away button { all: unset; flex: none; padding: 4px 10px; border-radius: 999px; color: #ececec; cursor: pointer; }
    .away button:hover { background: #343437; }
    .away button.go { background: #d97757; color: #fff; font-weight: 600; }
    .away button.go:hover { background: #e2876a; }
    .root.capture .acur, .root.capture .away { visibility: hidden !important; }
    .layer { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; }
    .layer svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .abar { position: fixed; display: flex; align-items: center; gap: 6px; padding: 5px; background: #202022; border: 1px solid #3a3a3d; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.4); pointer-events: auto; width: min(760px, calc(100vw - 24px)); }
    .chip { padding: 5px 10px; border-radius: 7px; background: #2f2f32; color: #d4d4d8; white-space: nowrap; }
    .chip:hover { background: #3a3a3e; color: #fff; }
    .chip.on { background: #4a4a4f; color: #fff; }
    .chip.primary { background: #d97757; color: #fff; }
    .chip.primary:hover { background: #e2876a; }
    .chip[disabled] { opacity: .45; pointer-events: none; }
    .tlayer { position: fixed; inset: 0; pointer-events: auto; cursor: default; }
    .tlayer > div { position: fixed; box-sizing: border-box; pointer-events: none; }
    .tlayer .thov { border: 1px dashed #d97757; }
    .tlayer .tsel { border: 1.5px solid #d97757; }
    .tlayer .tsel.also { border-style: dashed; }
    .tlayer .tspace.pad { background: rgba(74, 222, 128, .34); }
    .tlayer .tspace.mar { background: rgba(251, 146, 60, .34); }
    .tseg { display: flex; padding: 2px; background: #2f2f32; border-radius: 7px; }
    .tseg button { flex: 1; padding: 4px 6px; border-radius: 5px; color: #c9c9cf; text-align: center; font-size: 11.5px; white-space: nowrap; }
    .tseg button:hover { color: #fff; }
    .tseg button.on { background: #4a4a4f; color: #fff; }
    .tseg.ttabs { margin: 8px 10px 0; }
    .tseg.ttabs button.on { background: #d97757; }
    .tseg.tsides { margin-bottom: 7px; }
    .tseg.tsides button { font: 12px/1.2 ui-monospace, Menlo, monospace; }
    .tlayer.adding { cursor: copy; }
    .tlayer.dragging { cursor: grabbing; }
    .tpanel.tdim { opacity: .18; pointer-events: none; }
    .tlayer .tsel.moving { border-style: dashed; background: rgba(217,119,87,.10); }
    .tlayer .tinto { border: 1.5px dashed rgba(59,130,246,.9); background: rgba(59,130,246,.06); border-radius: 3px; }
    .tlayer .tdrop { background: #3b82f6; border-radius: 2px; box-shadow: 0 0 0 1.5px rgba(255,255,255,.9); }
    .tlayer .ttip { padding: 3px 8px; background: #1c1c1e; color: #fff; font: 500 11px/16px -apple-system, sans-serif; border-radius: 5px; white-space: nowrap; box-shadow: 0 2px 8px rgba(0,0,0,.3); max-width: 60vw; overflow: hidden; text-overflow: ellipsis; }
    .ttog { margin-top: 7px; }
    .ttog .tchip { font: 11px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 4px 7px; }
    .tlayer .tdone { border: 1px dotted rgba(217,119,87,.85); }
    .tlayer .ttag { height: 18px; padding: 0 6px; background: #d97757; color: #fff; font: 600 10.5px/18px -apple-system, sans-serif; border-radius: 4px 4px 0 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .tbar { position: fixed; display: flex; align-items: center; gap: 5px; padding: 5px; background: #202022; border: 1px solid #3a3a3d; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.4); pointer-events: auto; white-space: nowrap; user-select: none; -webkit-user-select: none; max-width: calc(100vw - 12px); }
    .tbar .seg { display: inline-flex; padding: 2px; background: #2f2f32; border-radius: 7px; }
    .tbar .seg .chip { padding: 3px 9px; background: transparent; }
    .tbar .seg .chip.on { background: #4a4a4f; color: #fff; }
    .tbar .b { width: 26px; height: 26px; }
    .chip.warn { background: #e5484d; color: #fff; }
    .chip.wide { display: block; width: 100%; text-align: center; }
    .tpanel { position: fixed; display: flex; flex-direction: column; width: 276px; max-height: calc(100vh - 74px); background: #202022; border: 1px solid #3a3a3d; border-radius: 11px; box-shadow: 0 8px 30px rgba(0,0,0,.4); pointer-events: auto; user-select: none; -webkit-user-select: none; overflow: hidden; }
    .tpanel .thd { display: flex; align-items: center; gap: 2px; height: 28px; padding: 0 6px; border-bottom: 1px solid #323236; cursor: grab; color: #a1a1a8; font-weight: 600; flex: none; }
    .tpanel .thd:active { cursor: grabbing; }
    .tpanel .thd .grip { width: 14px; height: 28px; }
    .tpanel .tbody { overflow: auto; overscroll-behavior: contain; }
    .tpanel.frozen .sec { opacity: .4; pointer-events: none; }
    .tpanel .tfrozen { padding: 8px 10px; background: #3a2a22; color: #f0b9a3; line-height: 1.4; border-bottom: 1px solid #323236; }
    .tpanel .tempty { padding: 20px 16px; color: #a1a1a8; text-align: center; line-height: 1.5; }
    .tpanel .sec { padding: 9px 10px 10px; border-bottom: 1px solid #323236; }
    .tpanel .sec:last-child { border-bottom: 0; }
    .tpanel .st { display: flex; align-items: center; justify-content: space-between; min-height: 18px; margin-bottom: 6px; color: #8b8b93; font-size: 10.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; }
    .tpanel .steps { display: inline-flex; gap: 4px; }
    .tpanel .steps .tchip { min-width: 0; padding: 2px 6px; text-transform: none; letter-spacing: 0; }
    .tpanel .crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; color: #6b6b73; margin: -2px 0 4px -4px; }
    .tpanel .crumbs button { padding: 2px 4px; border-radius: 4px; color: #a1a1a8; font: 11px/1.3 ui-monospace, Menlo, monospace; }
    .tpanel .crumbs button:hover { background: #333337; color: #fff; }
    .tpanel .crumbs button.cur { color: #fff; font-weight: 600; }
    .tpanel .twhat { color: #ececec; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tpanel textarea { all: unset; box-sizing: border-box; display: block; width: 100%; min-height: 30px; margin-bottom: 5px; padding: 6px 8px; background: #151517; border: 1px solid #3a3a3d; border-radius: 7px; color: #fff; font: 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; white-space: pre-wrap; overflow-wrap: anywhere; overflow: auto; cursor: text; user-select: text; -webkit-user-select: text; }
    .tpanel textarea:focus { border-color: #d97757; }
    .tgrid { display: flex; flex-wrap: wrap; gap: 4px; }
    .tchip { min-width: 30px; padding: 4px 6px; border-radius: 6px; background: #2f2f32; color: #e4e4e7; text-align: center; font: 11.5px/1.2 ui-monospace, Menlo, monospace; }
    .tchip.plain { color: #a1a1a8; }
    .tchip, .tsw { position: relative; }
    .tchip.used::after { content: ""; position: absolute; left: 50%; bottom: 1px; width: 3px; height: 3px; margin-left: -1.5px; border-radius: 50%; background: currentColor; opacity: .75; }
    .tsw.used::after { content: ""; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px; border-radius: 50%; background: var(--dot, #fff); opacity: .8; }
    .tlegend::before { content: ""; display: inline-block; width: 4px; height: 4px; margin: 0 6px 2px 0; border-radius: 50%; background: #a1a1a8; vertical-align: middle; }
    .tchip:hover { background: #3f3f44; color: #fff; }
    .tchip.on { background: #d97757; color: #fff; }
    .tchip.fake:not(.on) { opacity: .45; }
    .tchip[disabled] { opacity: .35; pointer-events: none; }
    .tsw { width: 22px; height: 22px; border-radius: 6px; border: 1px solid rgba(255,255,255,.22); }
    .tsw:hover { border-color: #fff; }
    .tsw.on { outline: 2px solid #d97757; outline-offset: 1px; border-color: #fff; }
    .tmore { display: block; margin-top: 7px; padding: 2px 0; color: #a1a1a8; font-size: 11px; text-decoration: underline; text-underline-offset: 2px; }
    .tmore:hover { color: #fff; }
    .tsub { margin: 7px 0 5px; color: #8b8b93; font-size: 11px; }
    .tsub:first-of-type { margin-top: 0; }
    .tcap { margin-top: 6px; color: #a1a1a8; font: 11px/1.35 ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
    .tnote { color: #8b8b93; line-height: 1.4; }
    .tpanel .st .tnote { text-transform: none; letter-spacing: 0; font-weight: 400; font-size: 11px; }
    .pop.tweaks { width: 420px; }
    .thead { display: block; width: 100%; padding: 6px 8px 2px; border-radius: 5px; color: #fff; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .thead:hover { background: #333337; }
    .trow { display: flex; align-items: flex-start; gap: 8px; padding: 3px 8px; border-radius: 5px; font: 11.5px/1.35 ui-monospace, Menlo, monospace; color: #c9c9cf; }
    .trow:hover { background: #2e2e32; }
    .trow .p { flex: none; color: #e2876a; }
    .trow .v { flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
    .trow .v s { color: #77777f; }
    .trow .x { flex: none; width: 18px; height: 18px; border-radius: 4px; text-align: center; color: #77777f; }
    .trow .x:hover { background: #47474d; color: #fff; }
    .root.capture .tlayer, .root.capture .tbar, .root.capture .tpanel { visibility: hidden !important; }
    .mlayer { position: fixed; inset: 0; pointer-events: none; }
    .mlayer > div { position: fixed; box-sizing: border-box; pointer-events: none; }
    .mlayer .box { border: 1px solid #0d99ff; }
    .mlayer .box.anchor { border: 1.5px solid #0d99ff; background: rgba(13,153,255,.06); }
    .mlayer .pad { background: rgba(98,200,110,.28); }
    .mlayer .mar { background: rgba(246,166,80,.28); }
    .mlayer .ln { background: #f24822; }
    .mlayer .guide { border: 0 dashed #f24822; opacity: .8; }
    .mlayer .align { border: 0 dashed #0d99ff; opacity: .85; }
    .mlayer .lbl { padding: 1px 5px; border-radius: 4px; background: #f24822; color: #fff; font: 600 11px/16px -apple-system, sans-serif; white-space: nowrap; transform: translate(-50%, -50%); font-variant-numeric: tabular-nums; }
    .mlayer .lbl.size { background: #0d99ff; transform: translate(-50%, 0); }
    .mlayer .lbl.padl { background: #2f9e44; font-size: 10.5px; line-height: 14px; padding: 0 4px; }
    .mlayer .lbl.marl { background: #e8590c; font-size: 10.5px; line-height: 14px; padding: 0 4px; }
    .qrbox { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 10px 10px 6px; width: 236px; white-space: normal; }
    .qrbox .code { width: 196px; height: 196px; border-radius: 6px; overflow: hidden; background: #fff; }
    .qrbox .code svg { width: 100%; height: 100%; display: block; }
    .qrbox .url { font: 11.5px/1.35 ui-monospace, Menlo, monospace; color: #ececec; text-align: center; word-break: break-all; user-select: text; -webkit-user-select: text; }
    .qrbox .hint { color: #8a8a90; font-size: 11px; text-align: center; }
    .qrbox .warn { color: #f5b971; font-size: 11.5px; line-height: 1.4; }
    .abar input { all: unset; flex: 1; min-width: 80px; padding: 5px 8px; background: #151517; border: 1px solid #3a3a3d; border-radius: 7px; color: #fff; font: inherit; }
    .abar input:focus { border-color: #d97757; }
  `;

  let host = null;
  let root = null; // the .root element inside the shadow
  let bar = null;
  let dot = null;
  let pop = null;
  let toastEl = null;
  let awayEl = null;
  let acur = null; // Claude's pointer
  let sbar = null;
  const sw = {}; // width sweep controls
  const SPEEDS = [0.25, 0.5, 1, 2, 4];
  let state = { picking: false, errors: 0, multi: { on: false }, devtools: false, scheme: "", device: "", prefs: {}, bridge: true };
  const docked = () => !!document.querySelector('meta[name="cb-shell"]');
  const shell = () => window.__cbShell || null;

  // ---------- mounting ----------
  function mount() {
    if (host && host.isConnected) return;
    if (!document.documentElement) return;
    host = document.createElement("cb-browser-ui");
    host.setAttribute("popover", "manual");
    host.style.cssText =
      "all:initial !important; position:fixed !important; inset:0 auto auto 0 !important; width:0 !important; height:0 !important; margin:0 !important; padding:0 !important; border:0 !important; background:transparent !important; overflow:visible !important; display:block !important; pointer-events:none !important; z-index:2147483647 !important;";
    // Clicks and keys on the toolbar are ours: they don't bubble on to the page
    // (whose outside-click handlers would close its menus).
    for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "touchstart", "touchend", "keydown", "keyup", "keypress", "focusin", "focusout", "wheel"]) host.addEventListener(t, e => e.stopPropagation());
    const sr = host.attachShadow({ mode: "closed" });
    sr.innerHTML = `<style>${CSS}</style><div class="root"></div>`;
    root = sr.querySelector(".root");
    document.documentElement.appendChild(host);
    raise();
    build();
  }

  // The top layer keeps us above the page's own stacking; showing again moves
  // us back to the top after the page opens its own popover or dialog.
  function raise() {
    try {
      if (host.matches(":popover-open")) host.hidePopover();
      host.showPopover();
    } catch {}
  }

  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  function button(icon, title, onclick) {
    const b = el("button", "b", ICONS[icon]);
    b.title = title;
    b.onclick = e => {
      e.stopPropagation();
      onclick(b, e);
    };
    return b;
  }

  const btns = {};
  function build() {
    root.replaceChildren();
    bar = el("div", "bar" + (docked() ? " docked" : ""));
    if (!docked()) {
      const grip = el("div", "grip", ICONS.grip);
      grip.title = "Drag to move the toolbar";
      bindDrag(grip);
      bar.append(grip);
    }
    const k = isMac ? "⌥⇧" : "Alt+Shift+";
    btns.pick = button("pick", `Pick an element for Claude (${k}P). While picking: ↑ widens to the parent, ↓ narrows back, Shift-click keeps picking, Esc cancels.`, () => {
      if (tweak.on && !setTweak(false)) return;
      send({ a: "pick", on: !state.picking });
    });
    btns.annotate = button("annotate", `Mark up the page for Claude: draw rectangles or arrows, add a note, send (${k}S)`, () => {
      if (tweak.on && !setTweak(false)) return;
      setAnnotate(!annot.on);
    });
    btns.tweak = button("tweak", "", () => setTweak(!tweak.on));
    btns.multi = button("multi", `Side by side: mobile, tablet and desktop in this tab (${k}M)`, () => {
      if (tweak.on && !setTweak(false)) return;
      send({ a: "multi", on: !(state.multi && state.multi.on) });
    });
    btns.errors = el("button", "errs");
    btns.errors.onclick = e => {
      e.stopPropagation();
      toggleErrors();
    };
    btns.mocks = el("button", "mocks");
    btns.mocks.onclick = e => {
      e.stopPropagation();
      toggleMocks();
    };
    btns.measure = button("measure", "Measure (or hold ⌥): hover for size, padding and margin; click an element, then hover another for the distance between them. Hold Shift to run the element's edges across the page and check what lines up with it. Esc clears.", () => {
      if (tweak.on && !setTweak(false)) return;
      setMeasure(!measure.on);
    });
    btns.phone = button("phone", "Open on my phone: a QR code of this page with localhost swapped for this Mac's network address", b => togglePhone(b));
    btns.fill = button("fill", "Fill this form with test data (the form you used last, else the biggest one on the page)", b => toggleFill(b));
    btns.sweep = button("sweep", "Sweep device sizes: the page goes from the window's size through common laptop, tablet and phone sizes (width and height) down to the first iPhone SE, 320×568", () => send({ a: "sweep", cmd: state.sweep && state.sweep.on ? "stop" : "start" }));
    btns.shot = button("shot", "Screenshot to the clipboard (also saved in ~/.sidepick/screenshots)", async () => {
      const r = await send({ a: "screenshot" });
      if (r && r.error) toast(r.error);
      else if (r) toast(r.copied ? `Screenshot copied — paste it into the ${agentName()} prompt` : `Screenshot saved: ${r.path}`);
    });
    // Which coding agent's chat gets picks, marks and errors: a menu of the
    // agents the editor knows (Claude Code, Codex, …) with what each one is.
    btns.agent = el("button", "agent");
    btns.agent.onclick = e => {
      e.stopPropagation();
      toggleAgents();
    };
    btns.more = button("more", "More: reload, DevTools, device size, appearance, clear site data, restart…", b => toggleMenu(b));
    bar.append(btns.pick, btns.annotate, ...(docked() ? [] : [btns.tweak]), btns.multi, ...(docked() ? [] : [btns.measure, btns.fill, btns.sweep]), btns.phone, el("span", "sep"), btns.agent, btns.mocks, btns.errors, btns.shot, btns.more);
    dot = el("button", "collapsed", ICONS.dot);
    dot.title = "Show the Sidepick toolbar";
    dot.onclick = e => {
      e.stopPropagation();
      setCollapsed(false);
    };
    toastEl = el("div", "toast");
    // Shown while Claude works in another (background) tab than this one.
    awayEl = el("div", "away" + (docked() ? " docked" : ""), '<i class="pulse"></i><span class="txt"></span>');
    const awayBtn = (label, cls, title, a) => {
      const b = el("button", cls);
      b.textContent = label;
      b.title = title;
      b.onclick = e => {
        e.stopPropagation();
        send({ a });
      };
      awayEl.append(b);
    };
    awayBtn("Show", "go", "Bring the agent's tab in view", "showAgentTab");
    awayBtn("Work here", "", "The agent continues in this tab instead", "workHere");
    acur = null;
    buildSweep();
    mlayer = el("div", "mlayer");
    root.append(mlayer, bar, sbar, dot, toastEl, awayEl);
    if (tweak.on && tweak.layer) {
      // The toolbar was rebuilt under a new root: the tweak UI moves with it.
      root.insertBefore(tweak.layer, bar);
      root.append(tweak.panel, tweak.tbar);
      if (T()) T().init({ probeParent: root, onChange: tweakChanged });
    }
    render();
    place();
  }

  function render() {
    if (!bar) return;
    const multiOn = !!(state.multi && state.multi.on);
    btns.pick.classList.toggle("on", !!state.picking);
    btns.annotate.classList.toggle("on", annot.on);
    btns.tweak.classList.toggle("on", tweak.on);
    btns.multi.classList.toggle("on", multiOn);
    renderSweep();
    btns.measure.classList.toggle("on", measure.on);
    renderMocks();
    const n = state.errors || 0;
    btns.errors.classList.toggle("show", n > 0);
    btns.errors.textContent = n > 99 ? "99+" : String(n);
    const who = agentName();
    btns.errors.title = `${n} error${n === 1 ? "" : "s"} on this page — click to send to ${who}`;
    // Shown once the editor has reported its agents (an older extension doesn't).
    const ag = state.agent || {};
    btns.agent.classList.toggle("show", (ag.options || []).some(o => o.kind));
    btns.agent.classList.toggle("open", popFor === "agents");
    btns.agent.replaceChildren();
    const to = el("span", "to");
    to.textContent = "to";
    btns.agent.append(to, document.createTextNode(` ${who} `), el("span", "", ICONS.caret));
    btns.agent.title = `Picks, marked screenshots and errors go to ${who}. Click to choose another agent.`;
    btns.pick.title = btns.pick.title.replace(/^Pick an element for .+? \(/, `Pick an element for ${who} (`);
    btns.annotate.title = btns.annotate.title.replace(/^Mark up the page for .+?:/, `Mark up the page for ${who}:`);
    btns.tweak.title = `Tweak: change text, type, colours, spacing, borders and corners by hand, with the values your project's CSS has, then send the changes to ${who} to make them in the code`;
    if (tweak.on && tweak.btn.send) tweak.btn.send.textContent = `Send to ${who}`;
    if (awayEl) {
      // A Claude chat has this tab to itself (several chats at once), or Claude
      // works in a background tab while this one is in view.
      const owned = state.owned || "";
      awayEl.classList.toggle("show", !!(owned || state.away));
      awayEl.classList.toggle("own", !!owned);
      const txt = awayEl.querySelector(".txt");
      const b = document.createElement("b");
      if (owned) {
        txt.textContent = "";
        b.textContent = owned;
        txt.append(b, " is working in this tab");
        txt.title = state.ownedSub
          ? `${owned} works in this tab on its own, so it doesn't get in the way of you, its chat or other subagents. The tab closes when the subagent finishes. Your picks and marks here still reach ${agentName()}.`
          : `${owned} works in this tab on its own, so it doesn't get in the way of the other chat. Your picks and marks here still reach ${agentName()}.`;
      } else {
        txt.textContent = `${state.awayAgent || "An agent"} is working in another tab: `;
        b.textContent = state.away || "";
        txt.append(b);
        txt.title = state.away || "";
      }
      const who = state.awayAgent || "the agent";
      const [show, here] = awayEl.querySelectorAll("button");
      if (show) show.title = `Bring ${state.awayAgent ? `${who}'s` : "the agent's"} tab in view`;
      if (here) here.title = `${state.awayAgent || "The agent"} continues in this tab instead`;
    }
    const collapsed = !docked() && !!(state.prefs && state.prefs.collapsed);
    bar.classList.toggle("hidden", collapsed);
    dot.style.display = collapsed ? "flex" : "none";
    if (docked() && shell() && shell().setBarWidth) shell().setBarWidth(bar.offsetWidth);
  }

  // ---------- width sweep controls ----------
  function buildSweep() {
    sbar = el("div", "sbar");
    sbar.addEventListener("pointerdown", e => e.stopPropagation());
    sw.w = el("span", "w");
    sw.w.title = "Page size (CSS px)";
    sw.dev = el("span", "dev");
    sw.play = button("pause", "Pause / resume", () => {
      const s = state.sweep || {};
      send({ a: "sweep", cmd: s.paused || s.done ? "resume" : "pause" });
    });
    sw.replay = button("replay", "Start again from the window's width", () => send({ a: "sweep", cmd: "replay" }));
    sw.slower = button("pause", "Slower", () => setSpeed(-1));
    sw.slower.innerHTML = '<span class="pm">−</span>';
    sw.spd = el("span", "spd");
    sw.spd.title = "Speed (kept for next time)";
    sw.faster = button("pause", "Faster", () => setSpeed(1));
    sw.faster.innerHTML = '<span class="pm">+</span>';
    sw.close = button("close", "Back to the window's width", () => send({ a: "sweep", cmd: "stop" }));
    const info = el("div", "info");
    info.append(sw.w, sw.dev);
    const row = el("div", "row");
    row.append(sw.play, sw.replay, el("span", "sep"), sw.slower, sw.spd, sw.faster, el("span", "sep"), sw.close);
    sbar.append(info, row);
  }

  const speedNow = () => {
    const v = Number(state.prefs && state.prefs.sweepSpeed);
    return SPEEDS.includes(v) ? v : 1;
  };

  function setSpeed(dir) {
    const i = SPEEDS.indexOf(speedNow());
    const v = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + dir))];
    state.prefs = { ...(state.prefs || {}), sweepSpeed: v };
    renderSweep();
    send({ a: "sweep", cmd: "speed", speed: v });
  }

  function renderSweep() {
    if (!sbar) return;
    const s = state.sweep || {};
    const on = !!s.on && !docked();
    btns.sweep.classList.toggle("on", on);
    sbar.classList.toggle("show", on);
    if (!on) return;
    sw.play.innerHTML = ICONS[s.paused || s.done ? "play" : "pause"];
    sw.play.title = s.done ? "Start again" : s.paused ? "Resume" : "Pause";
    const v = speedNow();
    sw.spd.textContent = (v === 0.25 ? "¼" : v === 0.5 ? "½" : String(v)) + "×";
    sw.slower.disabled = v === SPEEDS[0];
    sw.faster.disabled = v === SPEEDS[SPEEDS.length - 1];
    sw.w.textContent = `${innerWidth} × ${innerHeight}`;
    sw.dev.textContent = s.label || "";
    placeSweep();
  }

  // Above the toolbar when there's room, else below it.
  function placeSweep() {
    if (!sbar || !sbar.classList.contains("show") || !bar) return;
    const r = bar.getBoundingClientRect();
    const w = sbar.offsetWidth;
    const h = sbar.offsetHeight;
    const left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 6 >= 6 ? r.top - h - 6 : Math.min(innerHeight - h - 6, r.bottom + 6);
    sbar.style.left = Math.round(left) + "px";
    sbar.style.top = Math.round(top) + "px";
  }

  // ---------- position (floating bar) ----------
  function place() {
    if (!bar) return;
    if (docked()) return;
    const p = (state.prefs && state.prefs.pos) || { fx: 0.5, fy: 1 };
    const w = bar.offsetWidth || 260;
    const h = bar.offsetHeight || 38;
    const left = Math.round(Math.max(6, Math.min(innerWidth - w - 6, p.fx * innerWidth - w / 2)));
    const top = Math.round(Math.max(6, Math.min(innerHeight - h - 6, p.fy * innerHeight - h / 2)));
    bar.style.left = left + "px";
    bar.style.top = top + "px";
    // The collapsed dot sits where the bar's grip was.
    dot.style.left = Math.max(6, Math.min(innerWidth - 36, left)) + "px";
    dot.style.top = Math.max(6, Math.min(innerHeight - 36, top + (h - 30) / 2)) + "px";
    placeSweep();
  }

  function bindDrag(grip) {
    let start = null;
    grip.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const r = bar.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      closePop();
    });
    grip.addEventListener("pointermove", e => {
      if (!start) return;
      const w = bar.offsetWidth;
      const h = bar.offsetHeight;
      const left = Math.max(6, Math.min(innerWidth - w - 6, start.left + e.clientX - start.x));
      const top = Math.max(6, Math.min(innerHeight - h - 6, start.top + e.clientY - start.y));
      bar.style.left = left + "px";
      bar.style.top = top + "px";
      placeSweep();
    });
    const end = () => {
      if (!start) return;
      start = null;
      const r = bar.getBoundingClientRect();
      const pos = { fx: (r.left + r.width / 2) / innerWidth, fy: (r.top + r.height / 2) / innerHeight };
      state.prefs = { ...(state.prefs || {}), pos };
      send({ a: "prefs", prefs: state.prefs });
      place();
    };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  }

  function setCollapsed(on) {
    state.prefs = { ...(state.prefs || {}), collapsed: !!on };
    send({ a: "prefs", prefs: state.prefs });
    closePop();
    render();
    place();
  }

  // ---------- popups (menu, error list) ----------
  let popFor = null;
  function closePop() {
    if (pop) pop.remove();
    pop = null;
    popFor = null;
    if (btns.agent) btns.agent.classList.remove("open");
  }

  function openPop(anchor, kids, kind) {
    closePop();
    pop = el("div", "pop");
    pop.append(...kids);
    if (kind === "agents") pop.classList.add("agents");
    if (kind === "menu") pop.classList.add("menu");
    root.append(pop);
    popFor = kind;
    placePop(anchor);
  }

  function placePop(anchor) {
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const below = r.bottom + 6 + h < innerHeight || r.top < h + 12;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    pop.style.top = (below ? Math.min(innerHeight - h - 8, r.bottom + 6) : Math.max(8, r.top - h - 6)) + "px";
  }

  function item(label, hint, run, checked) {
    const b = el("button", "mi" + (checked ? " checked" : ""));
    const l = el("span");
    l.textContent = label;
    const h = el("span", "hint");
    h.textContent = hint || "";
    b.append(l, h);
    b.onclick = e => {
      e.stopPropagation();
      closePop();
      run();
    };
    return b;
  }
  const msep = () => el("div", "msep");
  const mhead = t => {
    const d = el("div", "mhead");
    d.textContent = t;
    return d;
  };

  const DEVICES = [
    ["", "Fit the window"],
    ["375x667m", "iPhone SE · 375×667"],
    ["393x852m", "iPhone 15 · 393×852"],
    ["412x915m", "Pixel 8 · 412×915"],
    ["820x1180m", "iPad Air · 820×1180"],
    ["1280x800", "Laptop · 1280×800"],
    ["1440x900", "Desktop · 1440×900"],
  ];

  // ---------- measure: sizes, padding, margin and distances ----------
  let mlayer = null;
  const measure = { on: false, alt: false, shift: false, anchor: null, x: -1, y: -1, raf: 0, cursor: null };
  const measuring = () => measure.on || measure.alt;

  function setMeasure(on) {
    measure.on = !!on;
    if (!measuring()) measure.anchor = null;
    if (measure.on && !measure.cursor) {
      measure.cursor = document.createElement("style");
      measure.cursor.textContent = "html, html * { cursor: crosshair !important; }";
      (document.head || document.documentElement).appendChild(measure.cursor);
    } else if (!measure.on && measure.cursor) {
      measure.cursor.remove();
      measure.cursor = null;
    }
    render();
    loopMeasure();
  }
  function setAlt(on) {
    if (measure.alt === on) return;
    measure.alt = on;
    if (!measuring()) measure.anchor = null;
    loopMeasure();
  }

  // The element under the pointer, inside open shadow roots too; never our own UI.
  function hitAt(x, y) {
    let e = document.elementFromPoint(x, y);
    if (!e || e === host) return null;
    for (let i = 0; i < 10 && e.shadowRoot; i++) {
      const inner = e.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === e) break;
      e = inner;
    }
    return e;
  }

  function loopMeasure() {
    cancelAnimationFrame(measure.raf);
    if (!measuring()) {
      if (mlayer) mlayer.replaceChildren();
      return;
    }
    const tick = () => {
      drawMeasure();
      if (measuring()) measure.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  const fmt = v => String(Math.round(v * 10) / 10);
  function drawMeasure() {
    if (!mlayer) return;
    const parts = [];
    const div = (cls, x, y, w, h, extra) => {
      const d = document.createElement("div");
      d.className = cls;
      d.style.left = x + "px";
      d.style.top = y + "px";
      if (w != null) d.style.width = Math.max(0, w) + "px";
      if (h != null) d.style.height = Math.max(0, h) + "px";
      if (extra) Object.assign(d.style, extra);
      parts.push(d);
      return d;
    };
    const label = (text, x, y, cls = "lbl") => {
      const d = div(cls, x, y);
      d.textContent = text;
    };
    if (measure.anchor && !measure.anchor.isConnected) measure.anchor = null;
    const H = measure.x >= 0 ? hitAt(measure.x, measure.y) : null;
    const A = measure.anchor;
    // Shift held: the four edges of the element under the pointer run on across
    // the window as dashed lines, to see what else lines up with it. They sit
    // on the element's own outermost pixels, like the box drawn over them.
    const G = measure.shift ? H || A : null;
    if (G) {
      const g = G.getBoundingClientRect();
      div("align", g.left, 0, 0, innerHeight, { borderLeftWidth: "1px" });
      div("align", g.right - 1, 0, 0, innerHeight, { borderLeftWidth: "1px" });
      div("align", 0, g.top, innerWidth, 0, { borderTopWidth: "1px" });
      div("align", 0, g.bottom - 1, innerWidth, 0, { borderTopWidth: "1px" });
    }
    if (H && (!A || H === A)) {
      // One element: its box, padding (green) and margin (orange), and its size.
      const r = H.getBoundingClientRect();
      const cs = getComputedStyle(H);
      const n = p => Math.max(0, parseFloat(cs[p]) || 0);
      const [mt, mr, mb, ml] = ["marginTop", "marginRight", "marginBottom", "marginLeft"].map(n);
      const [bt, br, bb, bl] = ["borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"].map(n);
      const [pt, pr, pb, pl] = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].map(n);
      div("mar", r.left - ml, r.top - mt, r.width + ml + mr, mt);
      div("mar", r.left - ml, r.bottom, r.width + ml + mr, mb);
      div("mar", r.left - ml, r.top, ml, r.height);
      div("mar", r.right, r.top, mr, r.height);
      const ix = r.left + bl;
      const iy = r.top + bt;
      const iw = r.width - bl - br;
      const ih = r.height - bt - bb;
      div("pad", ix, iy, iw, pt);
      div("pad", ix, iy + ih - pb, iw, pb);
      div("pad", ix, iy + pt, pl, ih - pt - pb);
      div("pad", ix + iw - pr, iy + pt, pr, ih - pt - pb);
      div("box" + (H === A ? " anchor" : ""), r.left, r.top, r.width, r.height);
      // Each side's padding and margin, in the middle of its band.
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const side = (v, x, y, cls) => v >= 0.5 && label(fmt(v), x, y, "lbl " + cls);
      // A band too thin for its label: margin labels move out, padding labels in, so they never overlap.
      side(mt, cx, Math.min(r.top - mt / 2, r.top - 8), "marl");
      side(mb, cx, Math.max(r.bottom + mb / 2, r.bottom + 8), "marl");
      side(ml, Math.min(r.left - ml / 2, r.left - 11), cy, "marl");
      side(mr, Math.max(r.right + mr / 2, r.right + 11), cy, "marl");
      side(pt, cx, Math.max(iy + pt / 2, iy + 8), "padl");
      side(pb, cx, Math.min(iy + ih - pb / 2, iy + ih - 8), "padl");
      side(pl, Math.max(ix + pl / 2, ix + 11), cy, "padl");
      side(pr, Math.min(ix + iw - pr / 2, ix + iw - 11), cy, "padl");
      // The size, outside the margin so the labels don't overlap.
      const out = Math.max(mb, mb >= 0.5 ? 16 : 0);
      const outTop = Math.max(mt, mt >= 0.5 ? 16 : 0);
      const below = r.bottom + out + 22 < innerHeight;
      label(`${fmt(r.width)} × ${fmt(r.height)}`, cx, below ? r.bottom + out + 4 : Math.max(2, r.top - outTop - 20), "lbl size");
    } else if (H && A) {
      // Two elements: the distances between them (or from the inner to the outer one).
      const a = A.getBoundingClientRect();
      const h = H.getBoundingClientRect();
      div("box anchor", a.left, a.top, a.width, a.height);
      div("box", h.left, h.top, h.width, h.height);
      const hline = (x1, x2, y) => {
        if (x2 - x1 < 0.5) return;
        div("ln", x1, y, x2 - x1, 1);
        label(fmt(x2 - x1), (x1 + x2) / 2, y);
      };
      const vline = (y1, y2, x) => {
        if (y2 - y1 < 0.5) return;
        div("ln", x, y1, 1, y2 - y1);
        label(fmt(y2 - y1), x, (y1 + y2) / 2);
      };
      const inside = (i, o) => i.left >= o.left - 0.5 && i.right <= o.right + 0.5 && i.top >= o.top - 0.5 && i.bottom <= o.bottom + 0.5;
      const pair = inside(a, h) ? [a, h] : inside(h, a) ? [h, a] : null;
      if (pair) {
        const [i, o] = pair;
        const cx = i.left + i.width / 2;
        const cy = i.top + i.height / 2;
        vline(o.top, i.top, cx);
        vline(i.bottom, o.bottom, cx);
        hline(o.left, i.left, cy);
        hline(i.right, o.right, cy);
      } else {
        const oy1 = Math.max(a.top, h.top);
        const oy2 = Math.min(a.bottom, h.bottom);
        const ox1 = Math.max(a.left, h.left);
        const ox2 = Math.min(a.right, h.right);
        const ay = a.top + a.height / 2;
        const ax = a.left + a.width / 2;
        // Side by side: the horizontal gap, at their shared height (or the anchor's middle).
        if (a.right <= h.left || h.right <= a.left) {
          const [x1, x2, edge] = a.right <= h.left ? [a.right, h.left, h.left] : [h.right, a.left, h.right];
          const y = oy2 > oy1 ? (oy1 + oy2) / 2 : ay;
          hline(x1, x2, y);
          if (!(oy2 > oy1)) div("guide", edge, Math.min(y, h.top), 0, Math.abs((y < h.top ? h.top : h.bottom) - y), { borderLeftWidth: "1px" });
        }
        // Above each other: the vertical gap.
        if (a.bottom <= h.top || h.bottom <= a.top) {
          const [y1, y2, edge] = a.bottom <= h.top ? [a.bottom, h.top, h.top] : [h.bottom, a.top, h.bottom];
          const x = ox2 > ox1 ? (ox1 + ox2) / 2 : ax;
          vline(y1, y2, x);
          if (!(ox2 > ox1)) div("guide", Math.min(x, h.left), edge, Math.abs((x < h.left ? h.left : h.right) - x), 0, { borderTopWidth: "1px" });
        }
      }
    } else if (A) {
      const a = A.getBoundingClientRect();
      div("box anchor", a.left, a.top, a.width, a.height);
    }
    mlayer.replaceChildren(...parts);
  }

  window.addEventListener(
    "pointermove",
    e => {
      measure.x = e.clientX;
      measure.y = e.clientY;
      measure.shift = e.shiftKey;
    },
    true
  );
  // While measuring, a click picks the element to measure from instead of reaching the page.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu"]) {
    window.addEventListener(
      type,
      e => {
        if (!measuring() || e.composedPath().includes(host)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (type === "click") {
          const t = hitAt(e.clientX, e.clientY);
          measure.anchor = t && t !== measure.anchor ? t : null;
        }
      },
      true
    );
  }
  window.addEventListener(
    "keydown",
    e => {
      if (e.key === "Shift") measure.shift = true; // while measuring: alignment lines
      if (e.key === "Alt" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.repeat && !tweak.on) setAlt(true);
      else if (e.key !== "Alt" && e.key !== "Shift" && measure.alt) setAlt(false); // ⌥ was part of a shortcut or a character
      if (e.key === "Escape" && measuring()) {
        if (measure.anchor) measure.anchor = null;
        else setMeasure(false);
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
  window.addEventListener(
    "keyup",
    e => {
      if (e.key === "Alt") setAlt(false);
      if (e.key === "Shift") measure.shift = false;
    },
    true
  );
  window.addEventListener("blur", () => {
    setAlt(false);
    measure.shift = false;
  });

  // ---------- open on my phone ----------
  async function togglePhone(anchor) {
    if (popFor === "phone") return closePop();
    const r = await send({ a: "phone" });
    if (!r || r.error) return toast((r && r.error) || "Couldn't make a link for this page");
    const box = el("div", "qrbox");
    const code = el("div", "code", r.svg); // our own SVG, made by the engine
    const url = el("div", "url");
    url.textContent = r.url;
    const hint = el("div", "hint");
    hint.textContent = r.lan ? "Scan with the phone's camera (same Wi-Fi)" : "Scan with the phone's camera";
    box.append(code, url, hint);
    if (r.warn) {
      const w = el("div", "warn");
      w.textContent = r.warn;
      box.append(w);
    }
    openPop(anchor, [box, msep(), item("Copy this address", "", () => send({ a: "copyText", text: r.url }).then(ok => ok && toast("Address copied")))], "phone");
  }

  // ---------- fill this form ----------
  let lastField = null; // the form field used last: its form gets filled
  document.addEventListener(
    "focusin",
    e => {
      const t = e.composedPath()[0];
      if (t && t.matches && t.matches("input, textarea, select")) lastField = t;
    },
    true
  );
  function runFill(mode) {
    if (!window.__cbFill) return toast("Form filling isn't loaded on this page; reload it");
    const r = window.__cbFill(mode, lastField);
    if (!r.total) return toast("No form fields on this page");
    toast(mode === "clear" ? `Cleared ${r.filled} field${r.filled === 1 ? "" : "s"}` : `Filled ${r.filled} of ${r.total} field${r.total === 1 ? "" : "s"}`);
  }
  function toggleFill(anchor) {
    if (popFor === "fill") return closePop();
    openPop(anchor, [
      item("Fill with test data", "", () => runFill("valid")),
      item("Fill with long text", "", () => runFill("long")),
      item("Clear the form", "", () => runFill("clear")),
    ], "fill");
  }

  function toggleMenu(anchor) {
    if (popFor === "menu") return closePop();
    const m = isMac ? "⌘" : "Ctrl+";
    const kids = [
      item("Reload, ignoring the cache", `${m}⇧R`, () => send({ a: "hardReload" })),
      item("Copy page address", "", () => send({ a: "copyUrl" }).then(r => r && toast("Address copied"))),
      // Chrome's own DevTools for the tab: one panel for every pane of side by side.
      item("DevTools", isMac ? "⌥⌘I" : "F12", () => send({ a: "devtools" }), !!state.devtools),
      msep(),
    ];
    if (!(state.multi && state.multi.on)) {
      kids.push(mhead("Device size"));
      for (const [v, label] of DEVICES) kids.push(item(label, "", () => send({ a: "device", value: v }), (state.device || "") === v));
      kids.push(msep());
    }
    kids.push(
      mhead("Appearance (prefers-color-scheme)"),
      item("System", "", () => send({ a: "scheme", value: "" }), !state.scheme),
      item("Light", "", () => send({ a: "scheme", value: "light" }), state.scheme === "light"),
      item("Dark", "", () => send({ a: "scheme", value: "dark" }), state.scheme === "dark"),
      msep(),
      item("Clear cookies & storage for this site", "", () => send({ a: "clearSite" })),
      item("Restart browser", "", () => send({ a: "restart" }))
    );
    if (!docked()) kids.push(msep(), item("Hide toolbar", isMac ? "⌥⇧T" : "Alt+Shift+T", () => setCollapsed(true)));
    openPop(anchor, kids, "menu");
  }

  // ---------- agent menu ----------
  // The name of the agent picks go to ("Claude Code", "Codex"…).
  function agentName() {
    const a = state.agent || {};
    const o = (a.options || []).find(x => x.id === a.current);
    return o ? o.name : "Claude";
  }

  function toggleAgents() {
    if (popFor === "agents") return closePop();
    const a = state.agent || {};
    const options = a.options || [];
    const choose = id => {
      closePop();
      send({ a: "agent", agent: id });
      // Show it at once; the editor confirms with its next report.
      state.agent = { ...a, current: id };
      render();
    };
    const row = (id, name, kind, by, detail, checked, disabled) => {
      const b = el("button", "arow");
      b.disabled = !!disabled;
      const chk = el("span", "chk");
      chk.textContent = checked ? "✓" : "";
      const n = el("div", "an");
      n.textContent = name;
      if (kind) {
        const k = el("span", "kind");
        k.textContent = kind;
        n.append(k);
      }
      b.append(chk, n);
      if (by) {
        const s = el("div", "by");
        s.textContent = by;
        b.append(s);
      }
      if (detail) {
        const d = el("div", "ad");
        d.textContent = detail;
        b.append(d);
      }
      b.onclick = e => {
        e.stopPropagation();
        if (!b.disabled) choose(id);
      };
      return b;
    };
    const kids = [mhead("Send picks, marked screenshots and errors to")];
    for (const o of options) {
      const by = [o.by, o.ext].filter(Boolean).join(" · ");
      kids.push(row(o.id, o.name, o.kind, by, o.installed ? o.detail : `Not installed. Install the ${o.name} extension${o.ext ? ` (${o.ext})` : ""} to use it.`, a.current === o.id, !o.installed));
    }
    openPop(btns.agent, kids, "agents");
    render();
  }

  async function toggleErrors() {
    if (popFor === "errors") return closePop();
    const m = await send({ a: "errors" });
    if (!m) return;
    const row = (cls, main, sub, run) => {
      const b = el("button", "erow " + cls);
      const a = el("div", "emsg");
      a.textContent = main;
      b.append(a);
      if (sub) {
        const s = el("div", "ewhere");
        s.textContent = sub;
        b.append(s);
      }
      b.onclick = e => {
        e.stopPropagation();
        closePop();
        run();
      };
      return b;
    };
    const kids = [mhead(m.items.length ? `Click an error to send it to ${agentName()}` : "No errors on this page")];
    for (const it of m.items) kids.push(row("err", (it.count > 1 ? `×${it.count}  ` : "") + it.text, it.where || (it.kind === "exception" ? "uncaught exception" : "console.error"), () => sendErrors([it.id])));
    for (const r of m.requests) kids.push(row("req", `${r.status} ${r.method} ${r.url}`, "failed request — sent along with any error", () => sendErrors(null)));
    kids.push(msep());
    if (m.items.length > 1) kids.push(row("act", `Send all ${m.items.length} to ${agentName()}`, "", () => sendErrors(null)));
    kids.push(row("act", "Open DevTools", "", () => send({ a: "devtools", open: true })));
    openPop(btns.errors, kids, "errors");
  }

  // ---------- mocked API calls (browser_mock) ----------
  // The agent set these: the page gets these answers instead of the server's.
  function renderMocks() {
    const list = state.mocks || [];
    btns.mocks.classList.toggle("show", list.length > 0);
    btns.mocks.innerHTML = ICONS.mock;
    btns.mocks.append(document.createTextNode(String(list.length)));
    btns.mocks.title = `${list.length} API call${list.length === 1 ? " is" : "s are"} mocked: this page gets made-up answers instead of the server's. Click to see or remove ${list.length === 1 ? "it" : "them"}.`;
    if (popFor === "mocks") {
      if (list.length) fillMocks(list);
      else closePop();
    }
  }

  function mockKids(list) {
    const kids = [mhead("Mocked API calls: the page gets these answers instead of the server's")];
    for (const m of list) {
      const r = el("div", "mrow");
      const t = el("div", "mtxt");
      const a = el("div", "emsg");
      a.textContent = m.label;
      const w = el("div", "ewhere");
      w.textContent = `set by ${m.who} · caught ${m.hits} request${m.hits === 1 ? "" : "s"}`;
      t.append(a, w);
      const x = el("button", "mx", ICONS.close);
      x.title = "Remove this mock: these requests get the real answer again";
      x.onclick = e => {
        e.stopPropagation();
        send({ a: "unmock", id: m.id });
      };
      r.append(t, x);
      kids.push(r);
    }
    kids.push(msep());
    const all = el("button", "erow act");
    const l = el("div", "emsg");
    l.textContent = list.length > 1 ? `Clear all ${list.length} mocks` : "Clear the mock";
    all.append(l);
    all.onclick = e => {
      e.stopPropagation();
      closePop();
      send({ a: "unmock" });
    };
    kids.push(all);
    return kids;
  }

  // Refreshes the open popover in place (hit counts change while it is open).
  function fillMocks(list) {
    if (!pop) return;
    const key = JSON.stringify(list);
    if (pop.dataset.key === key) return;
    pop.dataset.key = key;
    pop.replaceChildren(...mockKids(list));
    placePop(btns.mocks);
  }

  function toggleMocks() {
    if (popFor === "mocks") return closePop();
    const list = state.mocks || [];
    if (!list.length) return;
    openPop(btns.mocks, mockKids(list), "mocks");
    pop.classList.add("mockpop");
    pop.dataset.key = JSON.stringify(list);
    placePop(btns.mocks);
  }

  async function sendErrors(ids) {
    const r = await send({ a: "sendErrors", ids });
    if (r && r.text) toast(r.text);
  }

  // ---------- toast ----------
  let toastTimer = null;
  function toast(text, ms = 3200) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add("show");
    const anchor = bar && !bar.classList.contains("hidden") ? bar.getBoundingClientRect() : dot ? dot.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight - 40, bottom: innerHeight - 40, width: 0 };
    const w = toastEl.offsetWidth;
    const h = toastEl.offsetHeight;
    const above = anchor.top > h + 16 && !docked();
    toastEl.style.left = Math.max(12, Math.min(innerWidth - w - 12, anchor.left + (anchor.right - anchor.left) / 2 - w / 2)) + "px";
    toastEl.style.top = (above ? anchor.top - h - 8 : anchor.bottom + 8) + "px";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  }

  // ---------- mark-up: draw on the page, send the picture to Claude ----------
  const ACCENT = "#e5484d";
  const annot = { on: false, tool: "rect", marks: [], draft: null, pane: null, layer: null, svg: null, abar: null, note: null, sendBtn: null };

  function setAnnotate(on) {
    if (on === annot.on) return;
    annot.on = !!on;
    annot.marks = [];
    annot.draft = null;
    annot.pane = null;
    closePop();
    if (annot.layer) annot.layer.remove();
    if (annot.abar) annot.abar.remove();
    annot.layer = annot.abar = null;
    if (on) {
      if (state.picking) send({ a: "pick", on: false });
      buildAnnot();
    }
    render();
  }

  function buildAnnot() {
    const layer = el("div", "layer");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    layer.append(svg);
    const abar = el("div", "abar");
    const tools = [];
    const tool = (t, label, title) => {
      const c = el("button", "chip" + (annot.tool === t ? " on" : ""));
      c.textContent = label;
      c.title = title;
      c.onclick = () => {
        annot.tool = t;
        for (const x of tools) x.classList.toggle("on", x === c);
        annot.note.focus();
      };
      tools.push(c);
      return c;
    };
    const note = el("input");
    note.placeholder = docked() ? "Drag inside a pane to mark it (⌥ = arrow), then say what should change — Enter sends" : "Drag to mark an area (⌥ = arrow), then say what should change — Enter sends";
    note.spellcheck = false;
    note.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        sendAnnotation();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setAnnotate(false);
      } else if (e.key === "z" && (e.metaKey || e.ctrlKey) && !note.value) {
        e.preventDefault();
        undo();
      }
    });
    for (const t of ["keyup", "keypress", "input"]) note.addEventListener(t, e => e.stopPropagation());
    const undoB = el("button", "chip");
    undoB.textContent = "Undo";
    undoB.onclick = undo;
    const cancel = el("button", "chip");
    cancel.textContent = "Cancel";
    cancel.onclick = () => setAnnotate(false);
    const sendB = el("button", "chip primary");
    sendB.textContent = `Send to ${agentName()}`;
    sendB.disabled = true;
    sendB.onclick = sendAnnotation;
    abar.append(tool("rect", "Rectangle", "Drag to mark an area (hold ⌥ for an arrow)"), tool("arrow", "Arrow", "Drag towards the thing you mean (hold ⌥ for a rectangle)"), note, undoB, cancel, sendB);
    root.insertBefore(layer, bar);
    root.append(abar);
    Object.assign(annot, { layer, svg, abar, note, sendBtn: sendB });
    const w = abar.offsetWidth;
    abar.style.left = Math.round((innerWidth - w) / 2) + "px";
    abar.style.top = (docked() ? 48 : 12) + "px";
    note.focus();

    layer.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.preventDefault();
      let pane = null;
      if (docked()) {
        pane = shell() && shell().paneAt(e.clientX, e.clientY);
        if (!pane) return;
        // One picture per send: marks stay within the pane they started in.
        if (!annot.pane || annot.pane.key !== pane.key) annot.marks = [];
        annot.pane = pane;
      }
      layer.setPointerCapture(e.pointerId);
      const p = clampPt(e.clientX, e.clientY);
      const alt = e.altKey;
      annot.draft = { kind: alt ? (annot.tool === "rect" ? "arrow" : "rect") : annot.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      draw();
    });
    layer.addEventListener("pointermove", e => {
      if (!annot.draft) return;
      const p = clampPt(e.clientX, e.clientY);
      annot.draft.x2 = p.x;
      annot.draft.y2 = p.y;
      draw();
    });
    const end = () => {
      const d = annot.draft;
      annot.draft = null;
      if (!d) return;
      if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 6) {
        annot.marks.push(d.kind === "arrow" ? d : { kind: "rect", x: Math.min(d.x1, d.x2), y: Math.min(d.y1, d.y2), w: Math.abs(d.x2 - d.x1), h: Math.abs(d.y2 - d.y1) });
      }
      draw();
      annot.note.focus();
    };
    layer.addEventListener("pointerup", end);
    layer.addEventListener("pointercancel", end);
    layer.addEventListener("wheel", e => e.preventDefault(), { passive: false });
  }

  function clampPt(x, y) {
    const r = annot.pane ? annot.pane.rect : { x: 0, y: 0, width: innerWidth, height: innerHeight };
    return { x: Math.max(r.x, Math.min(r.x + r.width, x)), y: Math.max(r.y, Math.min(r.y + r.height, y)) };
  }

  function undo() {
    annot.marks.pop();
    draw();
  }

  function draw() {
    if (!annot.svg) return;
    const ns = "http://www.w3.org/2000/svg";
    const g = [];
    const mk = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const paint = (m, i, draft) => {
      const common = { stroke: ACCENT, "stroke-width": 2.5, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
      if (draft) common["stroke-dasharray"] = "6 4";
      let lx;
      let ly;
      if (m.kind === "arrow") {
        const a = Math.atan2(m.y2 - m.y1, m.x2 - m.x1);
        const head = 12;
        g.push(mk("line", { x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, ...common }));
        const pts = [
          [m.x2, m.y2],
          [m.x2 - head * Math.cos(a - 0.45), m.y2 - head * Math.sin(a - 0.45)],
          [m.x2 - head * Math.cos(a + 0.45), m.y2 - head * Math.sin(a + 0.45)],
        ];
        g.push(mk("polygon", { points: pts.map(p => p.join(",")).join(" "), fill: ACCENT }));
        lx = m.x1;
        ly = m.y1;
      } else {
        const r = m.x1 !== undefined ? { x: Math.min(m.x1, m.x2), y: Math.min(m.y1, m.y2), w: Math.abs(m.x2 - m.x1), h: Math.abs(m.y2 - m.y1) } : m;
        g.push(mk("rect", { x: r.x, y: r.y, width: r.w, height: r.h, ...common, fill: "rgba(229,72,77,.08)" }));
        lx = r.x;
        ly = r.y;
      }
      if (draft) return;
      g.push(mk("circle", { cx: lx, cy: ly, r: 10, fill: ACCENT }));
      const t = mk("text", { x: lx, y: ly + 0.5, fill: "#fff", "font-size": 12, "font-weight": 600, "font-family": "-apple-system, BlinkMacSystemFont, sans-serif", "text-anchor": "middle", "dominant-baseline": "central" });
      t.textContent = String(i + 1);
      g.push(t);
    };
    annot.marks.forEach((m, i) => paint(m, i, false));
    if (annot.draft) paint(annot.draft, 0, true);
    annot.svg.replaceChildren(...g);
    if (annot.sendBtn) annot.sendBtn.disabled = !annot.marks.length;
  }

  async function sendAnnotation() {
    if (!annot.marks.length) return toast("Draw a rectangle or an arrow first");
    const marks = annot.marks;
    const pane = annot.pane ? annot.pane.key : null;
    const note = annot.note ? annot.note.value : "";
    if (annot.sendBtn) annot.sendBtn.disabled = true;
    const r = await send({ a: "annotate", marks, note, pane });
    setAnnotate(false);
    if (r && r.text) toast(r.text, 4500);
  }

  // ---------- tweak: change text, size, weight and colour by hand, send the changes ----------
  // The recorder and the project's sizes, weights and colours are in tweak.js
  // (window.__cbTweak); this is what the user sees. A clear layer over the page
  // takes the pointer, so the page gets no clicks and no hover while tweaking.
  const T = () => window.__cbTweak || null;
  const tweak = { on: false, sel: null, also: [], adding: false, tab: "text", drag: null, textSub: "type", space: "padding", sides: { padding: "blrt", margin: "blrt", gap: "xy" }, hov: null, editing: null, layer: null, panel: null, tbar: null, body: null, boxes: null, btn: {}, groups: [], tag: "", raf: 0, moved: false, more: "", swallow: 0, sure: 0 };
  const tweakCount = () => tweak.groups.reduce((a, g) => a + g.rows.length, 0);
  // Everything a change in the panel goes to: the selected element first.
  const tweakTargets = () => [tweak.sel, ...tweak.also].filter(e => e && e.isConnected);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const clipText = (s, n) => {
    s = String(s || "").replace(/\s+/g, " ").trim();
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  };
  const shortName = e => e.tagName.toLowerCase() + (e.classList && e.classList[0] ? "." + clipText(e.classList[0], 16) : "");
  const tagLabel = e => {
    const t = clipText(e.innerText || e.textContent, 30);
    return e.tagName.toLowerCase() + (t ? ` “${t}”` : "");
  };

  // Unsent changes are kept by the engine, so a reload of the page (the dev
  // server's, or the user's) doesn't lose them: they are made again after it.
  const tweakUrl = () => location.href;
  function saveTweaks() {
    clearTimeout(tweak.saveT);
    tweak.saveT = setTimeout(() => {
      if (tweak.on && T() && T().peeking()) return saveTweaks();
      const items = tweak.on && T() ? T().save() : null;
      if (items) send({ a: "tweakSave", url: tweakUrl(), items });
    }, 200);
  }
  async function restoreTweaks() {
    const t = T();
    if (!t || tweak.on || docked()) return;
    const r = await send({ a: "tweakLoad" });
    if (!r || !Array.isArray(r.items) || !r.items.length) return;
    // Only a reload of the page they were made on: coming here from another
    // page, or back to it later, starts clean.
    const nav = performance.getEntriesByType("navigation")[0];
    if (r.url !== tweakUrl() || !nav || nav.type !== "reload") return void send({ a: "tweakSave", url: tweakUrl(), items: [] });
    // Not on top of something the user has started meanwhile.
    const busy = () => tweak.on || docked() || state.picking || annot.on || measure.on;
    // The page may still be building itself: wait until the elements are there
    // and their number has stopped growing.
    let found = -1;
    for (let i = 0; i < 28; i++) {
      await new Promise(res => setTimeout(res, 300));
      const n = t.found(r.items);
      if (document.readyState === "complete" && n === found && (n === r.items.length || i >= 8) && (n > 0 || i >= 27)) break;
      found = n;
    }
    if (busy()) return;
    if (!t.found(r.items)) {
      send({ a: "tweakSave", url: tweakUrl(), items: [] });
      return toast("Your unsent tweaks couldn't be put back: the page is different after the reload", 6000);
    }
    if (!setTweak(true)) return;
    const n = t.restore(r.items);
    const lost = r.items.length - n;
    toast(`Put your unsent tweaks back after the reload${lost ? ` (${plural(lost, "element")} couldn't be found again)` : ""}. Discard drops them.`, 6000);
  }

  // Returns false when it stays as it is (unsent changes are never dropped silently).
  function setTweak(on) {
    on = !!on;
    if (on === tweak.on) return true;
    const t = T();
    if (on) {
      if (docked()) return false;
      if (!t) {
        toast("Tweak isn't loaded on this page; reload it");
        return false;
      }
      if (state.picking) send({ a: "pick", on: false });
      if (annot.on) setAnnotate(false);
      if (measure.on) setMeasure(false);
      closePop();
      tweak.on = true;
      tweak.sel = tweak.hov = null;
      tweak.also = [];
      tweak.adding = false;
      tweak.moved = false;
      buildTweak();
      t.init({ probeParent: root, onChange: tweakChanged });
      renderTweakPanel();
      tweakChanged();
      const tick = () => {
        if (!tweak.on) return;
        drawTweak();
        tweak.raf = requestAnimationFrame(tick);
      };
      tick();
    } else {
      endEdit(true);
      const n = tweakCount();
      if (n) {
        if (t) t.view(false);
        toast(`${plural(n, "change")} not sent yet: send or discard ${n === 1 ? "it" : "them"} first`);
        return false;
      }
      if (t) t.discard();
      tweak.on = false;
      clearTimeout(tweak.saveT);
      send({ a: "tweakSave", url: tweakUrl(), items: [] });
      cancelAnimationFrame(tweak.raf);
      for (const k of ["layer", "panel", "tbar"]) {
        if (tweak[k]) tweak[k].remove();
        tweak[k] = null;
      }
      tweak.sel = tweak.hov = tweak.body = tweak.boxes = tweak.drag = null;
      tweak.also = [];
      tweak.adding = false;
      tweak.groups = [];
      closePop();
    }
    render();
    return true;
  }

  // The element under a point, below our own layer; inside open shadow roots too.
  function hitUnder(x, y) {
    for (let e of document.elementsFromPoint(x, y)) {
      if (e === host) continue;
      for (let i = 0; i < 10 && e.shadowRoot; i++) {
        const inner = e.shadowRoot.elementsFromPoint(x, y).find(n => n !== e && e.shadowRoot.contains(n));
        if (!inner) break;
        e = inner;
      }
      return e === document.documentElement ? null : e;
    }
    return null;
  }

  function buildTweak() {
    const layer = el("div", "tlayer");
    const boxes = { hov: el("div", "thov"), sel: el("div", "tsel"), tag: el("div", "ttag"), done: [], also: [], space: [0, 1, 2, 3].map(() => el("div", "tspace")), into: el("div", "tinto"), drop: el("div", "tdrop"), tip: el("div", "ttip") };
    layer.append(...boxes.space);
    for (const b of [boxes.hov, boxes.sel, boxes.tag, boxes.into, boxes.drop, boxes.tip]) b.style.display = "none";
    layer.append(boxes.hov, boxes.sel, boxes.tag, boxes.into, boxes.drop, boxes.tip);
    const frozen = () => T().state().before;
    // Dragging an element moves it in the page: a press, then the pointer
    // going somewhere. The selected element when the press is on it (so a
    // card can be taken by its text), else the element pressed.
    let press = null;
    const endDrag = () => {
      press = null;
      if (!tweak.drag) return;
      tweak.drag = null;
      layer.classList.remove("dragging");
    };
    layer.addEventListener("pointerdown", e => {
      endDrag();
      if (e.button !== 0 || frozen() || tweak.adding || tweak.editing || tweak.sending) return;
      press = { x: e.clientX, y: e.clientY, id: e.pointerId, hit: hitUnder(e.clientX, e.clientY) };
    });
    layer.addEventListener("pointermove", e => {
      // (The button let go where the layer didn't see it: over the panel, outside the window.)
      if (press && (e.pointerId !== press.id || !(e.buttons & 1))) endDrag();
      if (press && !tweak.drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
        const pick = tweak.sel && press.hit && tweak.sel.contains(press.hit) && T().canMove(tweak.sel) ? tweak.sel : press.hit;
        if (pick && !frozen() && !tweak.editing && T().canMove(pick)) {
          closePop();
          if (pick !== tweak.sel) tweakSelect(pick);
          tweak.drag = { el: pick, at: null, x: e.clientX, y: e.clientY };
          try {
            layer.setPointerCapture(press.id);
          } catch {}
          layer.classList.add("dragging");
        } else press = null;
      }
      if (tweak.drag) {
        tweak.drag.x = e.clientX;
        tweak.drag.y = e.clientY;
        tweak.hov = null;
        return;
      }
      tweak.hov = frozen() ? null : hitUnder(e.clientX, e.clientY);
    });
    layer.addEventListener("pointerup", () => {
      const d = tweak.drag;
      try {
        if (d) {
          // The click that follows the release is not a pick.
          tweak.swallow = Date.now() + 350;
          const at = dropPlace(d);
          if (at && !at.same && d.el.isConnected) T().moveTo(d.el, at.parent, at.next);
        }
      } finally {
        endDrag();
      }
    });
    layer.addEventListener("pointercancel", endDrag);
    layer.addEventListener("pointerleave", () => (tweak.hov = null));
    layer.addEventListener("click", e => {
      if (Date.now() < tweak.swallow) return;
      closePop();
      if (frozen()) return toast("This is the page before your changes. Switch to After to keep editing.");
      tweakSelect(hitUnder(e.clientX, e.clientY));
    });
    layer.addEventListener("dblclick", e => {
      if (frozen()) return;
      const t = hitUnder(e.clientX, e.clientY);
      if (!t) return;
      tweak.adding = false;
      tweakSelect(t);
      startEdit(t);
    });
    layer.addEventListener("contextmenu", e => e.preventDefault());
    // The wheel scrolls the page as usual; a scrolling box inside the page is scrolled by hand.
    layer.addEventListener(
      "wheel",
      e => {
        for (let n = hitUnder(e.clientX, e.clientY); n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
          const cs = getComputedStyle(n);
          const y = /auto|scroll|overlay/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1;
          const x = /auto|scroll|overlay/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1;
          if (!x && !y) continue;
          e.preventDefault();
          n.scrollBy(x ? e.deltaX : 0, y ? e.deltaY : 0);
          return;
        }
      },
      { passive: false }
    );

    // The bar: what applies to all changes.
    const tbar = el("div", "tbar");
    const chip = (label, title, run, cls) => {
      const c = el("button", "chip" + (cls ? " " + cls : ""));
      c.textContent = label;
      c.title = title;
      c.onclick = e => {
        e.stopPropagation();
        run(c);
      };
      return c;
    };
    const b = (tweak.btn = {});
    b.undo = chip("Undo", "Undo the last change", () => {
      endEdit(true);
      T().undo();
    });
    b.redo = chip("Redo", "Redo the change you undid", () => {
      endEdit(true);
      T().redo();
    });
    const seg = el("span", "seg");
    seg.title = "Flip between the page as it was and the page with your changes";
    b.before = chip("Before", "The page as it was", () => {
      endEdit(true);
      closePop();
      T().view(true);
    });
    b.after = chip("After", "The page with your changes", () => T().view(false));
    seg.append(b.before, b.after);
    b.list = chip("", "What you changed. Each change can be taken back on its own.", c => toggleTweakList(c));
    b.discard = chip("Discard", "Throw all changes away: the page goes back to how it was", () => {
      endEdit(false);
      // Asked twice: there is no undo for this one.
      if (Date.now() > tweak.sure) {
        tweak.sure = Date.now() + 3500;
        b.discard.textContent = `Discard ${plural(tweakCount(), "change")}?`;
        b.discard.classList.add("warn");
        setTimeout(() => tweak.on && Date.now() >= tweak.sure && tweakChanged(), 3600);
        return;
      }
      tweak.sure = 0;
      closePop();
      T().discard();
      toast("Changes discarded: the page is as it was");
    });
    b.send = chip("", "Send the changes to your agent to make them in the code. The page then shows what the code renders again.", sendTweaks, "primary");
    b.close = button("close", "Leave Tweak", () => setTweak(false));
    tbar.append(b.undo, b.redo, el("span", "sep"), seg, el("span", "sep"), b.list, b.discard, b.send, b.close);

    // The panel: what applies to the selected element.
    const panel = el("div", "tpanel");
    const head = el("div", "thd");
    head.title = "Drag to move the panel";
    const title = el("span", "tt");
    title.textContent = "Tweak";
    head.append(el("span", "grip", ICONS.grip), title);
    const body = el("div", "tbody");
    panel.append(head, body);
    let start = null;
    head.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.preventDefault();
      head.setPointerCapture(e.pointerId);
      const r = panel.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    });
    head.addEventListener("pointermove", e => {
      if (!start) return;
      tweak.moved = true;
      panel.style.left = Math.max(6, Math.min(innerWidth - panel.offsetWidth - 6, start.left + e.clientX - start.x)) + "px";
      panel.style.top = Math.max(6, Math.min(innerHeight - 60, start.top + e.clientY - start.y)) + "px";
    });
    const end = () => (start = null);
    head.addEventListener("pointerup", end);
    head.addEventListener("pointercancel", end);
    for (const t of ["keydown", "keyup", "keypress", "input"]) panel.addEventListener(t, e => e.stopPropagation());

    root.insertBefore(layer, bar);
    root.append(panel, tbar);
    Object.assign(tweak, { layer, panel, tbar, body, boxes });
    placeTweak();
  }

  // Where the dragged element would land now; null over the toolbars (a
  // release there moves nothing) and where it can't go.
  function dropPlace(d) {
    const top = root.getRootNode().elementFromPoint(d.x, d.y);
    if (top && top !== tweak.layer && !tweak.layer.contains(top)) return null;
    try {
      return T().dropAt(d.el, hitUnder(d.x, d.y), d.x, d.y);
    } catch {
      return null;
    }
  }

  function placeTweak() {
    if (!tweak.tbar) return;
    tweak.tbar.style.left = Math.max(6, Math.round((innerWidth - tweak.tbar.offsetWidth) / 2)) + "px";
    tweak.tbar.style.top = "12px";
    if (tweak.moved) return;
    // Beside the selected element, not over it.
    const p = tweak.panel;
    const w = p.offsetWidth || 276;
    const r = tweak.sel && tweak.sel.isConnected ? tweak.sel.getBoundingClientRect() : null;
    const left = r && r.right > innerWidth - w - 24 && r.left > w + 24;
    p.style.left = (left ? 12 : Math.max(6, innerWidth - w - 12)) + "px";
    p.style.top = "58px";
  }

  function tweakSelect(e) {
    endEdit(true);
    e = e && e.isConnected ? e : null;
    if (tweak.adding && e && tweak.sel) {
      // "Add by clicking" is on: a click adds the element, or takes it out again.
      if (e === tweak.sel) {
        if (tweak.also.length) tweak.sel = tweak.also.shift();
      } else if (tweak.also.includes(e)) tweak.also = tweak.also.filter(x => x !== e);
      else tweak.also.push(e);
    } else {
      tweak.sel = e;
      tweak.also = [];
      if (!e) tweak.adding = false;
    }
    tweak.hov = null;
    renderTweakPanel();
    placeTweak();
  }

  // Outlines: the element under the pointer, the selected one, the changed ones.
  function drawTweak() {
    const bx = tweak.boxes;
    if (!bx) return;
    const put = (box, r) => {
      box.style.display = "block";
      box.style.left = r.left + "px";
      box.style.top = r.top + "px";
      box.style.width = r.width + "px";
      box.style.height = r.height + "px";
    };
    const gone = tweak.groups.filter(g => !g.el.isConnected).length;
    if (gone && !tweak.sending) {
      // The page drew these again as new elements: the changes went with the old ones.
      tweakChanged();
      tweak.groups = tweak.groups.filter(g => g.el.isConnected);
      toast(`The page redrew ${gone === 1 ? "an element you changed, so its changes are" : `${gone} elements you changed, so their changes are`} gone`, 6000);
    }
    if (tweak.sel && !tweak.sel.isConnected) {
      // The page rebuilt this part: what was selected is gone.
      tweak.sel = null;
      renderTweakPanel();
    }
    tweak.layer.style.display = state.picking ? "none" : "";
    // While an element is dragged: the place it would land, as a line; the
    // container that would take it; and in words, by the pointer.
    const d = tweak.drag && tweak.drag.el.isConnected ? tweak.drag : null;
    if (d) {
      // Near the top or the bottom of the window the page scrolls along.
      const pull = d.y < 44 ? -1 : d.y > innerHeight - 44 ? 1 : 0;
      if (pull) scrollBy(0, pull * 14);
      d.at = dropPlace(d);
    }
    const at = d && d.at && !d.at.same ? d.at : null;
    if (at) {
      put(bx.into, at.parent.getBoundingClientRect());
      const l = at.line;
      put(bx.drop, l.across ? { left: l.x - 1.5, top: l.y, width: 3, height: l.len } : { left: l.x, top: l.y - 1.5, width: l.len, height: 3 });
    } else bx.into.style.display = bx.drop.style.display = "none";
    if (d) {
      const text = at ? `Move ${at.text}` : d.at ? "Stays where it is" : "Can't go here";
      if (bx.tip.textContent !== text) bx.tip.textContent = text;
      bx.tip.style.display = "block";
      bx.tip.style.left = Math.max(4, Math.min(innerWidth - bx.tip.offsetWidth - 4, d.x + 14)) + "px";
      bx.tip.style.top = Math.max(4, Math.min(innerHeight - 26, d.y + 18)) + "px";
    } else bx.tip.style.display = "none";
    bx.sel.classList.toggle("moving", !!d);
    // The panel steps aside while something is dragged: what is under it can be dropped on.
    tweak.panel.classList.toggle("tdim", !!d);
    const s = tweak.sel;
    const h = tweak.hov && tweak.hov.isConnected && tweak.hov !== s && !tweak.editing ? tweak.hov : null;
    if (h) put(bx.hov, h.getBoundingClientRect());
    else bx.hov.style.display = "none";
    if (s) {
      const r = s.getBoundingClientRect();
      put(bx.sel, r);
      if (bx.tag.textContent !== tweak.tag) bx.tag.textContent = tweak.tag;
      bx.tag.style.display = "block";
      bx.tag.style.left = Math.max(0, r.left) + "px";
      bx.tag.style.top = (r.top >= 18 ? r.top - 18 : r.bottom) + "px";
    } else bx.sel.style.display = bx.tag.style.display = "none";
    // On the Spacing tab: the element's padding (green) or margin (orange), as Measure draws them.
    const fam = s && tweak.tab === "space" && tweak.space !== "gap" && !tweak.editing ? tweak.space : "";
    if (fam) {
      const cs = getComputedStyle(s);
      const r = s.getBoundingClientRect();
      const v = side => parseFloat(cs.getPropertyValue(`${fam}-${side}`)) || 0;
      const bw = side => (fam === "padding" ? parseFloat(cs.getPropertyValue(`border-${side}-width`)) || 0 : 0);
      const [T0, R0, B0, L0] = ["top", "right", "bottom", "left"].map(v);
      // The box the strips hug: inside the border for padding, the border box for margin.
      const x0 = r.left + bw("left");
      const y0 = r.top + bw("top");
      const x1 = r.right - bw("right");
      const y1 = r.bottom - bw("bottom");
      const rects = fam === "padding" ? [[x0, y0, x1 - x0, T0], [x1 - R0, y0 + T0, R0, y1 - y0 - T0 - B0], [x0, y1 - B0, x1 - x0, B0], [x0, y0 + T0, L0, y1 - y0 - T0 - B0]] : [[x0 - L0, y0 - T0, x1 - x0 + L0 + R0, T0], [x1, y0, R0, y1 - y0], [x0 - L0, y1, x1 - x0 + L0 + R0, B0], [x0 - L0, y0, L0, y1 - y0]];
      bx.space.forEach((d, i) => {
        const q = rects[i];
        d.className = "tspace " + (fam === "padding" ? "pad" : "mar");
        if (q[2] > 0 && q[3] > 0) put(d, { left: q[0], top: q[1], width: q[2], height: q[3] });
        else d.style.display = "none";
      });
    } else bx.space.forEach(d => (d.style.display = "none"));
    if (tweak.also.some(e => !e.isConnected)) {
      tweak.also = tweak.also.filter(e => e.isConnected);
      renderTweakPanel();
    }
    const also = tweak.also.slice(0, 200);
    while (bx.also.length < also.length) {
      const d = el("div", "tsel also");
      tweak.layer.append(d);
      bx.also.push(d);
    }
    bx.also.forEach((d, i) => (also[i] ? put(d, also[i].getBoundingClientRect()) : (d.style.display = "none")));
    tweak.layer.classList.toggle("adding", tweak.adding);
    const els = tweak.groups.map(g => g.el).filter(e => e !== s && !tweak.also.includes(e) && e.isConnected).slice(0, 40);
    while (bx.done.length < els.length) {
      const d = el("div", "tdone");
      tweak.layer.append(d);
      bx.done.push(d);
    }
    bx.done.forEach((d, i) => (els[i] ? put(d, els[i].getBoundingClientRect()) : (d.style.display = "none")));
  }

  // After every change, undo, redo or flip: the bar, and the panel unless the
  // user is typing in it.
  function tweakChanged() {
    if (!tweak.on || !tweak.tbar) return;
    const t = T();
    const st = t.state();
    tweak.groups = t.changes();
    const n = tweakCount();
    const b = tweak.btn;
    b.undo.disabled = !st.canUndo;
    b.redo.disabled = !st.canRedo;
    b.before.classList.toggle("on", st.before);
    b.after.classList.toggle("on", !st.before);
    b.before.disabled = !n;
    b.list.textContent = plural(n, "change");
    b.list.disabled = !n;
    b.discard.disabled = !st.steps;
    if (Date.now() >= tweak.sure) {
      b.discard.textContent = "Discard";
      b.discard.classList.remove("warn");
    }
    b.send.textContent = `Send to ${agentName()}`;
    b.send.disabled = !n;
    // While the changes are on their way, nothing here can change them.
    if (tweak.sending) for (const k of ["send", "discard", "before", "undo", "redo", "list"]) b[k].disabled = true;
    if (popFor === "tweaks") n ? toggleTweakList(b.list, true) : closePop();
    saveTweaks();
    const sr = root.getRootNode();
    const typing = sr.activeElement && sr.activeElement.tagName === "TEXTAREA" && tweak.panel.contains(sr.activeElement);
    if (!typing) renderTweakPanel();
    placeTweak();
  }

  function renderTweakPanel() {
    const body = tweak.body;
    if (!body) return;
    const t = T();
    t.endPreview();
    const st = t.state();
    tweak.panel.classList.toggle("frozen", st.before);
    const kids = [];
    const sec = (name, right) => {
      const s = el("div", "sec");
      const h = el("div", "st");
      const l = el("span");
      l.textContent = name;
      h.append(l);
      if (right) h.append(right);
      s.append(h);
      kids.push(s);
      return s;
    };
    const note = text => {
      const d = el("div", "tnote");
      d.textContent = text;
      return d;
    };
    const cap = text => {
      const d = el("div", "tcap");
      d.textContent = text;
      return d;
    };
    const s = tweak.sel && tweak.sel.isConnected ? tweak.sel : null;
    if (st.before) kids.push(Object.assign(el("div", "tfrozen"), { textContent: "This is the page before your changes. Switch to After to keep editing." }));
    if (!s) {
      tweak.tag = "";
      kids.push(Object.assign(el("div", "tempty"), { textContent: "Click anything on the page to change its text, type, alignment, spacing, fill or border. Drag it to move it. Double-click text to rewrite it in place." }));
      body.replaceChildren(...kids);
      return;
    }
    let o;
    try {
      o = t.options(s);
    } catch (e) {
      kids.push(note("Couldn't read this element's styles: " + e.message));
      body.replaceChildren(...kids);
      return;
    }
    const sr = s.getBoundingClientRect();
    tweak.tag = tweak.tab === "text" ? `${shortName(s)} · ${o.size}px · ${o.weight}` : `${shortName(s)} · ${Math.round(sr.width)}×${Math.round(sr.height)}`;
    const targets = tweakTargets();
    const many = targets.length > 1;
    // Whether all selected elements have the same value now.
    const same = prop => {
      const v = getComputedStyle(s).getPropertyValue(prop);
      return targets.every(e => getComputedStyle(e).getPropertyValue(prop) === v);
    };
    const mixed = prop => (many && !same(prop) ? ` · not the same on all ${targets.length}` : "");

    // Which element: itself and what it sits in, to step outwards.
    const head = el("div", "sec");
    const crumbs = el("div", "crumbs");
    const chain = [];
    for (let e = s; e && e.nodeType === 1 && e !== document.documentElement && chain.length < 4; e = e.parentElement) chain.unshift(e);
    chain.forEach((e, i) => {
      const c = el("button", e === s ? "cur" : "");
      c.textContent = shortName(e);
      c.title = e === s ? "The selected element" : "Select this element instead: it is around the selected one";
      c.onclick = ev => {
        ev.stopPropagation();
        if (e === s) return;
        tweak.adding = false;
        tweakSelect(e);
      };
      crumbs.append(c);
      if (i < chain.length - 1) crumbs.append(Object.assign(el("span"), { textContent: "›" }));
    });
    const what = el("div", "twhat");
    what.textContent = many ? `${targets.length} elements: ${targets.slice(0, 3).map(tagLabel).join(", ")}${targets.length > 3 ? "…" : ""}` : tagLabel(s);
    what.title = many ? targets.map(tagLabel).join("\n") : "";
    head.append(crumbs, what);
    // Several elements at once: the ones like this one, or the ones clicked.
    const sim = t.similar(s);
    const together = el("div", "tgrid ttog");
    const isSet = list => list.length === targets.length && list.every(e => targets.includes(e));
    const setChip = (list, label, title) => {
      if (list.length < 2) return;
      const c = el("button", "tchip" + (isSet(list) ? " on" : ""));
      c.textContent = label;
      c.title = title;
      c.onclick = e => {
        e.stopPropagation();
        tweak.also = isSet(list) ? [] : list.filter(x => x !== s);
        tweak.adding = false;
        renderTweakPanel();
      };
      together.append(c);
    };
    setChip(sim.near, `+ ${sim.near.length - 1} like it nearby`, "Also change the elements next to it that have the same tag and classes (the other links of a menu, the other cards of a row)");
    setChip(sim.page, `+ ${sim.page.length - 1} like it on the page`, "Also change every element on the page with the same tag and classes");
    const add = el("button", "tchip" + (tweak.adding ? " on" : ""));
    add.textContent = tweak.adding ? "Adding: click elements" : "+ Add by clicking";
    add.title = "Turn on, then click other elements on the page to change them together with this one. Click one again to take it out.";
    add.onclick = e => {
      e.stopPropagation();
      tweak.adding = !tweak.adding;
      renderTweakPanel();
    };
    together.append(add);
    if (many) {
      const one = el("button", "tchip");
      one.textContent = "Only this one";
      one.title = "Back to the one element";
      one.onclick = e => {
        e.stopPropagation();
        tweak.also = [];
        tweak.adding = false;
        renderTweakPanel();
      };
      together.append(one);
    }
    head.append(together);
    kids.push(head);

    // Move: its place among the elements beside it, or out of its container.
    // Into another container goes by dragging it there.
    const ms = many ? null : t.moveSteps(s);
    if (ms) {
      const hint = el("span", "tnote");
      hint.textContent = "or drag it on the page";
      const mv = sec("Move", hint);
      const g = el("div", "tseg");
      const step = (label, title, at) => {
        const c = el("button", "tsegb");
        c.textContent = label;
        c.title = title;
        c.disabled = !at;
        c.onclick = e => {
          e.stopPropagation();
          t.moveTo(s, at.parent, at.next, "move");
        };
        g.append(c);
      };
      const up = shortName(ms.parent);
      step("Earlier", ms.earlier ? `Before ${tagLabel(ms.earlier.by)}` : `It is the first in ${up}`, ms.earlier);
      step("Later", ms.later ? `After ${tagLabel(ms.later.by)}` : `It is the last in ${up}`, ms.later);
      step("Out, before", ms.outBefore ? `Out of ${up}: placed just before it` : `It can't leave ${up}`, ms.outBefore);
      step("Out, after", ms.outAfter ? `Out of ${up}: placed just after it` : `It can't leave ${up}`, ms.outAfter);
      mv.append(g, cap(`${ms.index} of ${ms.count} in ${up}${ms.moved ? " · moved" : ""}`));
    }

    // A chip or swatch for a value: with the pointer over it the page shows
    // the value, a click chooses it. make() → [styles, undo key, names].
    const wire = (c, make) => {
      c.onclick = e => {
        e.stopPropagation();
        tweak.clicked = [e.clientX, e.clientY];
        // First the page as it is without the look: what a choice does can
        // depend on what the element has (wrapping ends a one-line cut).
        t.endPreview();
        const [map, key, named] = make();
        t.setStyles(targets, map, key, named);
      };
      // After a click the panel is drawn again and a chip lands under the
      // resting pointer: that is no wish to look at its value (the "+" chip
      // would show the step after the one just chosen).
      c.onmouseenter = e => {
        const at = tweak.clicked;
        if (at && Math.abs(e.clientX - at[0]) + Math.abs(e.clientY - at[1]) < 3) return;
        tweak.clicked = null;
        if (!c.disabled) t.preview(targets, make()[0]);
      };
      c.onmouseleave = () => t.endPreview();
      return c;
    };
    // Swatches of the project's colours for one use; the long rest on request.
    function palette(into, pal, label, key, pick) {
      const group = (list, title) => {
        if (!list.length) return;
        if (title) into.append(Object.assign(el("div", "tsub"), { textContent: title }));
        const g = el("div", "tgrid");
        for (const x of list) {
          const c = el("button", "tsw" + (x.cur ? " on" : "") + (x.used ? " used" : ""));
          c.style.background = x.css;
          c.style.setProperty("--dot", x.c[0] * 0.299 + x.c[1] * 0.587 + x.c[2] * 0.114 > 150 ? "#000" : "#fff");
          c.title = `${x.hex}${x.names ? " · " + x.names : ""}${x.used ? " · in use on this page" : ""}`;
          wire(c, () => pick(x));
          g.append(c);
        }
        into.append(g);
      };
      group(pal.primary, pal.other.length ? label : "");
      const curOther = pal.other.some(x => x.cur);
      const open = tweak.more === key || curOther || !pal.primary.length;
      if (open) group(pal.other, "Other colours in the CSS");
      if (pal.other.length && !curOther && pal.primary.length) {
        const m = el("button", "tmore");
        m.textContent = open ? "Show fewer colours" : `Show ${plural(pal.other.length, "other colour")} from the CSS`;
        m.onclick = e => {
          e.stopPropagation();
          tweak.more = open ? "" : key;
          renderTweakPanel();
        };
        into.append(m);
      }
    }
    // Chips for a list of values; the one all selected sides have is lit.
    function chips(list, label, title, isOn, pick) {
      const g = el("div", "tgrid");
      for (const x of list) {
        const c = el("button", "tchip" + (isOn(x) ? " on" : "") + (title(x) ? "" : " plain"));
        c.textContent = label(x);
        c.title = [`${x.px}px`, title(x)].filter(Boolean).join(" · ");
        wire(c, () => pick(x));
        g.append(c);
      }
      return g;
    }
    const seg = (items, cur, pick) => {
      const d = el("div", "tseg");
      for (const [id, label, title] of items) {
        const c = el("button", "tsegb" + (id === cur ? " on" : ""));
        c.textContent = label;
        if (title) c.title = title;
        c.onclick = e => {
          e.stopPropagation();
          pick(id);
          renderTweakPanel();
        };
        d.append(c);
      }
      return d;
    };
    kids.push(Object.assign(seg([["text", "Text", "Words, font size, weight and colour"], ["space", "Spacing", "Padding, margin and gap"], ["box", "Fill & border", "Background colour, border and corner radius"]], tweak.tab, id => (tweak.tab = id)), { className: "tseg ttabs" }));

    // Spacing: padding, margin and gap, on the steps the project's CSS has.
    function renderSpace() {
      const bo = t.boxOptions(s);
      const fam = tweak.space;
      const head = el("div", "sec");
      head.append(seg([["padding", "Padding", "The room inside the element, around its content"], ["margin", "Margin", "The room around the element"], ["gap", "Gap", "The room between the things it holds (a flex or grid container)"]], fam, id => (tweak.space = id)));
      kids.push(head);
      if (fam === "gap" && !bo.flex) {
        const g = sec("Gap");
        g.append(note("Gap is the room between the things a flex or grid container holds. This element isn't one."));
        const up = s.parentElement;
        if (up && /flex|grid/.test(getComputedStyle(up).display)) {
          const c = el("button", "chip wide");
          c.textContent = `Select its container (${shortName(up)})`;
          c.onclick = e => {
            e.stopPropagation();
            tweak.adding = false;
            tweakSelect(up);
          };
          g.append(c);
        }
        return;
      }
      const key = tweak.sides[fam];
      const props = [...key].map(ch => bo.sides[fam][ch]);
      const vals = [...key].map(ch => bo.cur[fam][ch]);
      const one = vals.every(v => v === vals[0]) ? vals[0] : null;
      const apply = x => {
        const map = {};
        const named = {};
        for (const p of x ? props : []) {
          map[p] = x.px + "px";
          named[p] = t.spaceName(x, fam, key);
        }
        return [map, "space" + fam + key, named];
      };
      const steps = el("span", "steps");
      const step = (label, title, x) => {
        const c = el("button", "tchip");
        c.textContent = label;
        c.title = title;
        c.disabled = !x;
        return wire(c, () => apply(x));
      };
      const list = bo.spacing[fam];
      const nums = vals.filter(v => typeof v === "number");
      const lo = nums.length ? Math.min(...nums) : NaN;
      const hi = nums.length ? Math.max(...nums) : NaN;
      steps.append(step("−", "The next smaller step", [...list].reverse().find(x => x.px < lo)), step("+", "The next larger step", list.find(x => x.px > hi)));
      const sp = sec(fam === "gap" ? "Gap between what it holds" : fam === "padding" ? "Padding inside it" : "Margin around it", steps);
      const SIDE = fam === "gap" ? [["xy", "Both", "Between rows and between columns"], ["y", "Rows", "Between rows (row-gap)"], ["x", "Columns", "Between columns (column-gap)"]] : [["blrt", "All", "All four sides"], ["lr", "↔", "Left and right"], ["bt", "↕", "Top and bottom"], ["t", "↑", "Top"], ["r", "→", "Right"], ["b", "↓", "Bottom"], ["l", "←", "Left"]];
      sp.append(Object.assign(seg(SIDE, key, id => (tweak.sides[fam] = id)), { className: "tseg tsides" }));
      sp.append(chips(list, x => String(Math.round(x.px * 10) / 10), x => t.spaceName(x, fam, key), x => x.px === one, apply));
      const c = bo.cur[fam];
      const now = fam === "gap" ? `rows ${c.y} · columns ${c.x}` : `top ${c.t} · right ${c.r} · bottom ${c.b} · left ${c.l}`;
      const name = typeof one === "number" ? t.spaceName(list.find(x => x.px === one), fam, key) : "";
      sp.append(cap(`${now}${nums.length ? " px" : ""}${name ? " · " + name : ""}${many ? ` · shown for the first of ${targets.length}` : ""}`));
      if (list.filter(x => t.spaceName(x, fam, key)).length < 2) sp.append(note("This page's CSS has no named spacing steps, so these are the amounts its rules use."));
    }

    // Fill, border and corners.
    function renderBox() {
      const bo = t.boxOptions(s);
      const cs0 = getComputedStyle(s);
      const fill = sec("Fill");
      const none = el("button", "tchip" + (bo.bg.none ? " on" : ""));
      none.textContent = "None";
      none.title = "No fill: what is behind the element shows through";
      wire(none, () => [{ "background-color": "transparent" }, "bg", { "background-color": "" }]);
      const fg = el("div", "tgrid");
      fg.append(none);
      fill.append(fg);
      palette(fill, bo.bg, "Used for fills", "bg", x => [{ "background-color": x.css }, "bg", { "background-color": x.names }]);
      const bc = bo.bg.all.find(x => x.cur);
      fill.append(cap(bo.bg.none ? "no fill" : `${bc ? bc.hex : ""}${bc && bc.names ? " · " + bc.names : ""}${mixed("background-color")}`));
      if (cs0.backgroundImage !== "none") fill.append(note("This element also has a background image or gradient, which sits over its fill."));

      const W = Object.values(bo.sides.bwidth);
      const widths = Object.values(bo.cur.bwidth);
      const width = widths.every(v => v === widths[0]) ? widths[0] : null;
      const bs = sec("Border");
      bs.append(
        chips(bo.widths, x => String(x.px), x => x.names, x => x.px === width, x => {
          const map = {};
          const named = {};
          for (const p of W) {
            map[p] = x.px + "px";
            named[p] = x.names;
            // A border with no line style doesn't show: make it a solid line.
            if (x.px > 0 && /none|hidden/.test(bo.bstyle)) map[p.replace("width", "style")] = "solid";
          }
          return [map, "bwidth", named];
        })
      );
      bs.append(cap(width == null ? `top ${widths[0]} · right ${widths[1]} · bottom ${widths[2]} · left ${widths[3]} px` : width ? `${width}px ${bo.bstyle}` : "no border"));
      if (widths.some(v => v > 0)) {
        palette(bs, bo.border, "Used for borders", "border", x => {
          const map = {};
          const named = {};
          for (const p of ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"]) {
            map[p] = x.css;
            named[p] = x.names;
          }
          return [map, "bcolor", named];
        });
        const oc = bo.border.all.find(x => x.cur);
        if (oc) bs.append(cap(`${oc.hex}${oc.names ? " · " + oc.names : ""}`));
      } else bs.append(note("Pick a width to give it a border, then its colour."));

      const R = Object.values(bo.sides.radius);
      const rs = Object.values(bo.cur.radius);
      const radius = rs.every(v => v === rs[0]) ? rs[0] : null;
      const cr = sec("Corners");
      cr.append(
        chips(bo.radii, x => x.label, x => x.names, x => x.px === radius, x => {
          const map = {};
          const named = {};
          for (const p of R) {
            map[p] = Math.min(x.px, 9999) + "px";
            named[p] = x.names;
          }
          return [map, "radius", named];
        })
      );
      const rc = bo.radii.find(x => x.px === radius);
      cr.append(cap(radius == null ? rs.map(v => v + "px").join(" · ") : `${radius >= 9999 ? "full" : radius + "px"}${rc && rc.names ? " · " + rc.names : ""}`));
    }

    // Paragraph: alignment, wrapping, and long text cut short.
    function renderPara() {
      const po = t.paraOptions(s);
      // One row of choices, each showing on the page while the pointer is over it.
      const row = (list, label, title, make) => {
        const d = el("div", "tseg");
        for (const x of list) {
          const c = el("button", "tsegb" + (x.cur ? " on" : ""));
          c.textContent = label(x);
          c.title = [title(x), x.names].filter(Boolean).join(" · ");
          wire(c, () => make(x));
          d.append(c);
        }
        return d;
      };
      if (po.block) {
        const is = el("div", "sec");
        is.append(note("This is text inside a line (a link, a span). Alignment and “…” belong to the block around it."));
        const c = el("button", "chip wide");
        c.textContent = `Select its block (${shortName(po.block)})`;
        c.onclick = e => {
          e.stopPropagation();
          tweak.adding = false;
          tweakSelect(po.block);
        };
        is.append(c);
        kids.push(is);
      }
      // Not the same on all the selected elements.
      const differ = k => (many && !targets.every(e => t.paraState(e)[k] === po[k]) ? ` · not the same on all ${targets.length}` : "");
      const A = { start: "Start", center: "Centre", end: "End", justify: "Justify" };
      const sideOf = { start: po.rtl ? "right" : "left", end: po.rtl ? "left" : "right" };
      const as = sec("Alignment");
      as.append(row(po.aligns, x => A[x.id], x => (sideOf[x.id] ? `${A[x.id]}: the ${sideOf[x.id]} side, as this text reads ${po.rtl ? "right to left" : "left to right"}` : x.id === "justify" ? "Both sides flush" : "Centred"), x => [{ "text-align": x.value }, "align", { "text-align": x.names }]));
      const ac = po.aligns.find(x => x.cur);
      as.append(cap(`${ac ? A[ac.id].toLowerCase() : po.align}${ac && sideOf[ac.id] ? ` (${sideOf[ac.id]})` : ""}${ac && ac.names ? " · " + ac.names : ""}${mixed("text-align")}`));

      const W = { wrap: ["Wrap", "Lines break where they run out of room"], nowrap: ["No wrap", "Everything stays on one line"], balance: ["Balanced", "Lines of about the same length: for headings"], pretty: ["Pretty", "No lone word on the last line: for paragraphs"] };
      const ws = sec("Wrapping");
      ws.append(row(po.wraps, x => W[x.id][0], x => W[x.id][1], x => [e => t.wrapMap(e, x.id), "wrap"]));
      const wc = po.wraps.find(x => x.cur);
      ws.append(cap(`${W[po.wrap][0].toLowerCase()}${wc && wc.names ? " · " + wc.names : ""}${differ("wrap")}`));

      const T1 = x => (x.id === "off" ? "Off" : x.id === "one" ? "1 line" : x.id === "1" ? "1 (clamp)" : `${x.id} lines`);
      const tr = sec("Cut short with …");
      // "2 lines", "3 lines"… as numbers when there are many: the row is narrow.
      tr.append(row(po.truncs, x => (po.truncs.length > 5 && /^\d+$/.test(x.id) ? x.id : T1(x)), x => (x.id === "off" ? "All of the text shows" : x.id === "one" ? "One line, ending in … when the text is longer" : `At most ${x.id} ${x.id === "1" ? "line (a line clamp)" : "lines"}, the last one ending in …`), x => [e => t.truncMap(e, x.id), "trunc"]));
      const tc = po.truncs.find(x => x.cur);
      tr.append(cap(`${tc ? T1(tc).toLowerCase() : po.trunc}${tc && tc.names ? " · " + tc.names : ""}${differ("trunc")}`));
      if (po.trunc !== "off" && po.fits) tr.append(note("All of the text fits now, so no … shows. It will when the text is longer or the box narrower."));
      // Chrome draws the … of a cut at several lines past the end of the
      // line, out of sight, when the text is aligned to its end side.
      else if (/^\d+$/.test(po.trunc) && po.align === "end") tr.append(note("The browser hides the … of several lines on text aligned to the end. It shows with start or centre alignment."));
    }

    if (tweak.tab === "space") renderSpace();
    else if (tweak.tab === "box") renderBox();
    else renderText();
    function renderText() {
    // Text: one field for each piece of text the element holds itself.
    const nodes = t.textNodes(s);
    const ts = sec("Text");
    if (many) ts.append(note("Text is rewritten one element at a time: choose “Only this one” first."));
    else if (nodes.length) {
      nodes.slice(0, 6).forEach(node => {
        const ta = el("textarea");
        const lead = /^\s*/.exec(node.data)[0];
        const trail = /\s*$/.exec(node.data)[0];
        ta.value = t.collapse(node.data);
        ta.rows = 1;
        ta.spellcheck = false;
        const fit = () => {
          ta.style.height = "auto";
          ta.style.height = Math.min(140, ta.scrollHeight + 2) + "px";
        };
        ta.addEventListener("input", () => {
          t.setText(s, [[node, lead + ta.value.replace(/\n/g, " ") + trail]], "text");
          fit();
        });
        ta.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            ta.blur();
          }
        });
        ta.addEventListener("blur", () => tweak.on && renderTweakPanel());
        ts.append(ta);
        requestAnimationFrame(fit);
      });
      if (canEditInPlace(s)) ts.append(cap("Or double-click the text on the page."));
    } else ts.append(note(s.children.length ? "Its words are inside the elements it holds: click the text itself to rewrite it." : "No text in this element."));

    const sub = el("div", "sec");
    sub.append(seg([["type", "Type", "Font size, weight, line height and colour"], ["para", "Paragraph", "Alignment, wrapping, and cutting long text short with …"]], tweak.textSub, id => (tweak.textSub = id)));
    kids.push(sub);
    if (tweak.textSub === "para") return renderPara();

    // Size: the sizes the project's CSS has.
    const cur = o.sizes.findIndex(x => x.cur);
    // A size brings its line height along, unless one was chosen by hand
    // with "Line height" (one a size brought goes by "comes with…").
    const setSize = x => [
      !x
        ? {}
        : e => {
            const by = t.byHand(e, "line-height");
            const own = by != null && !by.startsWith("comes with");
            return [own ? { "font-size": x.px + "px" } : { "font-size": x.px + "px", "line-height": x.lh || null }, { "font-size": x.names, "line-height": x.lh ? `comes with ${x.names ? x.names.split(", ")[0] : "this size"}` : "" }];
          },
      "size",
    ];
    const steps = el("span", "steps");
    const step = (label, title, x) => {
      const c = el("button", "tchip");
      c.textContent = label;
      c.title = title;
      c.disabled = !x;
      return wire(c, () => setSize(x));
    };
    steps.append(step("A−", "The next smaller size", o.sizes[cur - 1]), step("A+", "The next larger size", o.sizes[cur + 1]));
    const ss = sec("Size", steps);
    const sg = el("div", "tgrid");
    for (const x of o.sizes) {
      const c = el("button", "tchip" + (x.cur ? " on" : "") + (x.names ? "" : " plain") + (x.used ? " used" : ""));
      c.textContent = String(Math.round(x.px * 10) / 10);
      c.title = `${x.px}px${x.names ? " · " + x.names : ""}${x.lh ? ` · line height ${x.lh}` : ""}${x.used ? " · in use on this page" : ""}`;
      wire(c, () => setSize(x));
      sg.append(c);
    }
    const sc = o.sizes[cur];
    ss.append(sg, cap(`${o.size}px${sc && sc.names ? " · " + sc.names : " · no name in the CSS"}${mixed("font-size")}`));

    // Weight: what the font has, and what the CSS uses.
    const ws = sec("Weight");
    const wg = el("div", "tgrid");
    for (const x of o.weights) {
      const c = el("button", "tchip" + (x.cur ? " on" : "") + (x.real ? "" : " fake") + (x.used ? " used" : ""));
      c.textContent = String(x.w);
      c.title = [x.word, x.names, x.real ? "" : `no font file of ${o.font} has this weight: the browser would fake it`, x.used ? "in use on this page" : ""].filter(Boolean).join(" · ");
      wire(c, () => [{ "font-weight": String(x.w) }, "weight", { "font-weight": x.names }]);
      wg.append(c);
    }
    const wc = o.weights.find(x => x.cur);
    ws.append(wg, cap([o.weight, wc && wc.word, wc && wc.names].filter(Boolean).join(" · ") + mixed("font-weight")));

    // Line height: the ones the project's CSS names.
    const ls = sec("Line height");
    const lg = el("div", "tgrid");
    for (const x of o.leads) {
      const c = el("button", "tchip" + (x.cur ? " on" : "") + (x.names ? "" : " plain"));
      c.textContent = x.label;
      c.title = [`${x.px}px at this size`, x.names].filter(Boolean).join(" · ");
      wire(c, () => [{ "line-height": x.css }, "lead", { "line-height": x.names }]);
      lg.append(c);
    }
    const lc = o.leads.find(x => x.cur);
    ls.append(lg, cap(`${o.lead}${lc && lc.names ? " · " + lc.names : ""}${mixed("line-height")}`));

    // Colour: the colours the project's CSS has.
    const cs = sec("Text colour");
    palette(cs, { primary: o.textColors, other: o.otherColors }, "Used for text", "color", x => [{ color: x.css }, "color", { color: x.names }]);
    const cc = [...o.textColors, ...o.otherColors].find(x => x.cur);
    cs.append(cap(`${o.color}${cc && cc.names ? " · " + cc.names : ""}${mixed("color")}`));
    kids.push(Object.assign(el("div", "sec tnote tlegend"), { textContent: "A dot marks what this page's text already uses." }));
    if (o.fromPage) kids.push(Object.assign(el("div", "sec tnote"), { textContent: "This page's CSS names few sizes or colours, so the ones its text uses now are offered too." }));
    }

    if (o.unread) kids.push(Object.assign(el("div", "sec tnote"), { textContent: `${plural(o.unread, "stylesheet")} from another site couldn't be read, so some of the project's sizes and colours may be missing here.` }));
    if (tweak.groups.some(g => targets.includes(g.el))) {
      const r = el("button", "chip wide");
      r.textContent = many ? `Put these ${targets.length} elements back as they were` : "Put this element back as it was";
      r.onclick = e => {
        e.stopPropagation();
        t.revert(targets);
      };
      const rs = el("div", "sec");
      rs.append(r);
      kids.push(rs);
    }
    const top = body.scrollTop;
    body.replaceChildren(...kids);
    body.scrollTop = top;
  }

  // The list of changes, each with its own "take back".
  function toggleTweakList(anchor, refresh) {
    if (popFor === "tweaks" && !refresh) return closePop();
    const kids = [];
    for (const g of tweak.groups) {
      const h = el("button", "thead");
      h.textContent = tagLabel(g.el);
      h.title = "Select this element";
      h.onclick = e => {
        e.stopPropagation();
        closePop();
        T().view(false);
        tweak.adding = false;
        tweakSelect(g.el);
        g.el.scrollIntoView({ block: "nearest", inline: "nearest" });
      };
      kids.push(h);
      for (const r of g.rows) {
        const row = el("div", "trow");
        const p = el("span", "p");
        p.textContent = r.prop;
        const v = el("span", "v");
        const was = el("s");
        was.textContent = r.prop === "text" ? `“${clipText(r.from, 60)}”` : r.from;
        v.append(was, document.createTextNode(` → ${r.prop === "text" ? `“${clipText(r.to, 90)}”` : r.to}${r.names ? `  (${r.names})` : ""}`));
        v.title = `${r.from} → ${r.to}`;
        const x = el("button", "x");
        x.textContent = "✕";
        x.title = "Take back just this change";
        x.onclick = e => {
          e.stopPropagation();
          T().view(false);
          T().revert(g.el, r.props || r.prop, r.node);
        };
        row.append(p, v, x);
        kids.push(row);
      }
    }
    openPop(anchor, kids, "tweaks");
    pop.classList.add("tweaks");
    placePop(anchor);
  }

  // Rewriting text in place: only where the element holds nothing but text, so
  // its text nodes can be handed back to the page as the same objects.
  const canEditInPlace = e => e && !e.children.length && T().textNodes(e).length > 0 && !/^(INPUT|TEXTAREA|SELECT|OPTION|SCRIPT|STYLE)$/.test(e.tagName) && !e.isContentEditable;
  function startEdit(e) {
    if (tweak.editing) endEdit(true);
    if (!canEditInPlace(e)) {
      const ta = tweak.body && tweak.body.querySelector("textarea");
      if (ta) {
        ta.focus();
        ta.select();
      }
      return;
    }
    const nodes = [...e.childNodes];
    tweak.editing = { el: e, nodes, datas: nodes.map(n => n.data), ce: e.getAttribute("contenteditable"), sp: e.getAttribute("spellcheck") };
    e.setAttribute("contenteditable", "plaintext-only");
    e.setAttribute("spellcheck", "false");
    // The pointer goes to the page for now, to place the caret in the text.
    tweak.layer.style.pointerEvents = "none";
    tweak.hov = null;
    e.focus();
    try {
      getSelection().selectAllChildren(e);
    } catch {}
    e.addEventListener("blur", () => tweak.editing && tweak.editing.el === e && endEdit(true), { once: true });
  }
  function endEdit(keep) {
    const ed = tweak.editing;
    if (!ed) return;
    tweak.editing = null;
    const typed = ed.el.textContent.replace(/\n+$/, "");
    // The page gets its own text nodes back, with the text they had…
    const put = (name, v) => (v == null ? ed.el.removeAttribute(name) : ed.el.setAttribute(name, v));
    put("contenteditable", ed.ce);
    put("spellcheck", ed.sp);
    ed.el.replaceChildren(...ed.nodes);
    ed.nodes.forEach((n, i) => (n.data = ed.datas[i]));
    try {
      getSelection().removeAllRanges();
    } catch {}
    if (tweak.layer) tweak.layer.style.pointerEvents = "";
    tweak.swallow = Date.now() + 350;
    // …and the new words go in as a recorded change.
    const t = T();
    const words = ed.nodes.filter(n => n.nodeType === 3 && n.data.trim());
    if (keep && t && words.length && t.collapse(typed) !== t.collapse(words.map(n => n.data).join(""))) {
      const lead = /^\s*/.exec(words[0].data)[0];
      const trail = /\s*$/.exec(words[words.length - 1].data)[0];
      t.setText(ed.el, [[words[0], lead + t.collapse(typed) + trail], ...words.slice(1).map(n => [n, ""])]);
    } else if (tweak.on) renderTweakPanel();
  }
  // While text is rewritten in place: keys are the user's typing, not the
  // page's shortcuts; a press elsewhere on the page ends it and goes no further.
  for (const type of ["keydown", "keyup", "keypress"]) {
    window.addEventListener(
      type,
      e => {
        if (!tweak.editing || e.composedPath().includes(host)) return;
        e.stopImmediatePropagation();
        if (type !== "keydown") return;
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          endEdit(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          endEdit(false);
        }
      },
      true
    );
  }
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu"]) {
    window.addEventListener(
      type,
      e => {
        const stray = !tweak.editing && tweak.on && Date.now() < tweak.swallow;
        if ((!tweak.editing && !stray) || e.composedPath().includes(host)) return;
        e.stopImmediatePropagation();
        if (tweak.editing && e.composedPath().includes(tweak.editing.el)) {
          // Inside the text: the caret moves, the page's own handlers and links stay out of it.
          if (type === "click" || type === "auxclick") e.preventDefault();
          return;
        }
        e.preventDefault();
        if (type === "pointerdown" && tweak.editing) endEdit(true);
      },
      true
    );
  }

  async function sendTweaks() {
    if (tweak.sending) return;
    const t = T();
    endEdit(true);
    t.view(false);
    const groups = t.changes();
    if (!groups.length) return toast("Nothing changed yet");
    tweak.sending = true;
    try {
      await sendTweakGroups(t, groups);
    } finally {
      tweak.sending = false;
      if (tweak.on) tweakChanged();
    }
  }
  async function sendTweakGroups(t, groups) {
    closePop();
    const rows = groups.map(g => g.rows.map(r => ({ prop: r.prop, from: r.from, to: r.to, names: r.names, was: r.was })));
    // A moved element: what it comes after (or before) now, and its new
    // container, for the agent to find that place in the code.
    const near = groups.map(g => {
      const m = g.rows.find(r => r.prop === "move" && r.near);
      if (!m) return [];
      const n = m.near;
      return [n.prev ? ["now after", n.prev] : n.next ? ["now before", n.next] : null, n.out || (!n.prev && !n.next) ? ["now in", n.parent] : null].filter(Boolean);
    });
    // The elements are described as the code has them: the agent looks for the
    // old text in the source, and its own edit is later compared with this state.
    t.view(true);
    const cb = window.__cb;
    const items = groups.map((g, i) => {
      let rep = null;
      try {
        rep = cb && cb.buildReport ? cb.buildReport(g.el) : null;
      } catch {}
      const anchors = near[i].map(([label, e]) => {
        let a = null;
        try {
          a = cb && cb.buildReport ? cb.buildReport(e) : null;
        } catch {}
        return { label, card: a ? a.card : { what: tagLabel(e) }, chain: a ? a.chain : [] };
      });
      return { rows: rows[i], card: rep ? rep.card : { what: tagLabel(g.el) }, chain: rep ? rep.chain : [], ref: rep ? rep.ref : null, selector: rep ? rep.selector : "", anchors };
    });
    const r = await send({ a: "tweak", items, vp: { w: innerWidth, h: innerHeight } });
    if (!r || !r.ok) {
      // Nothing is lost: the changes are back on the page.
      t.view(false);
      return toast((r && r.text) || "Couldn't send the changes; they are still here");
    }
    t.discard();
    tweak.groups = [];
    setTweak(false);
    toast(r.text, 7000);
  }

  // ---------- Claude's pointer ----------
  // Claude clicks, types and scrolls through the browser's debugging
  // interface, never with the real mouse: this draws where it is acting.
  const CURSOR_SVG = '<svg viewBox="0 0 22 22"><path d="M3 2l14.5 6.9-6.3 1.9-2.3 6.2z" fill="#d97757" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  let acurTimer = null;
  let acurPlaced = false;
  function agent(kind, p, label = "Claude") {
    if (!root || !root.isConnected) return false;
    if (!acur || !acur.isConnected) {
      acur = el("div", "acur", `<i class="ring"></i>${CURSOR_SVG}<span class="tag">Claude</span>`);
      root.append(acur);
      acurPlaced = false;
    }
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      // The first time it appears in place; after that it glides.
      if (!acurPlaced) acur.style.transition = "opacity .3s";
      acur.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      if (!acurPlaced) {
        void acur.offsetWidth;
        acur.style.transition = "";
        acurPlaced = true;
      }
    }
    if (!acurPlaced) return false;
    acur.querySelector(".tag").textContent = kind === "type" ? `${label} is typing` : label;
    acur.classList.add("on");
    if (kind === "click") {
      acur.classList.remove("click");
      void acur.offsetWidth;
      acur.classList.add("click");
    }
    clearTimeout(acurTimer);
    acurTimer = setTimeout(() => acur && acur.classList.remove("on"), 2800);
    return true;
  }

  // Hides what must not be in a screenshot. "marks": everything but the
  // drawn marks; "all": everything. Resolves once the change is painted.
  function capture(mode) {
    if (!root) return Promise.resolve(true);
    root.classList.toggle("capture", !!mode);
    root.classList.toggle("capture-all", mode === "all");
    return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
  }

  // ---------- keyboard ----------
  window.addEventListener(
    "keydown",
    e => {
      if (!e.altKey || !e.shiftKey || e.metaKey || e.ctrlKey) return;
      if (e.code === "KeyS") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (tweak.on && !setTweak(false)) return;
        setAnnotate(!annot.on);
      } else if (e.code === "KeyT" && !docked()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setCollapsed(!(state.prefs && state.prefs.collapsed));
      }
    },
    true
  );
  window.addEventListener(
    "keydown",
    e => {
      if (e.key === "Escape" && pop) closePop();
    },
    true
  );
  window.addEventListener("pointerdown", e => {
    // The shadow root is closed: from here a click inside it only shows the host.
    if (pop && !e.composedPath().includes(host)) closePop();
  }, true);
  window.addEventListener("blur", closePop);
  window.addEventListener("resize", () => {
    if (sw.w && state.sweep && state.sweep.on) sw.w.textContent = `${innerWidth} × ${innerHeight}`;
    place();
    if (annot.on) setAnnotate(false);
    placeTweak();
  });

  // ---------- out of the way of Claude's mouse ----------
  // Claude's clicks, hovers and wheel go to the page, never to the toolbar:
  // Claude cannot see it (screenshots leave it out), and a click of Claude's that
  // landed on it once started a size sweep. Only the user's own pointer presses it.
  // aside(true) lets pointer events through for one mouse action of Claude's;
  // aside(false, x, y) ends that, unless Claude's pointer now rests on the toolbar
  // at (x, y): then it stays out of the way, so the page keeps its hover, until
  // the user's own pointer moves.
  let asideTimer = 0;
  let resting = false;
  const setAside = on => root && root.classList.toggle("aside", on);
  function overToolbar(x, y) {
    if (!root) return false;
    for (const e of root.querySelectorAll(".bar, .sbar, .pop, .abar, .tbar, .tpanel, .collapsed, .away, .layer, .toast")) {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
    }
    return false;
  }
  function aside(on, x, y) {
    clearTimeout(asideTimer);
    resting = false;
    if (on) {
      setAside(true);
      // Never left like this if the engine doesn't come back to end it.
      asideTimer = setTimeout(() => aside(false), 5000);
    } else if (typeof x === "number" && typeof y === "number" && overToolbar(x, y)) resting = true;
    else setAside(false);
    return true;
  }
  window.addEventListener(
    "mousemove",
    () => {
      if (!resting) return;
      resting = false;
      setAside(false);
    },
    true
  );

  // ---------- engine → toolbar ----------
  window.__cbUi = {
    state(s) {
      const before = JSON.stringify(state.prefs);
      state = { ...state, ...s };
      if (!host || !host.isConnected) mount();
      render();
      if (JSON.stringify(state.prefs) !== before) place();
      return true;
    },
    toast,
    capture,
    aside,
    agent,
    annotate: on => setAnnotate(on === undefined ? !annot.on : !!on),
    tweak: on => setTweak(on === undefined ? !tweak.on : !!on),
    raise: () => host && raise(),
  };

  async function start() {
    const s = await send({ a: "state" });
    if (s) state = { ...state, ...s };
    mount();
    restoreTweaks();
    // Keep the toolbar attached and on top when the page rebuilds its document
    // or opens a popover/dialog of its own.
    new MutationObserver(() => {
      if (!host || !host.isConnected) mount();
    }).observe(document.documentElement, { childList: true });
    document.addEventListener(
      "toggle",
      e => {
        if (e.target !== host && e.newState === "open") setTimeout(() => host && raise(), 0);
      },
      true
    );
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
