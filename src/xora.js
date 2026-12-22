const icon='<span class="xora-brain-icon"><img src="/xora-brain.jpg" alt="" draggable="false" onerror="this.style.display=\'none\'"></span>';
const ICON={
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  like:'<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  retry:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  up:'<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
  rupee:'<path d="M6 4h12M6 9h12M6 14l8 6M6 4c4.5 0 6 2 6 5s-1.5 5-6 5"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  card:'<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>',
  scan:'<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  shield:'<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  arrowR:'<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'
};
const svg=(n,s=18)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICON[n]+'</svg>';
const CAT_COLORS=['#1d6ef5','#0ea5e9','#6366f1','#10b981','#f59e0b','#8b5cf6','#64748b'];
const DEFAULT_VH=66;
const EXPANDED_VH=84;
const css=String.raw`
.xora-brain-icon{display:grid;place-items:center}
.xora-brain-icon img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply;clip-path:circle(43% at 50% 50%)}

#xora-layer{--xo-bg:#ffffff;--xo-ink:#0f172a;--xo-ink2:#5b6476;--xo-ink3:#8a94a6;--xo-soft:#f5f7fb;--xo-soft2:#edf1f7;--xo-hair:rgba(15,23,42,.08);--xo-accent:#1d6ef5;--xo-accent-soft:#eef4ff;--xo-good:#0f9f6e;--xo-good-bg:#e8f8f2;--xo-bad:#d93025;--xo-bad-bg:#fef1f0;--xo-warn:#b45309;--xo-warn-bg:#fef3c7;position:fixed;inset:0;z-index:10000;background:rgba(9,13,26,.36);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:flex-end;justify-content:center;font-family:'Plus Jakarta Sans',Inter,-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;color:var(--xo-ink);color-scheme:light;animation:xoFade .18s ease-out}
#xora-layer *{box-sizing:border-box;font-family:inherit;-webkit-tap-highlight-color:transparent}
@keyframes xoFade{from{opacity:0}to{opacity:1}}
@keyframes xoSheetUp{from{transform:translateY(28px);opacity:.92}to{transform:none;opacity:1}}
@keyframes xoUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes xoPulse{0%,100%{box-shadow:0 0 0 0 rgba(29,110,245,.28)}50%{box-shadow:0 0 0 6px rgba(29,110,245,0)}}
@keyframes xoDot{0%,80%,100%{opacity:.3;transform:none}40%{opacity:1;transform:translateY(-2px)}}
@keyframes xoShim{0%{background-position:200% 0}100%{background-position:-200% 0}}

#xora-panel{width:100%;max-width:480px;height:66dvh;min-height:420px;max-height:88dvh;display:flex;flex-direction:column;position:relative;overflow:hidden;background:var(--xo-bg);border:1px solid rgba(255,255,255,.7);border-bottom:0;border-radius:30px 30px 0 0;box-shadow:0 -14px 48px rgba(15,23,42,.20),0 -2px 10px rgba(29,110,245,.06);padding-bottom:env(safe-area-inset-bottom,0px);transition:height .32s cubic-bezier(.22,1,.36,1),transform .22s ease;animation:xoSheetUp .26s cubic-bezier(.22,1,.36,1)}
@supports not (height:66dvh){#xora-panel{height:66vh;max-height:88vh}}
#xora-panel.is-expanded{height:84dvh}
@supports not (height:84dvh){#xora-panel.is-expanded{height:84vh}}
#xora-panel.is-dragging{transition:none}
@media(max-height:620px){#xora-panel{height:76dvh;min-height:340px}#xora-panel.is-expanded{height:86dvh}}

.xo-head-wrap{position:sticky;top:0;z-index:20;flex:none;background:rgba(255,255,255,.94);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-bottom:1px solid var(--xo-hair);touch-action:none;user-select:none}
.xo-grab-zone{width:100%;padding:10px 0 4px;display:flex;justify-content:center;cursor:grab}
.xo-grab-zone:active{cursor:grabbing}
.xo-grab{width:40px;height:4px;border-radius:99px;background:#d6dce8}
.xo-head{padding:4px 16px 12px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.xo-brand{display:flex;align-items:center;gap:11px;min-width:0}
.xo-orb{width:38px;height:38px;border-radius:50%;position:relative;flex:none;display:grid;place-items:center;background:radial-gradient(circle at 30% 25%,#eef6ff 0%,#dbeafe 55%,#bfdbfe 100%);border:1.5px solid rgba(59,130,246,.38);box-shadow:0 0 0 4px rgba(29,110,245,.10),0 4px 14px rgba(29,110,245,.26)}
.xo-orb:after{content:"";position:absolute;inset:-2px;border-radius:50%;background:radial-gradient(circle at 30% 20%,rgba(255,255,255,.65),transparent 58%);pointer-events:none}
.xo-orb .xora-brain-icon{width:28px;height:28px;border-radius:50%;overflow:hidden;position:relative;z-index:1}
.xo-id{display:flex;flex-direction:column;min-width:0;line-height:1.15}
.xo-title{font-size:16px;font-weight:700;letter-spacing:-.025em;color:var(--xo-ink)}
.xo-online{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:var(--xo-ink2);margin-top:2px}
.xo-online i{width:6.5px;height:6.5px;border-radius:50%;background:#10b981;box-shadow:0 0 0 2.5px rgba(16,185,129,.18)}
.xo-acts{display:flex;align-items:center;gap:6px;flex:none}
.xo-ib{width:36px;height:36px;border-radius:99px;border:1px solid var(--xo-hair);background:#fff;color:var(--xo-ink2);display:grid;place-items:center;cursor:pointer;padding:0;box-shadow:0 1px 2px rgba(15,23,42,.04);transition:background .15s,transform .12s}
.xo-ib:active{background:var(--xo-soft2);transform:scale(.94)}

.xo-thread{flex:1;min-height:0;overflow-y:auto;padding:18px 18px 142px;display:flex;flex-direction:column;gap:18px;overscroll-behavior:contain;background:linear-gradient(180deg,#ffffff 0%,#fbfcfe 100%)}
.xo-thread.is-home{padding-bottom:136px}
.xo-thread::-webkit-scrollbar{width:0;height:0}

/* Home state */
.xo-welcome{display:flex;flex-direction:column;gap:20px;padding:6px 0 4px;animation:xoUp .26s ease-out}
.xo-greet{text-align:left;padding:2px 2px 0}
.xo-greet h2{margin:0;font-size:25px;font-weight:700;letter-spacing:-.035em;line-height:1.18;color:var(--xo-ink)}
.xo-greet p{margin:6px 0 0;font-size:14.5px;font-weight:500;color:var(--xo-ink2);letter-spacing:-.01em}
.xo-grid{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.xo-card{border:1px solid var(--xo-hair);background:#fff;border-radius:18px;padding:14px 13px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:14px;min-height:106px;box-shadow:0 2px 10px rgba(15,23,42,.04);transition:transform .14s,border-color .15s,box-shadow .15s}
.xo-card:active{transform:scale(.97);background:var(--xo-soft);border-color:rgba(29,110,245,.28)}
.xo-card-ico{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;font-weight:800;font-size:16px}
.xo-card-ico.blue{background:#eff6ff;color:#1d6ef5}
.xo-card-ico.indigo{background:#eef2ff;color:#4f46e5}
.xo-card-ico.emerald{background:#ecfdf5;color:#059669}
.xo-card-ico.slate{background:#f1f5f9;color:#0f172a}
.xo-card-title{font-size:13.5px;font-weight:600;line-height:1.3;letter-spacing:-.015em;color:var(--xo-ink)}

/* User bubble */
.xo-user{align-self:flex-end;max-width:84%;background:var(--xo-accent);color:#fff;padding:10px 15px;border-radius:20px 20px 6px 20px;font-size:14.5px;font-weight:500;line-height:1.42;letter-spacing:-.01em;box-shadow:0 4px 14px rgba(29,110,245,.18);animation:xoUp .2s ease-out;overflow-wrap:anywhere}

/* AI message wrapper */
.xo-ai{align-self:flex-start;width:100%;display:flex;flex-direction:column;gap:12px;animation:xoUp .26s ease-out}
.xo-prose{margin:0;font-size:14.5px;line-height:1.62;letter-spacing:-.008em;color:var(--xo-ink);overflow-wrap:anywhere}
.xo-prose strong{font-weight:700}
.xo-ul{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:14.5px;line-height:1.55;color:var(--xo-ink)}
.xo-note{margin:0;font-size:12px;line-height:1.5;color:var(--xo-ink2);background:var(--xo-soft);border:1px solid var(--xo-hair);border-radius:12px;padding:8px 11px}

/* Card shell for structured layouts */
.xo-surface{background:#fff;border:1px solid var(--xo-hair);border-radius:20px;padding:16px;box-shadow:0 4px 18px rgba(15,23,42,.045);display:flex;flex-direction:column;gap:14px}
.xo-kicker{display:inline-flex;align-items:center;gap:6px;font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--xo-ink3)}
.xo-kicker i{width:6px;height:6px;border-radius:50%;background:var(--xo-accent)}

/* Layout 1: kpi_chart */
.xo-kpi-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.xo-kpi-main{display:flex;flex-direction:column;gap:3px;min-width:0}
.xo-kpi-val{font-size:30px;font-weight:700;letter-spacing:-.04em;line-height:1.08;color:var(--xo-ink);font-variant-numeric:tabular-nums}
.xo-kpi-sub{font-size:12.5px;font-weight:500;color:var(--xo-ink2)}
.xo-delta{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:99px;white-space:nowrap}
.xo-delta.up{background:var(--xo-good-bg);color:var(--xo-good)}
.xo-delta.down{background:var(--xo-bad-bg);color:var(--xo-bad)}
.xo-delta.neutral{background:var(--xo-accent-soft);color:var(--xo-accent)}
.xo-seg-chart{display:flex;flex-direction:column;gap:8px;padding-top:4px}
.xo-seg-bar{width:100%;height:10px;border-radius:99px;background:var(--xo-soft2);overflow:hidden;display:flex;gap:2px}
.xo-seg-bar span{display:block;height:100%;border-radius:99px}
.xo-seg-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.xo-seg-item{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--xo-soft);border-radius:12px;padding:9px 11px;font-size:12.5px}
.xo-seg-item .lbl{display:flex;align-items:center;gap:7px;font-weight:600;color:var(--xo-ink2);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xo-seg-item i{width:8px;height:8px;border-radius:3px;flex:none}
.xo-seg-item b{font-weight:700;color:var(--xo-ink);white-space:nowrap;font-variant-numeric:tabular-nums}
.xo-kpi-actions{display:flex;gap:8px;flex-wrap:wrap;padding-top:2px;border-top:1px solid var(--xo-hair)}
.xo-action-btn{flex:1;min-width:118px;height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--xo-hair);background:var(--xo-soft);color:var(--xo-ink);font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;transition:background .14s,transform .12s}
.xo-action-btn.primary{background:var(--xo-accent);border-color:var(--xo-accent);color:#fff}
.xo-action-btn:active{transform:scale(.97)}

/* Layout 2: tx_feed */
.xo-feed-summary{display:flex;align-items:center;justify-content:space-between;gap:10px}
.xo-feed-summary b{font-size:14px;font-weight:700;color:var(--xo-ink)}
.xo-feed-summary span{font-size:11.5px;font-weight:600;color:var(--xo-ink2);background:var(--xo-soft);padding:4px 9px;border-radius:99px}
.xo-ledger{display:flex;flex-direction:column;border-top:1px solid var(--xo-hair)}
.xo-row{display:flex;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid var(--xo-hair)}
.xo-row:last-child{border-bottom:0;padding-bottom:2px}
.xo-av{width:38px;height:38px;border-radius:12px;flex:none;display:grid;place-items:center;font-size:14px;font-weight:700;background:#eef4ff;color:#1d6ef5}
.xo-row.in .xo-av{background:#e8f8f2;color:#0f9f6e}
.xo-rmid{flex:1;min-width:0}
.xo-rmid b{display:block;font-size:13.5px;font-weight:650;color:var(--xo-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xo-rmid small{display:block;font-size:11.5px;color:var(--xo-ink2);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xo-rright{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.xo-rright em{font-style:normal;font-size:13.5px;font-weight:700;color:var(--xo-ink);white-space:nowrap;font-variant-numeric:tabular-nums}
.xo-row.in .xo-rright em{color:var(--xo-good)}
.xo-status{font-size:9.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px;border-radius:99px;background:#f1f5f9;color:#475569;white-space:nowrap}
.xo-status.ok{background:var(--xo-good-bg);color:var(--xo-good)}
.xo-status.warn{background:var(--xo-warn-bg);color:var(--xo-warn)}
.xo-viewall{width:100%;height:39px;border-radius:12px;border:1px solid var(--xo-hair);background:var(--xo-soft);color:var(--xo-accent);font-size:12.5px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;margin-top:2px}
.xo-viewall:active{transform:scale(.98);background:var(--xo-accent-soft)}

/* Layout 3: breakdown */
.xo-bd-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.xo-bd-head b{font-size:27px;font-weight:700;letter-spacing:-.035em;font-variant-numeric:tabular-nums}
.xo-bd-head span{font-size:12px;font-weight:600;color:var(--xo-ink2)}
.xo-stack{width:100%;height:10px;border-radius:99px;overflow:hidden;display:flex;gap:2px;background:var(--xo-soft2)}
.xo-stack div{height:100%;border-radius:99px}
.xo-highlights{display:flex;gap:8px;flex-wrap:wrap}
.xo-hl{display:inline-flex;align-items:center;gap:6px;background:var(--xo-soft);border:1px solid var(--xo-hair);border-radius:99px;padding:5px 10px;font-size:11.5px;font-weight:600;color:var(--xo-ink)}
.xo-hl i{width:7px;height:7px;border-radius:50%;flex:none}
.xo-catl{display:flex;flex-direction:column;gap:11px}
.xo-cat{display:flex;flex-direction:column;gap:5px}
.xo-cat-top{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-variant-numeric:tabular-nums}
.xo-cat-top>span{display:flex;align-items:center;gap:8px;font-weight:600;color:var(--xo-ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xo-cat-top i{width:8px;height:8px;border-radius:50%;flex:none}
.xo-cat-top div{display:flex;align-items:center;gap:8px;flex:none}
.xo-cat-top small{font-size:11.5px;font-weight:600;color:var(--xo-ink3);min-width:30px;text-align:right}
.xo-cat-top b{font-weight:700;color:var(--xo-ink);min-width:68px;text-align:right}
.xo-cat-track{width:100%;height:6px;border-radius:99px;background:var(--xo-soft2);overflow:hidden}
.xo-cat-track span{display:block;height:100%;border-radius:99px}

/* Answer utility row + context-aware follow-up chips */
.xo-acts2{display:flex;align-items:center;gap:2px;margin-top:-2px}
.xo-ab{width:30px;height:30px;border:0;border-radius:99px;background:transparent;color:var(--xo-ink3);display:grid;place-items:center;cursor:pointer;padding:0}
.xo-ab:active{background:var(--xo-soft2)}
.xo-ab.on{color:var(--xo-accent);background:var(--xo-accent-soft)}
.xo-followups{display:flex;flex-wrap:wrap;gap:7px;margin-top:2px}
.xo-fchip{border:1px solid rgba(29,110,245,.18);background:#f7faff;color:#1b4fd6;border-radius:99px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;line-height:1.2;transition:transform .12s,background .14s}
.xo-fchip:active{transform:scale(.96);background:#e8f1ff}

/* Error & thinking */
.xo-err{align-self:flex-start;width:100%;background:var(--xo-bad-bg);border:1px solid rgba(217,48,37,.16);border-radius:16px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;animation:xoUp .2s ease-out}
.xo-err p{margin:0;font-size:13px;line-height:1.4;color:#991b1b;font-weight:600;overflow-wrap:anywhere}
.xo-err small{display:block;margin-top:3px;font-size:11.5px;font-weight:500;opacity:.85}
.xo-retry{flex:none;border:1px solid rgba(153,27,27,.22);background:#fff;color:#991b1b;border-radius:99px;padding:6px 13px;font-size:12px;font-weight:700;cursor:pointer}
.xo-think{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;padding:8px 14px;background:var(--xo-soft);border:1px solid var(--xo-hair);border-radius:99px;animation:xoUp .2s ease-out}
.xo-dots{display:inline-flex;gap:4px}
.xo-dots span{width:5.5px;height:5.5px;border-radius:50%;background:var(--xo-accent);animation:xoDot 1.2s infinite ease-in-out}
.xo-dots span:nth-child(2){animation-delay:.15s}.xo-dots span:nth-child(3){animation-delay:.3s}
.xo-think em{font-style:normal;font-size:12.5px;font-weight:600;background:linear-gradient(90deg,#64748b,#0f172a 50%,#64748b);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:xoShim 1.6s infinite linear}

/* Bottom dock */
.xo-dock{position:absolute;left:0;right:0;bottom:0;padding:18px 16px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(to top,#ffffff 68%,rgba(255,255,255,0));display:flex;flex-direction:column;gap:10px;pointer-events:none}
.xo-dock>*{pointer-events:auto}
.xo-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:1px 0 2px}
.xo-chips::-webkit-scrollbar{display:none}
.xo-chips:empty{display:none}
.xo-chip{flex:none;border:1px solid var(--xo-hair);background:#fff;color:var(--xo-ink);border-radius:99px;padding:8px 13px;font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;box-shadow:0 2px 8px rgba(15,23,42,.04);transition:transform .12s,background .14s}
.xo-chip svg{color:var(--xo-accent)}
.xo-chip:active{transform:scale(.96);background:var(--xo-soft)}
.xo-pill{display:flex;align-items:center;gap:6px;padding:6px 6px 6px 16px;background:#fff;border:1px solid rgba(15,23,42,.12);border-radius:99px;box-shadow:0 8px 26px rgba(15,23,42,.08),0 1px 3px rgba(15,23,42,.04)}
.xo-pill:focus-within{border-color:rgba(29,110,245,.52);box-shadow:0 10px 28px rgba(29,110,245,.13),0 1px 3px rgba(15,23,42,.04)}
.xo-pill input{flex:1;border:0;background:transparent;outline:0;font-size:14.5px;font-weight:500;line-height:1.4;color:var(--xo-ink);min-width:0}
.xo-pill input::placeholder{color:var(--xo-ink3)}
.xo-mic{width:36px;height:36px;border-radius:99px;border:0;background:var(--xo-soft);color:var(--xo-ink2);display:grid;place-items:center;cursor:pointer;flex:none;padding:0;transition:background .15s,color .15s,transform .12s}
.xo-mic:active{transform:scale(.93)}
.xo-mic.is-live{background:#eef4ff;color:var(--xo-accent);animation:xoPulse 1.3s infinite}
.xo-send{width:38px;height:38px;border-radius:99px;border:0;background:var(--xo-accent);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none;padding:0;box-shadow:0 4px 12px rgba(29,110,245,.30);transition:transform .12s,opacity .15s}
.xo-send:active{transform:scale(.93)}.xo-send:disabled{opacity:.5;box-shadow:none}

.xo-toast{position:absolute;bottom:132px;left:50%;transform:translateX(-50%) translateY(8px);background:#0f172a;color:#fff;font-size:12px;font-weight:600;padding:7px 14px;border-radius:99px;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:30;white-space:nowrap}
.xo-toast.show{opacity:1;transform:translateX(-50%)}
.xo-confirm{position:absolute;inset:0;z-index:40;background:rgba(9,13,26,.44);display:grid;place-items:center;padding:24px}
.xo-confirm>div{width:100%;max-width:340px;background:#fff;border-radius:22px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.22)}
.xo-confirm h3{margin:0 0 6px;font-size:17px;font-weight:700;letter-spacing:-.02em;color:var(--xo-ink)}
.xo-confirm p{margin:0 0 16px;font-size:13.5px;line-height:1.5;color:var(--xo-ink2)}
.xo-confirm .b{display:flex;gap:8px;justify-content:flex-end}
.xo-confirm button{border:0;border-radius:99px;padding:10px 18px;font-size:13.5px;font-weight:700;cursor:pointer}
.xo-confirm .no{background:var(--xo-soft);color:var(--xo-ink)}.xo-confirm .yes{background:var(--xo-accent);color:#fff}
`;
let layer=null,history=[],busy=false,lastQuery='',toastTimer=0,speechRec=null;
const $=s=>layer&&layer.querySelector(s);
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const inl=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*/g,'');
const parseNum=s=>{const n=parseFloat(String(s||'').replace(/,/g,''));return Number.isFinite(n)?n:0};
const fmtINR=n=>{try{return '₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2})}catch(e){return '₹'+Number(n||0).toFixed(2)}};
function toast(m){const t=$('.xo-toast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),1700)}
function scrollLatest(){const b=$('.xo-thread');if(b)b.scrollTo({top:b.scrollHeight,behavior:'smooth'})}
function expandSheet(expanded){
  const panel=$('#xora-panel');if(!panel)return;
  panel.style.height='';
  panel.classList.toggle('is-expanded',!!expanded);
}
function stopVoice(){
  try{speechRec?.stop?.()}catch(e){}
  speechRec=null;
  const mic=$('#xo-mic');if(mic){mic.classList.remove('is-live');mic.setAttribute('aria-pressed','false')}
}
function toggleVoice(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast('Voice input is not available on this device');return}
  if(speechRec){stopVoice();return}
  try{
    const rec=new SR();speechRec=rec;
    rec.lang='en-IN';rec.interimResults=false;rec.maxAlternatives=1;
    const mic=$('#xo-mic');if(mic){mic.classList.add('is-live');mic.setAttribute('aria-pressed','true')}
    rec.onresult=e=>{const t=e.results?.[0]?.[0]?.transcript||'';const i=$('#xo-input');if(i&&t){i.value=(i.value?i.value+' ':'')+t;i.focus()}};
    rec.onerror=()=>{stopVoice();toast('Could not capture voice')};
    rec.onend=()=>stopVoice();
    rec.start();
  }catch(e){stopVoice();toast('Voice input is not available right now')}
}

function detectIntent(q){
  const s=String(q||'').toLowerCase();
  if(/\b(credit\s*score|cibil|utilization)\b/.test(s))return 'credit';
  if(/\b(scan\s*&?\s*pay|qr|pay\s+now)\b/.test(s))return 'scan_pay';
  if(/\b(budget|save|saving|savings|limit|goal)\b/.test(s))return 'budget';
  if(/\b(add|log|record)\b.*\b(transaction|expense|income|payment)\b/.test(s))return 'add_tx';
  if(/\b(breakdown|category|categories|where did i spend|top\s+(?:categor|expense|spend)|spending\s+mix)\b/.test(s))return 'breakdown';
  if(/\b(recent|transactions?|history|activity|ledger|last\s+\d+|payments?\s+list|entries)\b/.test(s))return 'tx_feed';
  if(/\b(card|cards)\b/.test(s))return 'cards';
  if(/\b(bank|banks|account|accounts)\b/.test(s))return 'banks';
  if(/\b(income|credit|credited|received|salary|refund)\b/.test(s))return 'income';
  if(/\b(upi|total|summary|compare|comparison|net|month|spent|expense|balance|average|how much|vs)\b/.test(s))return 'kpi';
  return 'general';
}

function parseReply(value){
  const kpis=[],rows=[],cats=[],prose=[],bullets=[],notes=[];
  const SEP='\\s*[·|—–]\\s*';
  const reA=new RegExp('^₹\\s?([\\d,]+(?:\\.\\d{1,2})?)'+SEP+'(Expense|Income|Debit|Credit|Paid|Received|Sent)'+SEP+'([^·|—–]+?)(?:'+SEP+'(.+))?$','i');
  const reB=new RegExp('^(.+?)'+SEP+'(Expense|Income|Debit|Credit|Paid|Received|Sent)'+SEP+'(.+?)'+SEP+'₹\\s?([\\d,]+(?:\\.\\d{1,2})?)$','i');
  const reC=new RegExp('^([A-Za-z][A-Za-z0-9 &/\\-]+?)'+SEP+'₹\\s?([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:\\((\\d{1,3}(?:\\.\\d+)?)%\\))?$','i');
  const reCC=new RegExp('^([A-Za-z][A-Za-z0-9 &/\\-]+?)\\s*:\\s*₹\\s?([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:\\((\\d{1,3}(?:\\.\\d+)?)%\\))?$','i');
  const reT=/^(Total[^:]*|Net[^:]*|Income|Expenses?|Spend(?:ing)?|UPI\s*total|Balance|Savings?)\s*:?\s*(₹[\d,]+(?:\.\d{1,2})?(?:\s*[^.\n]{0,40})?)$/i;
  const reInlineTx=/^(.+?)\s*[-:]\s*₹\s?([\d,]+(?:\.\d{1,2})?)\s*(?:\(([^)]+)\)|\s*[·|]\s*(.+))$/i;

  String(value||'').split(/\n+/).map(l=>l.trim()).filter(Boolean).forEach(l=>{
    const isBullet=/^[*\-•]\s+/.test(l);
    const raw=l.replace(/^[*\-•]\s+/,'').replace(/\*\*/g,'').trim();
    const rawMd=l.replace(/^[*\-•]\s+/,'').trim();
    let m=raw.match(reA),name,meta,amt,inc,status='';
    if(m){inc=/income|credit|received/i.test(m[2]);amt=m[1];name=m[3];meta=m[4]||m[2];status=/pending|unconfirmed/i.test(raw)?'Pending':(inc?'Received':'Debited')}
    else if((m=raw.match(reB))){inc=/income|credit|received/i.test(m[2]);name=m[1];meta=m[3];amt=m[4];status=/pending|unconfirmed/i.test(raw)?'Pending':(inc?'Received':'Debited')}
    else if((m=raw.match(reInlineTx))&&!reT.test(raw)){
      const tag=String(m[3]||m[4]||'');
      if(/expense|income|debit|credit|paid|received|sent|upi|\b\d{1,2}\s+[a-z]{3}\b|\d{4}-\d{2}-\d{2}/i.test(tag)){
        inc=/income|credit|received/i.test(tag);name=m[1];amt=m[2];meta=tag;status=/pending|unconfirmed/i.test(tag)?'Pending':(inc?'Received':'Debited');
      }
    }
    if(amt){rows.push({name:name.trim(),meta:meta.trim(),amt,inc,status:status||'Confirmed'});return}
    const tk=raw.match(reT);
    if(tk){kpis.push({label:tk[1].trim(),value:tk[2].trim(),num:parseNum(tk[2].replace(/[^0-9.,]/g,''))});return}
    if(/^₹[\d,]+(?:\.\d{1,2})?$/.test(raw)){kpis.push({label:'Total',value:raw,num:parseNum(raw.slice(1))});return}
    const c=raw.match(reC)||raw.match(reCC);
    if(c&&!/^total|^net|^income|^expense|^balance|^upi\s*total/i.test(c[1])){
      cats.push({name:c[1].trim(),amt:c[2],num:parseNum(c[2]),pct:c[3]?Math.min(100,Math.round(Number(c[3]))):0});
      return;
    }
    if(/unconfirmed|note:|disclaimer/i.test(raw)&&raw.length<180){notes.push(rawMd);return}
    if(isBullet)bullets.push(rawMd);
    else prose.push(rawMd);
  });

  if(cats.length){
    const sum=cats.reduce((s,c)=>s+c.num,0);
    if(sum>0&&cats.every(c=>!c.pct))cats.forEach(c=>{c.pct=Math.max(1,Math.round((c.num/sum)*100))});
  }
  return {kpis,rows,cats,prose,bullets,notes};
}

function chooseLayout(query,parsed,raw){
  const intent=detectIntent(query);
  if(intent==='credit'||intent==='scan_pay'||intent==='add_tx'){
    if(!parsed.rows.length&&!parsed.cats.length&&parsed.kpis.length<2)return 'text_only';
  }
  if(parsed.rows.length>=2||(intent==='tx_feed'&&parsed.rows.length>=1))return 'tx_feed';
  if(parsed.cats.length>=2||(intent==='breakdown'&&parsed.cats.length>=1))return 'breakdown';
  if(parsed.kpis.length>=1&&(intent==='kpi'||intent==='income'||intent==='cards'||intent==='banks'||intent==='budget'||parsed.kpis.length>=2))return 'kpi_chart';
  if(intent==='kpi'&&/₹\s?[\d,]+/.test(raw)&&raw.length<260)return 'kpi_chart';
  return 'text_only';
}

function extractDelta(text){
  const m=String(text||'').match(/([+\-−]\s?\d+(?:\.\d+)?%\s*(?:vs|from|compared|mom|month)?[^.,;\n]{0,22})|((?:up|down|higher|lower|more|less)\s+(?:by\s+)?\d+(?:\.\d+)?%[^.,;\n]{0,22})/i);
  if(!m)return null;
  const label=(m[1]||m[2]).trim();
  const isDown=/^[-−]|\b(down|lower|less)\b/i.test(label);
  const isUp=/^\+|\b(up|higher|more)\b/i.test(label);
  return {label,dir:isDown?'down':isUp?'up':'neutral'};
}

function renderProse(parsed){
  const out=[];
  parsed.prose.forEach(p=>out.push('<p class="xo-prose">'+inl(p)+'</p>'));
  if(parsed.bullets.length)out.push('<ul class="xo-ul">'+parsed.bullets.map(b=>'<li>'+inl(b)+'</li>').join('')+'</ul>');
  parsed.notes.forEach(n=>out.push('<p class="xo-note">'+inl(n)+'</p>'));
  return out.join('');
}

function renderKPIChart(parsed,raw,query){
  const primary=parsed.kpis[0]||{label:detectIntent(query)==='cards'?'Card summary':'Summary',value:(raw.match(/₹\s?[\d,]+(?:\.\d{1,2})?/)||['₹0'])[0],num:0};
  const valMatch=primary.value.match(/₹\s?[\d,]+(?:\.\d{1,2})?/);
  const headline=valMatch?valMatch[0]:primary.value;
  const delta=extractDelta(raw);
  const extraSegments=parsed.kpis.slice(1).filter(k=>k.num>0);
  const segSource=extraSegments.length?extraSegments:(parsed.cats.length?parsed.cats.map(c=>({label:c.name,value:fmtINR(c.num),num:c.num})):[]);
  let segItems=segSource;
  if(!segItems.length&&parsed.kpis.length===1&&/income/i.test(raw)&&/expense/i.test(raw)){
    const im=raw.match(/income[^₹\n]{0,16}(₹\s?[\d,]+(?:\.\d{1,2})?)/i);
    const em=raw.match(/expense[^₹\n]{0,16}(₹\s?[\d,]+(?:\.\d{1,2})?)/i);
    if(im&&em)segItems=[{label:'Income',value:im[1],num:parseNum(im[1].replace(/[^\d.,]/g,''))},{label:'Expense',value:em[1],num:parseNum(em[1].replace(/[^\d.,]/g,''))}];
  }
  const segTotal=segItems.reduce((s,x)=>s+Math.max(0,x.num),0);
  const bar=segTotal>0?'<div class="xo-seg-chart"><div class="xo-seg-bar" aria-hidden="true">'+segItems.map((x,i)=>'<span style="width:'+Math.max(6,Math.round((x.num/segTotal)*100))+'%;background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></span>').join('')+'</div><div class="xo-seg-legend">'+segItems.slice(0,4).map((x,i)=>'<div class="xo-seg-item"><span class="lbl"><i style="background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></i>'+esc(x.label)+'</span><b>'+esc((x.value.match(/₹\s?[\d,]+(?:\.\d{1,2})?/)||[x.value])[0])+'</b></div>').join('')+'</div></div>':'';
  const subText=parsed.kpis.length>1?'Key figures from your XCard records':primary.label;
  const actions='<div class="xo-kpi-actions"><button type="button" class="xo-action-btn primary" data-q="Show my monthly spending breakdown">Breakdown</button><button type="button" class="xo-action-btn" data-q="Show my recent transactions">View transactions</button></div>';
  return '<div class="xo-surface"><span class="xo-kicker"><i></i>'+esc(primary.label)+'</span><div class="xo-kpi-head"><div class="xo-kpi-main"><div class="xo-kpi-val">'+esc(headline)+'</div><div class="xo-kpi-sub">'+esc(subText)+'</div></div>'+(delta?'<span class="xo-delta '+delta.dir+'">'+esc(delta.label)+'</span>':'')+'</div>'+bar+actions+'</div>'+renderProse(parsed);
}

function renderTxFeed(parsed){
  const summaryText=parsed.prose[0]||(parsed.rows.length+' recent transaction'+(parsed.rows.length===1?'':'s'));
  const body=parsed.rows.map(r=>{
    const ch=esc((r.name.trim().charAt(0)||'₹').toUpperCase());
    const stClass=/pending|unconfirmed/i.test(r.status)?'warn':'ok';
    return '<div class="xo-row'+(r.inc?' in':'')+'"><div class="xo-av" aria-hidden="true">'+ch+'</div><div class="xo-rmid"><b>'+inl(r.name)+'</b><small>'+inl(r.meta)+'</small></div><div class="xo-rright"><em>'+(r.inc?'+':'−')+'₹'+esc(r.amt)+'</em><span class="xo-status '+stClass+'">'+esc(r.status)+'</span></div></div>';
  }).join('');
  const restProse=parsed.prose.slice(1).map(p=>'<p class="xo-prose">'+inl(p)+'</p>').join('')
    +(parsed.bullets.length?'<ul class="xo-ul">'+parsed.bullets.map(b=>'<li>'+inl(b)+'</li>').join('')+'</ul>':'')
    +parsed.notes.map(n=>'<p class="xo-note">'+inl(n)+'</p>').join('');
  return '<div class="xo-surface"><div class="xo-feed-summary"><b>'+inl(summaryText.slice(0,56))+'</b><span>'+parsed.rows.length+' items</span></div><div class="xo-ledger">'+body+'</div><button type="button" class="xo-viewall" data-q="Show my last 30 transactions">View all transactions '+svg('arrowR',14)+'</button></div>'+restProse;
}

function renderBreakdown(parsed){
  const sorted=parsed.cats.slice().sort((a,b)=>b.num-a.num);
  const sum=sorted.reduce((s,c)=>s+c.num,0);
  const totalLabel=parsed.kpis[0]?parsed.kpis[0].value:fmtINR(sum);
  const totalMatch=totalLabel.match(/₹\s?[\d,]+(?:\.\d{1,2})?/);
  const headline=totalMatch?totalMatch[0]:fmtINR(sum);
  const stack='<div class="xo-stack" aria-hidden="true">'+sorted.map((c,i)=>'<div style="width:'+Math.max(4,c.pct)+'%;background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></div>').join('')+'</div>';
  const highlights=sorted.slice(0,2).map((c,i)=>'<span class="xo-hl"><i style="background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></i>Top '+(i+1)+': '+esc(c.name)+' ('+c.pct+'%)</span>').join('');
  const bars='<div class="xo-catl">'+sorted.map((c,i)=>'<div class="xo-cat"><div class="xo-cat-top"><span><i style="background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></i>'+esc(c.name)+'</span><div><small>'+c.pct+'%</small><b>₹'+esc(c.amt)+'</b></div></div><div class="xo-cat-track"><span style="width:'+Math.max(4,c.pct)+'%;background:'+CAT_COLORS[i%CAT_COLORS.length]+'"></span></div></div>').join('')+'</div>';
  return '<div class="xo-surface"><span class="xo-kicker"><i></i>Spending Breakdown</span><div class="xo-bd-head"><b>'+esc(headline)+'</b><span>'+sorted.length+' categor'+(sorted.length===1?'y':'ies')+'</span></div>'+stack+(highlights?'<div class="xo-highlights">'+highlights+'</div>':'')+bars+'</div>'+renderProse(parsed);
}

function formatReply(value,query){
  const raw=String(value||'');
  const parsed=parseReply(raw);
  const layout=chooseLayout(query,parsed,raw);
  let html='';
  if(layout==='kpi_chart')html=renderKPIChart(parsed,raw,query);
  else if(layout==='tx_feed')html=renderTxFeed(parsed);
  else if(layout==='breakdown')html=renderBreakdown(parsed);
  else html=renderProse(parsed)||('<p class="xo-prose">'+inl(raw)+'</p>');
  return {html,layout};
}

function followUpChips(query,layout){
  const intent=detectIntent(query);
  const norm=String(query||'').toLowerCase().trim();
  const map={
    kpi:[['Compare last month','Compare this month spending with last month'],['Top UPI merchants','Show my top UPI merchants this month'],['Recent transactions','Show my recent transactions']],
    tx_feed:[['Spending breakdown','Show my monthly spending breakdown'],['Largest expense','What is my largest expense this month?'],['Income received','Show my recent income transactions']],
    breakdown:[['Top merchant','Which merchant did I spend the most on?'],['Set budget','Help me set a monthly budget from my spending'],['Compare last month','Compare this month spending with last month']],
    cards:[['Bank accounts','Show my saved bank accounts'],['Monthly spending','Show my monthly spending breakdown'],['Recent transactions','Show my recent transactions']],
    banks:[['Card summary','Show my card summary'],['Recent transactions','Show my recent transactions'],['This month’s income','Show my income total this month']],
    income:[['Income vs expense','Compare my income and expenses this month'],['Recent credits','Show my recent income transactions'],['Spending breakdown','Show my monthly spending breakdown']],
    budget:[['Spending breakdown','Show my monthly spending breakdown'],['Top expenses','Show my largest expenses this month'],['UPI total','Show this month UPI total']],
    credit:[['Card summary','Show my card summary'],['Utilization tips','How do I keep credit card utilization low?'],['Recent transactions','Show my recent transactions']],
    add_tx:[['Recent transactions','Show my recent transactions'],['Monthly total','Show this month UPI total'],['Add another','I want to log another transaction']],
    scan_pay:[['This month’s UPI total','Show this month UPI total'],['Recent transactions','Show my recent transactions'],['Log a payment','Help me log a manual UPI payment']],
    general:layout==='tx_feed'
      ?[['Spending breakdown','Show my monthly spending breakdown'],['UPI total','Show this month UPI total'],['Card summary','Show my card summary']]
      :[['This month’s UPI total','Show this month UPI total'],['Recent transactions','Show my recent transactions'],['Spending breakdown','Show my monthly spending breakdown']]
  };
  const list=(map[intent]||map.general).filter(c=>c[1].toLowerCase().trim()!==norm);
  return list.slice(0,3);
}

function addUser(t){const b=$('.xo-thread');if(!b)return;b.classList.remove('is-home');$('.xo-welcome')?.remove();const sc=$('.xo-chips');if(sc)sc.innerHTML='';const e=document.createElement('div');e.className='xo-user';e.textContent=String(t||'');b.appendChild(e);expandSheet(true);scrollLatest()}
function addAI(t,query){
  const b=$('.xo-thread');if(!b)return;
  const {html,layout}=formatReply(t,query);
  const chips=followUpChips(query,layout);
  const chipHTML=chips.length?'<div class="xo-followups" aria-label="Suggested follow-ups">'+chips.map(c=>'<button type="button" class="xo-fchip" data-q="'+esc(c[1])+'">'+esc(c[0])+'</button>').join('')+'</div>':'';
  const e=document.createElement('article');e.className='xo-ai';e.dataset.raw=String(t||'');e.dataset.layout=layout;
  e.innerHTML=html+'<div class="xo-acts2"><button class="xo-ab" data-a="copy" aria-label="Copy" title="Copy">'+svg('copy',14)+'</button><button class="xo-ab" data-a="like" aria-label="Helpful" title="Helpful">'+svg('like',14)+'</button><button class="xo-ab" data-a="retry" aria-label="Regenerate" title="Regenerate">'+svg('retry',14)+'</button></div>'+chipHTML;
  b.appendChild(e);expandSheet(true);scrollLatest();
}

function context(){const s=window.XApp?.get?.()||{};const active=(s.transactions||[]).filter(t=>t&&t.status!=='failed'&&t.status!=='reversed');return{currency:s.cur||'INR',transactions:active.slice().sort((a,b)=>(Number(b.timestamp)||Date.parse(b.date||'')||0)-(Number(a.timestamp)||Date.parse(a.date||'')||0)).slice(0,60).map(t=>({id:t.id,amount:Number(t.amount)||0,direction:t.direction,category:t.category,counterparty:t.counterparty,bankName:t.bankName||'',accountHint:String(t.accountHint||t.account||'').replace(/\D/g,'').slice(-4),reference:t.reference||'',status:t.status||'confirmed',date:t.timestamp?new Date(Number(t.timestamp)).toISOString().slice(0,10):t.date,source:t.source})),cards:(s.cards||[]).map(c=>({id:c.id,brand:c.brand,last4:String(c.last4||c.num||'').slice(-4)})),banks:(s.banks||[]).map(b=>({id:b.id,bank:b.bank,last4:String(b.last4||b.acc||'').slice(-4)}))}}

function greetingTitle(){
  const h=new Date().getHours();
  if(h<12)return 'Good morning!';
  if(h<17)return 'Good afternoon!';
  return 'Good evening!';
}
function shortcutChipsHTML(){
  const shortcuts=[
    ['scan','Scan & Pay','Help me scan and pay or log a quick UPI payment'],
    ['shield','Credit Score','How can I track and improve my credit score?'],
    ['target','Set Budget','Help me set a monthly budget based on my spending']
  ];
  return shortcuts.map(c=>'<button type="button" class="xo-chip" data-q="'+esc(c[2])+'">'+svg(c[0],14)+'<span>'+esc(c[1])+'</span></button>').join('');
}
function welcome(){
  const cards=[
    ['rupee','blue','This month’s UPI total','Show this month UPI total'],
    ['list','indigo','Recent transactions','Show my recent transactions'],
    ['chart','emerald','Spending breakdown','Show my monthly spending breakdown'],
    ['card','slate','Card balances','Show my card summary']
  ];
  return '<div class="xo-welcome"><div class="xo-greet"><h2>'+greetingTitle()+'</h2><p>Aaj kya check karna hai?</p></div><div class="xo-grid">'+cards.map(c=>'<button type="button" class="xo-card" data-q="'+esc(c[3])+'"><span class="xo-card-ico '+c[1]+'">'+(c[0]==='rupee'?'₹':svg(c[0],18))+'</span><span class="xo-card-title">'+esc(c[2])+'</span></button>').join('')+'</div></div>';
}

function attachDrag(panel,zone){
  let dragging=false,startY=0,startH=0;
  const onStart=e=>{
    if(e.target.closest('button'))return;
    const pt=e.touches?e.touches[0]:e;
    dragging=true;startY=pt.clientY;startH=panel.getBoundingClientRect().height;
    panel.classList.add('is-dragging');
  };
  const onMove=e=>{
    if(!dragging)return;
    const pt=e.touches?e.touches[0]:e;
    const dy=startY-pt.clientY;
    const vh=window.innerHeight||720;
    const next=Math.max(220,Math.min(vh*0.88,startH+dy));
    panel.style.height=next+'px';
    if(e.cancelable)e.preventDefault();
  };
  const onEnd=()=>{
    if(!dragging)return;
    dragging=false;panel.classList.remove('is-dragging');
    const vh=window.innerHeight||720;
    const h=panel.getBoundingClientRect().height;
    const ratio=h/vh;
    panel.style.height='';
    if(ratio<0.42){close();return}
    if(ratio>=(DEFAULT_VH+EXPANDED_VH)/200)panel.classList.add('is-expanded');
    else panel.classList.remove('is-expanded');
  };
  zone.addEventListener('touchstart',onStart,{passive:true});
  zone.addEventListener('touchmove',onMove,{passive:false});
  zone.addEventListener('touchend',onEnd);
  zone.addEventListener('touchcancel',onEnd);
  zone.addEventListener('mousedown',onStart);
  window.addEventListener('mousemove',onMove);
  window.addEventListener('mouseup',onEnd);
  layer._cleanupDrag=()=>{window.removeEventListener('mousemove',onMove);window.removeEventListener('mouseup',onEnd)};
}

function open(){
  if(layer)return;
  layer=document.createElement('div');layer.id='xora-layer';
  layer.innerHTML='<section id="xora-panel" role="dialog" aria-modal="true" aria-label="Xora AI">'
    +'<div class="xo-head-wrap" id="xo-drag"><div class="xo-grab-zone" aria-hidden="true"><div class="xo-grab"></div></div>'
    +'<header class="xo-head"><div class="xo-brand"><div class="xo-orb">'+icon+'</div><div class="xo-id"><span class="xo-title">Xora</span><span class="xo-online"><i></i>Online</span></div></div>'
    +'<div class="xo-acts"><button type="button" class="xo-ib" id="xo-new" title="New chat" aria-label="New chat">'+svg('pen',16)+'</button><button type="button" class="xo-ib" id="xo-close" title="Close" aria-label="Close">'+svg('x',18)+'</button></div></header></div>'
    +'<main class="xo-thread is-home" aria-live="polite">'+welcome()+'</main>'
    +'<footer class="xo-dock"><div class="xo-chips">'+shortcutChipsHTML()+'</div>'
    +'<form class="xo-pill" id="xo-form"><input id="xo-input" placeholder="Ask Xora..." autocomplete="off" aria-label="Ask Xora"><button type="button" class="xo-mic" id="xo-mic" aria-label="Voice input" aria-pressed="false" title="Voice input">'+svg('mic',17)+'</button><button type="submit" class="xo-send" id="xo-send" aria-label="Send message">'+svg('up',17)+'</button></form></footer>'
    +'<div class="xo-toast"></div></section>';
  document.body.appendChild(layer);
  attachDrag($('#xora-panel'),$('#xo-drag'));
  layer.addEventListener('click',e=>{
    if(e.target===layer){close();return}
    const q=e.target.closest('[data-q]');if(q){send(q.dataset.q);return}
    if(e.target.closest('[data-retry]')){send(lastQuery,{retry:true});return}
    const a=e.target.closest('[data-a]');if(!a)return;
    const msg=a.closest('.xo-ai');
    if(a.dataset.a==='copy')copyText(msg?.dataset.raw||'');
    else if(a.dataset.a==='like'){a.classList.toggle('on');toast(a.classList.contains('on')?'Marked helpful':'Feedback removed')}
    else send(lastQuery,{retry:true});
  });
  $('#xo-close').onclick=close;
  $('#xo-mic').onclick=toggleVoice;
  $('#xo-new').onclick=()=>{
    if(busy)return;
    stopVoice();
    history=[];
    const t=$('.xo-thread');if(t){t.classList.add('is-home');t.innerHTML=welcome()}
    const c=$('.xo-chips');if(c)c.innerHTML=shortcutChipsHTML();
    expandSheet(false);
  };
  $('#xo-form').onsubmit=e=>{e.preventDefault();const i=$('#xo-input'),q=i.value.trim();if(q){i.value='';send(q)}};
}
function copyText(t){
  const done=()=>toast('Copied to clipboard'),fail=()=>toast('Unable to copy');
  if(navigator.clipboard?.writeText){navigator.clipboard.writeText(t).then(done,fail);return}
  const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();
  try{document.execCommand('copy');done()}catch(e){fail()}ta.remove();
}
function close(){stopVoice();layer?._cleanupDrag?.();layer?.remove();layer=null;history=[];busy=false}
function tool(name,a){const s=window.XApp?.get?.();if(!s)throw Error('XCard data is not ready');const tx=(s.transactions||[]).filter(t=>t&&t.status!=='failed'&&t.status!=='reversed');const stamp=t=>{const n=Number(t.timestamp);if(Number.isFinite(n)&&n>0)return n;const d=Date.parse(t.date||'');return Number.isFinite(d)?d:0};const toMinor=x=>Math.round((Number(x)||0)*100);if(name==='get_transactions'){let r=tx.filter(t=>(!a.direction||t.direction===a.direction)).sort((x,y)=>stamp(y)-stamp(x));return r.slice(0,30).map(t=>({date:t.timestamp?new Date(stamp(t)).toISOString().slice(0,10):t.date,amount:t.amount,direction:t.direction,category:t.category,counterparty:t.counterparty,bankName:t.bankName||'',accountHint:String(t.accountHint||t.account||'').replace(/\D/g,'').slice(-4),reference:t.reference||'',source:t.source}))}if(name==='get_cards')return(s.cards||[]).map(c=>({brand:c.brand,last4:String(c.last4||c.num||'').slice(-4),type:c.type}));if(name==='get_banks')return(s.banks||[]).map(b=>({bank:b.bank,last4:String(b.last4||b.acc||'').slice(-4)}));if(name==='report_summary'){const d=new Date(),r=tx.filter(t=>{const x=new Date(stamp(t));return x.getTime()>0&&x.getMonth()===d.getMonth()&&x.getFullYear()===d.getFullYear()});const tot=r.reduce((o,t)=>{const m=toMinor(t.amount);if(t.direction==='income')o.incomeMinor+=m;else o.expenseMinor+=m;o.count++;return o},{incomeMinor:0,expenseMinor:0,count:0});return {month:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),income:tot.incomeMinor/100,expense:tot.expenseMinor/100,net:(tot.incomeMinor-tot.expenseMinor)/100,count:tot.count}}if(name==='add_transaction'){const amount=Number(a.amount);if(!(amount>0)||!['income','expense'].includes(a.direction))throw Error('Invalid amount or transaction type');const item={id:'xora-'+Date.now(),amount:Math.round(amount*100)/100,direction:a.direction,counterparty:String(a.counterparty||'Xora entry').slice(0,80),category:String(a.category||'Other').slice(0,40),note:String(a.note||'Added with Xora AI').slice(0,180),source:'manual',status:'confirmed',timestamp:Date.now()};s.transactions=[...(s.transactions||[]),item];window.XApp.set(s);return{added:true,transaction:item}}throw Error('Unsupported Xora action')}
function confirmAdd(a){return new Promise(resolve=>{const d=document.createElement('div');d.className='xo-confirm';d.innerHTML='<div><h3>Confirm transaction</h3><p>Add ₹'+Number(a.amount||0).toLocaleString('en-IN')+' as '+esc(a.direction||'expense')+(a.counterparty?' · '+esc(a.counterparty):'')+'? This updates your XCard transaction list.</p><div class="b"><button class="no">Cancel</button><button class="yes">Allow</button></div></div>';$('#xora-panel').appendChild(d);d.querySelector('.no').onclick=()=>{d.remove();resolve(false)};d.querySelector('.yes').onclick=()=>{d.remove();resolve(true)}})}
async function send(message,options={}){
  if(busy||!message)return;
  lastQuery=message;busy=true;
  if(options.retry)layer?.querySelectorAll('.xo-err').forEach(e=>e.remove());else addUser(message);
  const box=$('.xo-thread'),think=document.createElement('div');
  think.className='xo-think';think.innerHTML='<div class="xo-dots" aria-hidden="true"><span></span><span></span><span></span></div><em>Thinking</em>';
  box?.appendChild(think);scrollLatest();
  const btn=$('#xo-send');if(btn)btn.disabled=true;
  try{
    let r=await window.XN?.xoraCall?.({message,history,context:context()});
    if(!r)throw Error('Xora service is not connected');
    let count=0;
    while(r.toolCall&&count++<4){
      const c=r.toolCall;let result;
      if(c.name==='add_transaction'){result=(await confirmAdd(c.args))?tool(c.name,c.args):{cancelled:true}}else result=tool(c.name,c.args);
      history=r.contents||history;
      r=await window.XN.xoraCall({toolResult:{name:c.name,response:result},history,context:context()});
    }
    think.remove();addAI(r.reply||'I could not prepare a response.',lastQuery);history=r.contents||history;
  }catch(e){
    think.remove();
    const el=document.createElement('div');el.className='xo-err';
    const detail=String(e?.message||'').slice(0,200);
    el.innerHTML='<p>Unable to reach Xora right now.'+(detail?'<small></small>':' Check your connection and try again.')+'</p><button type="button" class="xo-retry" data-retry>Retry</button>';
    if(detail)el.querySelector('small').textContent=detail;
    box?.appendChild(el);scrollLatest();
  }finally{busy=false;const b=$('#xo-send');if(b)b.disabled=false}
}
function mount(){document.addEventListener('click',e=>{if(e.target.closest('[data-act="xora"]')){e.stopPropagation();open()}},true)}
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
