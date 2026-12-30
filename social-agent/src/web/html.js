import { AVISOS_HTML } from './avisos.js';
// Utilidades de HTML del lado del servidor (sin frameworks).
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Etiqueta de plantilla que escapa los valores interpolados salvo los marcados con raw().
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => {
    const val = Array.isArray(v) ? v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('') : v instanceof Raw ? v.s : esc(v);
    out += val + strings[i + 1];
  });
  return raw(out);
}

const CSS = `
@font-face{font-family:"Inter Tight";font-weight:400;font-display:swap;src:url(/fonts/inter-tight-latin-400-normal.woff2) format("woff2")}
@font-face{font-family:"Inter Tight";font-weight:500;font-display:swap;src:url(/fonts/inter-tight-latin-500-normal.woff2) format("woff2")}
@font-face{font-family:"Inter Tight";font-weight:600;font-display:swap;src:url(/fonts/inter-tight-latin-600-normal.woff2) format("woff2")}
@font-face{font-family:"Inter Tight";font-weight:300;font-display:swap;src:url(/fonts/inter-tight-latin-300-normal.woff2) format("woff2")}
:root{--bg:#121110;--card:rgba(255,246,232,.045);--card2:rgba(255,246,232,.08);--ink:#f4f0e8;--muted:#a39d93;--line:rgba(255,240,220,.09);
--accent:#d7ff3f;--accent-ink:#0b0d06;--blue:#2f6bff;--ok:#4ade80;--warn:#fbbf24;--bad:#f87171;--radius:24px;color-scheme:dark}
*{box-sizing:border-box}html{background:var(--bg)}
body{margin:0;min-height:100vh;color:var(--ink);font:15px/1.5 "Inter Tight",system-ui,-apple-system,"Segoe UI",sans-serif;
background:radial-gradient(1000px 700px at 0% -10%,rgba(246,238,222,.09),transparent 60%),radial-gradient(900px 700px at 100% 110%,rgba(222,170,60,.10),transparent 60%),var(--bg);background-attachment:fixed}
a{color:inherit}
.layout{display:grid;grid-template-columns:84px minmax(0,1fr);min-height:100vh}
.side{position:sticky;top:0;height:100vh;padding:18px 0;display:flex;flex-direction:column;align-items:center;gap:10px;border-right:1px solid var(--line);background:rgba(0,0,0,.25);backdrop-filter:blur(14px)}
.side .logo{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;font-weight:700;font-size:20px;color:var(--accent-ink);background:var(--accent);margin-bottom:14px;text-decoration:none;box-shadow:0 0 30px rgba(198,255,61,.25)}
.side a.nav{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:var(--muted);text-decoration:none;position:relative}
.side a.nav:hover,.side a.nav.on{background:var(--card2);color:var(--ink)}
.side a.nav.on::before{content:"";position:absolute;left:-16px;width:4px;height:22px;border-radius:4px;background:var(--accent)}
.side a.nav span{position:absolute;left:62px;white-space:nowrap;background:#24211e;color:#f4f0e8;z-index:5;padding:4px 10px;border-radius:8px;font-size:12px;opacity:0;pointer-events:none;transition:.15s}
.side a.nav:hover span{opacity:1}.side .bottom{margin-top:auto}
.side svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.top{display:flex;align-items:center;gap:14px;padding:22px 32px 0}.top .brand{font-weight:600;font-size:15px;color:var(--muted)}
main{max-width:1380px;padding:18px 32px 90px}
.solo main{margin:0 auto}
h1{font-size:42px;font-weight:300;margin:0 0 6px;letter-spacing:-.035em;line-height:1.05}
h2{font:500 11px/1.4 ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.2em;text-transform:uppercase;color:#cfc9bf;margin:34px 0 14px}
.muted{color:var(--muted)}.small{font-size:13px}
.grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(330px,1fr))}
.card{background:linear-gradient(160deg,rgba(255,250,240,.09),rgba(255,250,240,.03));border:1px solid rgba(255,240,220,.1);border-radius:var(--radius);padding:20px;backdrop-filter:blur(18px);box-shadow:0 24px 60px rgba(0,0,0,.3)}
.mono{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:10.5px;letter-spacing:.2em;text-transform:uppercase}
a.card{display:block;transition:.15s}a.card:hover{background:var(--card2);transform:translateY(-2px)}
.kpis{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin:22px 0 6px}
.kpi{background:linear-gradient(160deg,#f6f3ed,#ebe7df);color:#1d1b18;border-radius:22px;padding:16px 18px;position:relative;overflow:hidden;box-shadow:0 14px 34px rgba(0,0,0,.25)}
.kpi b{display:block;font-size:38px;font-weight:300;letter-spacing:-.04em;line-height:1.05}
.kpi small{color:#6f6a62;font-size:12.5px;display:flex;align-items:center;gap:8px}.kpi small i{width:8px;height:8px;border-radius:50%;display:inline-block}
.kpi.hot{outline:1.5px solid #c9f53a;box-shadow:0 0 0 5px rgba(201,245,58,.16),0 14px 34px rgba(0,0,0,.25)}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.spread{justify-content:space-between}
.badge{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:99px;font-size:12px;font-weight:600;background:var(--card2);color:var(--ink);white-space:nowrap}
.badge::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.9}
.b-pendiente,.b-necesita_asset{background:rgba(251,191,36,.14);color:#fcd34d}.b-aprobado{background:rgba(74,222,128,.13);color:#86efac}
.b-publicado{background:rgba(198,255,61,.16);color:var(--accent)}.b-error,.b-error_generacion,.b-rechazado{background:rgba(248,113,113,.14);color:#fca5a5}
.b-generando,.b-cambios_solicitados,.b-publicando{background:rgba(47,107,255,.18);color:#93b4ff}
.chip{display:inline-flex;align-items:center;gap:7px;font:500 10.5px ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.16em;text-transform:uppercase;color:#cfc9bf}.chip i{width:9px;height:9px;border-radius:50%}
.carousel{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;border-radius:16px}.carousel img{flex:0 0 88%;width:88%;scroll-snap-align:start;border-radius:16px;display:block}
.media{width:100%;border-radius:18px;background:#000;display:block;max-height:540px;object-fit:contain}
textarea,input,select{width:100%;font:inherit;padding:11px 14px;border:1px solid rgba(255,240,220,.12);border-radius:14px;background:rgba(0,0,0,.3);color:var(--ink);outline:none}
textarea:focus,input:focus,select:focus{border-color:rgba(215,255,63,.6);box-shadow:0 0 0 3px rgba(215,255,63,.12)}
input[type=file]::file-selector-button{border:0;border-radius:99px;padding:7px 14px;margin-right:10px;background:var(--card2);color:var(--ink);font:inherit;font-weight:600;cursor:pointer}
textarea{min-height:130px}textarea.code{font:13px/1.5 ui-monospace,Menlo,monospace;min-height:260px}
label{display:block;font-size:13px;font-weight:500;margin:14px 0 6px;color:#d6d0c6}
button,.btn{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:99px;padding:10px 20px;font:inherit;font-weight:600;cursor:pointer;background:#f4f1eb;color:#1d1b18;text-decoration:none;transition:.15s}
button:hover,.btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
.btn-ok,.btn-accent{background:var(--accent);color:var(--accent-ink);box-shadow:0 8px 24px rgba(198,255,61,.18)}
.btn-warn{background:rgba(255,255,255,.07);color:var(--ink);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(10px)}.btn-bad{background:transparent;color:var(--bad);border:1px solid rgba(248,113,113,.5)}
form.inline{display:inline}
.variant{border:1px solid var(--line);border-radius:16px;padding:12px 14px;margin:8px 0;cursor:pointer;background:rgba(0,0,0,.2)}
.variant:has(input:checked){border-color:var(--accent);box-shadow:0 0 0 3px rgba(198,255,61,.12)}.variant input{width:auto;margin-right:6px;accent-color:#c6ff3d}
input[type=checkbox],input[type=radio]{accent-color:#c6ff3d}
.warn{background:rgba(251,191,36,.1);color:#fcd34d;border-radius:14px;padding:10px 14px;font-size:13px;margin:10px 0}
.okmsg{background:rgba(74,222,128,.1);color:#86efac;border-radius:14px;padding:10px 14px;font-size:13px;margin:10px 0;word-break:break-word}
.err{background:rgba(248,113,113,.1);color:#fca5a5;border-radius:14px;padding:10px 14px;font-size:13px;margin:10px 0;word-break:break-word}
details summary{cursor:pointer;font-weight:500;color:#d6d0c6}details[open] summary{margin-bottom:6px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;padding:11px 10px;border-bottom:1px solid rgba(255,240,220,.08);vertical-align:top}th{font:500 10px ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.18em;text-transform:uppercase;color:#a39d93}tr:last-child td{border-bottom:0}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0 8px}
.tabs a{padding:8px 16px;border-radius:99px;text-decoration:none;color:#d9d4cb;font-size:14px;white-space:nowrap;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}.tabs a:hover{background:rgba(255,255,255,.12)}
.tabs a.on{background:#f4f1eb;color:#1d1b18;font-weight:600}
.pills{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:16px 0}
.pills a{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;text-decoration:none;color:#d9d4cb;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);font-size:13.5px;font-weight:500}
.pills a.on{color:#1d1b18;background:#f4f1eb;border-color:#f4f1eb}.pills a.on em{background:rgba(0,0,0,.08)}.pills a em{font-style:normal;background:rgba(255,255,255,.08);border-radius:99px;padding:0 8px;font-size:12px}
.tags{color:#93b4ff;font-size:13px}.split{display:grid;gap:18px;grid-template-columns:1fr 1fr}
.avatar{width:46px;height:46px;border-radius:14px;background:var(--card2);display:grid;place-items:center;overflow:hidden;font-weight:700}.avatar img{width:100%;height:100%;object-fit:contain;background:#000}
.mtop,.side .mas,#k-mas{display:none}.side .nav i{font-style:normal}
@media (max-width:760px){:root{--nav:calc(60px + env(safe-area-inset-bottom));--tope:calc(56px + env(safe-area-inset-top))}.layout{grid-template-columns:minmax(0,1fr);align-content:start;padding:var(--tope) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
.mtop{position:fixed;top:0;left:0;right:0;z-index:58;height:var(--tope);padding:env(safe-area-inset-top) 166px 0 14px;display:flex;align-items:center;gap:10px;background:var(--bg);border-bottom:1px solid var(--line)}.mtop a{flex:none;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:17px;text-decoration:none}.mtop b{min-width:0;font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.side{position:fixed;top:auto;bottom:0;left:0;right:0;z-index:59;height:var(--nav);flex-direction:row;justify-content:space-around;gap:0;padding:4px 6px env(safe-area-inset-bottom);border-right:0;border-top:1px solid var(--line);background:var(--bg)!important;backdrop-filter:none}.side .logo,.side .nav:not(.m){display:none}.side .bottom{display:contents}
.side .nav.m,#k-mas .nav{flex:1 1 0;min-width:0;width:auto;height:52px;margin:0;padding:4px 2px;border:0;border-radius:14px;box-shadow:none;background:none;color:var(--muted);font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-decoration:none;cursor:pointer}.side .nav.on,#k-mas .nav.on{color:var(--ink);background:var(--card2)}.side .nav.m svg,#k-mas .nav svg{width:22px;height:22px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.side .nav.m span,.side .nav.m:hover span,#k-mas .nav span{position:static;opacity:1;padding:0 3px;letter-spacing:0;border-radius:0;background:none;color:inherit;max-width:100%;font-size:11px;line-height:1.15;text-align:center;overflow:hidden;text-overflow:ellipsis}.side .nav i,.side .nav.on::before{display:none}
#k-mas.on{display:block;position:fixed;inset:0;z-index:57;background:rgba(0,0,0,.5)}#k-mas>div{position:absolute;left:0;right:0;bottom:var(--nav);max-height:calc(100% - var(--tope) - var(--nav) - 20px);overflow-y:auto;padding:14px 10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;background:var(--bg);border-top:1px solid var(--line);border-radius:22px 22px 0 0}#k-mas .nav{height:auto;min-height:74px;padding:8px 6px;gap:6px}#k-mas .nav span{font-size:12px}
main{padding:14px 16px calc(var(--nav) + 24px)}.top{padding:16px 16px 0}h1{font-size:30px}.split{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:10px}.kpi{padding:14px;border-radius:18px}.kpi b{font-size:30px}.grid{grid-template-columns:1fr}}
`;

const FRECUENTES = ['/app', '/app/leads', '/app/embudo', '/app/citas', '/app/analitica', '/app/posts'];
const ICON = {
  mas: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2"/>',
  send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
  coment: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 10.5h7M8.5 13.5h4.5"/>',
  funnel: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20c0-2.6-1.5-4.5-3.8-5.2"/>',
  post: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="M20 15l-5-5-9 9"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
 brain: '<path d="M9 4a3 3 0 0 0-3 3v.5A3 3 0 0 0 4 10.3 3 3 0 0 0 5 15a3 3 0 0 0 4 4.2V4zM15 4a3 3 0 0 1 3 3v.5a3 3 0 0 1 2 2.8 3 3 0 0 1-1 4.7 3 3 0 0 1-4 4.2V4z"/>',
 chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  help: '<path d="M4 5h16v11H8l-4 4z"/><path d="M10 9.5a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9V13M12 15.2v.1"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
};
const TEMA_HTML = `<button type="button" id="k-tema" title="Modo claro / oscuro" aria-label="Cambiar a modo claro u oscuro"><svg class="luna" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sol" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
<script>(function(){var b=document.getElementById('k-tema'),d=document.getElementById('ky-b');function pos(){b.style.right=(d&&d.offsetWidth?(innerWidth<=760?12:18)+d.offsetWidth+(innerWidth<=760?8:10):18)+'px';}pos();addEventListener('load',pos);addEventListener('resize',pos);
b.addEventListener('click',function(){var h=document.documentElement,c=h.dataset.tema!=='claro';if(c)h.dataset.tema='claro';else delete h.dataset.tema;try{localStorage.setItem('k-tema',c?'claro':'oscuro')}catch(e){}});})();</script>`;
export const icon = (k) => `<svg viewBox="0 0 24 24">${ICON[k] || ''}</svg>`;

/**
 * side: lista de enlaces de la barra lateral [{href, icon, label, on, bottom}] (panel de agencia).
 * Sin side: página simple (portal del cliente, login).
 */

// Chat de ayuda de Kuper (solo en el panel de las marcas): dudas de cómo usar el panel.
const AYUDA_WA = 'https://wa.me/525552173832?text=' + encodeURIComponent('Hola, necesito ayuda con mi panel de Kuper');
const AYUDA_HTML = `<style>
#ky-b{position:fixed;right:18px;bottom:18px;z-index:60;border:0;border-radius:99px;box-sizing:border-box;height:44px;padding:0 18px;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:14px;line-height:1;font-family:inherit;box-shadow:0 12px 30px rgba(0,0,0,.35);cursor:pointer;display:flex;gap:8px;align-items:center}
#ky-p{position:fixed;right:18px;bottom:76px;z-index:61;width:min(380px,calc(100vw - 24px));height:min(540px,calc(100vh - 110px));display:none;flex-direction:column;background:#1a1816;border:1px solid var(--line);border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.5);overflow:hidden}
#ky-p.on{display:flex}#ky-h{padding:14px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}
#ky-m{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px}
.ky-x{padding:9px 12px;border-radius:14px;max-width:88%;white-space:pre-wrap;line-height:1.45}.ky-yo{align-self:flex-end;background:rgba(255,255,255,.1)}.ky-el{align-self:flex-start;background:rgba(198,255,61,.1)}
#ky-f{display:flex;gap:6px;padding:10px;border-top:1px solid var(--line)}#ky-f input{flex:1}
@media print{#ky-b,#ky-p{display:none!important}}</style>
<button id="ky-b" type="button" aria-label="Ayuda">?<span>¿Dudas?</span></button>
<div id="ky-p" role="dialog" aria-label="Ayuda de Kuper"><div id="ky-h"><b>Ayuda de Kuper</b><button type="button" id="ky-c" style="background:none;border:0;color:inherit;font-size:20px;cursor:pointer" aria-label="Cerrar">×</button></div>
<div id="ky-m"><div class="ky-x ky-el">Hola 👋 Pregúntame cómo usar tu panel: por ejemplo "¿cómo pauso al agente?" o "¿cómo mando una campaña?".</div></div>
<form id="ky-f" autocomplete="off"><input id="ky-q" maxlength="600" placeholder="Escribe tu duda…"><button class="btn-accent" style="padding:8px 12px">Enviar</button></form></div>
<script>(()=>{const p=document.getElementById('ky-p'),m=document.getElementById('ky-m'),f=document.getElementById('ky-f'),q=document.getElementById('ky-q'),h=[];
document.getElementById('ky-b').onclick=()=>{p.classList.toggle('on');if(p.classList.contains('on'))q.focus();};document.getElementById('ky-c').onclick=()=>p.classList.remove('on');
const add=(t,c)=>{const d=document.createElement('div');d.className='ky-x '+c;d.textContent=t;m.append(d);m.scrollTop=m.scrollHeight;return d;};
f.onsubmit=async(e)=>{e.preventDefault();const t=q.value.trim();if(!t)return;q.value='';add(t,'ky-yo');const w=add('…','ky-el');
try{const r=await fetch('/app/ayuda',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pregunta:t,historial:h})});const j=await r.json();if(!r.ok)throw new Error(j.error);
w.textContent=j.respuesta;h.push({rol:'yo',texto:t},{rol:'ayuda',texto:j.respuesta});
if(j.hablar_con_kuper){const a=document.createElement('a');a.href=${JSON.stringify(AYUDA_WA)};a.target='_blank';a.rel='noopener';a.textContent='Escribir a Kuper por WhatsApp →';a.style.cssText='display:block;margin-top:8px;font-weight:700';w.append(a);}}
catch(err){w.textContent=(err instanceof TypeError?'No pude conectarme.':(err.message||'No pude contestar.'))+' ';const a=document.createElement('a');a.href=${JSON.stringify(AYUDA_WA)};a.target='_blank';a.textContent='Escríbenos por WhatsApp';w.append(a);}m.scrollTop=m.scrollHeight;};})();</script>`;

export function page({ title, body, side = null, brand = '', mark = 'K' }) {
  const ayuda = side && side.some((l) => l.href === '/app') ? AYUDA_HTML : '';
  // En celular: barra de abajo con lo más usado (clase m) y "Más" con el resto; arriba, el nombre de la sección.
  const todas = side && side.length <= 5, frec = todas ? side : side ? [...FRECUENTES.map((h) => side.find((l) => l.href === h)).filter(Boolean), ...side.filter((l) => !l.bottom && !FRECUENTES.includes(l.href))].slice(0, 4) : [];
  const clase = (l) => `nav${l.on ? ' on' : ''}${frec.includes(l) ? ' m' : ''}`, nombre = (l) => (l.label === 'Embudo de ventas' ? 'Embudo<i> de ventas</i>' : esc(l.label));
  const nav = side ? `<header class="mtop"><a href="${esc(side.find((l) => l.logo)?.href || '/admin')}" aria-label="Inicio">${esc(mark)}</a><b>${esc(side.find((l) => l.on)?.label || 'Kuper')}</b></header><aside class="side"><a class="logo" href="${esc(side.find((l) => l.logo)?.href || '/admin')}" title="Inicio">${esc(mark)}</a>
${side.filter((l) => !l.bottom).map((l) => `<a class="${clase(l)}" href="${esc(l.href)}">${icon(l.icon)}<span>${nombre(l)}</span></a>`).join('')}
<div class="bottom">${side.filter((l) => l.bottom).map((l) => `<a class="${clase(l)}" href="${esc(l.href)}"${l.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${icon(l.icon)}<span>${esc(l.label)}</span></a>`).join('')}</div>${todas ? '' : `<button type="button" class="nav m mas${frec.some((l) => l.on) ? '' : ' on'}" aria-expanded="false">${icon('mas')}<span>Más</span></button>`}</aside><div id="k-mas"><div></div></div>` : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#121110"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/app-icono-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Kuper"><title>${esc(title)}</title><script>try{if(localStorage.getItem('k-tema')==='claro')document.documentElement.dataset.tema='claro'}catch(e){}</script><style>${CSS}#kchat{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.62);display:grid;place-items:center;padding:2vh 2vw}#kchat .kc-box{width:min(1280px,100%);height:100%;background:var(--bg,#121110);border:1px solid var(--line);border-radius:18px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.55)}#kchat .kc-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--line)}#kchat .kc-full{font-size:13px;color:var(--muted)}#kchat .kc-x{border:0;background:var(--card2,#24211e);color:var(--ink,#fff);width:36px;height:36px;border-radius:50%;font-size:16px;cursor:pointer}#kchat iframe{flex:1;width:100%;border:0;background:var(--bg,#121110)}#kchat .kc-nav{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}#kchat .kc-nav[hidden]{display:none}#kchat .kc-nav button{border:1px solid var(--line);background:var(--card2,#24211e);color:var(--ink,#fff);min-height:44px;padding:0 18px;border-radius:99px;font-size:15px;cursor:pointer}#kchat .kc-nav button:disabled{opacity:.35;cursor:default}#kchat .kc-nav span{font-size:13px;color:var(--muted)}@media (max-width:760px){#kchat{padding:0}#kchat .kc-box{border-radius:0;border:0}}
#k-tema{position:fixed;right:18px;bottom:18px;z-index:60;width:44px;height:44px;padding:0;margin:0;gap:0;border-radius:50%;border:1px solid var(--line);background:rgba(30,28,25,.85);color:#f4f0e8;display:grid;place-items:center;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.35);backdrop-filter:blur(10px)}
#k-tema svg{display:block;flex:none;width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#k-tema .sol{display:none}
html[data-tema=claro] #k-tema{background:#fff;color:#1d1b18;box-shadow:0 10px 26px rgba(60,40,10,.18)}#k-tema:hover{transform:none}html[data-tema=claro] #k-tema .sol{display:block}html[data-tema=claro] #k-tema .luna{display:none}
.embed #k-tema{display:none!important}
html[data-tema=claro]{--bg:#f5f2ec;--card:rgba(255,255,255,.75);--card2:rgba(30,22,10,.06);--ink:#1d1b18;--muted:#6b655c;--line:rgba(30,22,10,.12);--accent:#c8f03a;--accent-ink:#0b0d06;color-scheme:light}
html[data-tema=claro] body{background:radial-gradient(1000px 700px at 0% -10%,rgba(255,255,255,.9),transparent 60%),radial-gradient(900px 700px at 100% 110%,rgba(222,170,60,.12),transparent 60%),var(--bg)}
html[data-tema=claro] .side{background:rgba(255,255,255,.6)}
html[data-tema=claro] label{color:#4a453e}html[data-tema=claro] .badge{filter:brightness(.62) saturate(1.5)}
html[data-tema=claro] .burb.agente{background:rgba(150,200,0,.2)!important;color:#25300c!important}html[data-tema=claro] .burb.humano{background:rgba(47,107,255,.12)!important;color:#142a63!important}
html[data-tema=claro] .card{background:rgba(255,255,255,.8);border-color:rgba(30,22,10,.08);box-shadow:0 10px 30px rgba(60,40,10,.08)}html[data-tema=claro] .btn-warn,html[data-tema=claro] .btn-ghost{background:#fff;color:var(--ink);border-color:rgba(30,22,10,.14)}html[data-tema=claro] .pills a,html[data-tema=claro] .tabs a{color:#3b372f;background:#fff;border-color:rgba(30,22,10,.12)}html[data-tema=claro] .pills a.on,html[data-tema=claro] .tabs a.on{color:#fff;background:#1d1b18;border-color:#1d1b18}html[data-tema=claro] .pills a em{background:rgba(0,0,0,.06)}html[data-tema=claro] .pop .pnl,html[data-tema=claro] .an-pnl,html[data-tema=claro] .cmenu,html[data-tema=claro] .emb-bulk,html[data-tema=claro] .emb-res,html[data-tema=claro] #ky-p{background:#fff;color:var(--ink);border-color:rgba(30,22,10,.12);box-shadow:0 20px 50px rgba(60,40,10,.18)}html[data-tema=claro] .emb-card{background:#fff;border-color:rgba(30,22,10,.1);box-shadow:0 1px 3px rgba(60,40,10,.06)}html[data-tema=claro] .emb-h em{background:rgba(0,0,0,.06)}html[data-tema=claro] .emb-ia{background:rgba(120,160,0,.15);color:#3d5200}html[data-tema=claro] .err{background:#fde8e8;color:#9b1c1c}html[data-tema=claro] .warn{background:#fef3d7;color:#7a5300}html[data-tema=claro] .okmsg{background:#e3f7e9;color:#166534}html[data-tema=claro] .ficha .resu{color:#2b3a06;background:rgba(150,200,0,.12);border-color:rgba(120,160,0,.3)}html[data-tema=claro] .b-necesita_asset{color:#7a5300}html[data-tema=claro] .b-rechazado{color:#9b1c1c}html[data-tema=claro] th{border-color:var(--line)}html[data-tema=claro] td{border-color:var(--line)}html[data-tema=claro] a[style*='--accent']{color:#5b7a00!important}
html[data-tema=claro] .pop:not(.add)>summary{background:#fff!important;color:var(--ink)!important;opacity:1!important}html[data-tema=claro] .burb.lead{background:#fff!important;color:var(--ink)!important;box-shadow:0 1px 2px rgba(0,0,0,.06)}
html[data-tema=claro] input,html[data-tema=claro] select,html[data-tema=claro] textarea{background:#fff;color:var(--ink);border-color:var(--line)}
.embed .layout{display:block}.embed .side,.embed #ky-b,.embed #ky-p{display:none!important}.embed main{padding-top:12px}.embed .kh{display:flex!important;align-items:center;justify-content:space-between;gap:12px;min-height:0!important;height:auto!important;padding:14px 18px!important;margin-bottom:12px!important;border-radius:16px}.embed .kh-l,.embed .kh-r{padding:0!important;min-height:0!important;background:none!important}.embed .kh-r{display:flex;align-items:center}.embed .kh-stats,.embed .kh-orb,.embed .kh-note,.embed .kh .who{display:none!important}.embed .kh h1{font-size:24px!important;margin:0!important;line-height:1.1;color:var(--ink,#f3efe8)!important}.embed .kh .sub{color:var(--muted)!important}.embed .kh .sub{margin:2px 0 0!important}.embed .kh-tabs{position:static!important}.embed .kh-tabs a:first-child{display:none}
html[data-tema=claro] main .an-cal>summary{background:#fff;color:var(--ink)}html[data-tema=claro].embed .kh .kh-tabs a{color:var(--ink);background:#fff;border-color:var(--line)}
/* Celular: encabezado corto, ventanitas a lo ancho y campos de 16px (con menos, el iPhone hace zoom al tocarlos). */
@media (max-width:760px){
main .kh{min-height:0;margin-bottom:16px}main .kh-l{padding:16px}main .kh-l h1{font-size:28px;margin:10px 0 0}main .kh-r{min-height:0;padding:12px 14px}main .kh .kh-orb{display:none}main .kh-note{max-width:none;margin:0}main .kh-r:not(:has(.kh-tabs,.kh-note)){display:none}
main .kh .kh-stats{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}main .kh .kh-stats>*{padding:8px 7px;border-radius:12px;min-width:0}main .kh .kh-stats b{font-size:20px}main .kh .kh-stats small{font-size:10px;letter-spacing:-.02em;line-height:1.2}main .kh .kh-stats small i{display:none}
main .kh .kh-tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}main .kh .kh-tabs::-webkit-scrollbar{display:none}main .kh .kh-tabs a{flex:none}
main input:not([type=checkbox]):not([type=radio]),main select,main textarea,#ky-f input{font-size:16px!important}
main .pop,main .an-cal{position:static}main .pop .pnl,main .an-pnl{position:fixed;left:12px;right:12px;top:auto;bottom:calc(var(--nav) + 8px);min-width:0!important;width:auto!important;max-width:none!important;max-height:calc(100dvh - var(--tope) - var(--nav) - 24px);overflow-y:auto;z-index:56}
main .an-pnl .row,main .an-pnl .pills{flex-wrap:wrap}main img,main video{max-width:100%}
body #ky-b,body #k-tema,body #k-av{top:calc(8px + env(safe-area-inset-top));bottom:auto;width:40px;min-width:40px;height:40px;padding:0;justify-content:center;box-shadow:none;z-index:60}body #ky-b span,body #k-av.falta span{display:none}
body #ky-b{right:12px}body #ky-p,body #k-avp{top:calc(var(--tope) + 8px);bottom:auto;right:12px}body #ky-p{height:min(540px,calc(100dvh - var(--tope) - var(--nav) - 16px))}body #k-avt{top:calc(var(--tope) + 8px)}
main .emb-bulk,main .emb-res{bottom:calc(var(--nav) + 10px)}main .emb-bulk:not(.on),main .emb-res:not(.on){visibility:hidden}
.app main .kh-tabs:has(.on),.app main .cc-tabs,.app main .kh-r:has(.kh-tabs .on):not(:has(.kh-note)){display:none}
.embed .mtop,.embed #k-mas{display:none!important}.embed .layout{padding:0}.embed main{padding-bottom:24px}}
@media print{.mtop,.side,#k-mas{display:none!important}}
</style>${side ? `<script>(()=>{const RE=/\\/leads\\/\\d+\\/chat$/;
if(top!==self){document.documentElement.classList.add('embed');
document.addEventListener('click',(e)=>{const a=e.target.closest&&e.target.closest('a[href]');if(!a||a.target||a.hasAttribute('download'))return;let u;try{u=new URL(a.href,location.href);}catch{return;}if(u.origin===location.origin&&/\\/leads\\/\\d+\\//.test(u.pathname))return;if(u.hash&&u.pathname===location.pathname)return;e.preventDefault();top.location.href=a.href;});
document.addEventListener('keydown',(e)=>{if(e.key==='Escape')parent.postMessage('kuper-cerrar-chat',location.origin);});
let t0=null;const lado=(n)=>{for(;n&&n!==document.body;n=n.parentElement){if(/^(INPUT|TEXTAREA|SELECT|AUDIO|VIDEO)$/.test(n.tagName))return true;if(n.scrollWidth>n.clientWidth+4&&/auto|scroll/.test(getComputedStyle(n).overflowX))return true;}return false;};
document.addEventListener('touchstart',(e)=>{const t=e.touches[0];t0=e.touches.length===1&&t.clientX>24&&t.clientX<innerWidth-24&&!(window.visualViewport&&visualViewport.scale>1.05)&&!lado(e.target)?{x:t.clientX,y:t.clientY,h:Date.now()}:null;},{passive:true});
document.addEventListener('touchcancel',()=>{t0=null;},{passive:true});
document.addEventListener('touchend',(e)=>{if(!t0)return;const t=e.changedTouches[0],x=t.clientX-t0.x,y=t.clientY-t0.y,h=Date.now()-t0.h;t0=null;if(h<700&&Math.abs(x)>70&&Math.abs(x)>2*Math.abs(y)&&!String(getSelection()))parent.postMessage(x<0?'kuper-chat-siguiente':'kuper-chat-anterior',location.origin);},{passive:true});return;}
if(RE.test(location.pathname))return;
let caja=null,cargas=0,cambio=false,orden=[],en=-1;
const cerrar=()=>{if(!caja)return;caja.remove();caja=null;document.documentElement.style.overflow='';if(cambio)location.reload();};
const ruta=(a)=>{try{const u=new URL(a.href,location.href);return u.origin===location.origin&&RE.test(u.pathname)?u.pathname:'';}catch{return '';}};
const pinta=()=>{const n=caja.querySelector('.kc-nav'),b=n.querySelectorAll('button');n.hidden=en<0||orden.length<2;b[0].disabled=en<=0;b[1].disabled=en>=orden.length-1;n.querySelector('span').textContent=(en+1)+' de '+orden.length;};
const mover=(d)=>{if(!caja||en<0||!orden[en+d])return;const f=caja.querySelector('iframe');try{if(f.contentDocument.querySelector('#responder button.btn-accent:disabled'))return;}catch{}en+=d;cargas=0;caja.querySelector('.kc-full').href=orden[en];f.contentWindow.location.replace(orden[en]);pinta();};
const abrir=(url)=>{cargas=0;cambio=false;orden=[...new Set([...document.querySelectorAll('a[href]')].filter((a)=>a.getClientRects().length).map(ruta).filter(Boolean))];en=orden.indexOf(url.split('?')[0]);caja=document.createElement('div');caja.id='kchat';
caja.innerHTML='<div class="kc-box"><div class="kc-bar"><a class="kc-full" target="_top">Abrir en pantalla completa ↗</a><button type="button" class="kc-x" aria-label="Cerrar">✕</button></div><iframe title="Conversación"></iframe><div class="kc-nav" hidden><button type="button">‹ Anterior</button><span></span><button type="button">Siguiente ›</button></div></div>';
caja.querySelector('.kc-full').href=url;const f=caja.querySelector('iframe');f.addEventListener('load',()=>{if(++cargas>1)cambio=true;});f.src=url;pinta();caja.querySelectorAll('.kc-nav button').forEach((b,i)=>b.addEventListener('click',()=>mover(i?1:-1)));
caja.addEventListener('click',(e)=>{if(e.target===caja||e.target.closest('.kc-x'))cerrar();});
document.body.appendChild(caja);document.documentElement.style.overflow='hidden';};
document.addEventListener('click',(e)=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const a=e.target.closest&&e.target.closest('a[href]');if(!a||a.target)return;let u;try{u=new URL(a.href,location.href);}catch{return;}if(u.origin!==location.origin||!RE.test(u.pathname))return;e.preventDefault();abrir(u.pathname+u.search);});
document.addEventListener('keydown',(e)=>{if(e.key==='Escape')cerrar();});
addEventListener('message',(e)=>{if(e.origin===location.origin&&e.data==='kuper-cerrar-chat')cerrar();else if(e.origin===location.origin&&e.data==='kuper-chat-siguiente')mover(1);else if(e.origin===location.origin&&e.data==='kuper-chat-anterior')mover(-1);});})();</script>` : ''}</head><body>
<div class="${side ? `layout${ayuda ? ' app' : ''}` : 'solo'}">${nav}<div>${brand ? `<div class="top"><span class="brand">${esc(brand)}</span></div>` : ''}<main>${body}</main></div></div>${side ? '<script>(function(){var b=document.querySelector(".side .mas"),m=document.getElementById("k-mas");if(b){var c=m.firstChild;document.querySelectorAll(".side a.nav:not(.m)").forEach(function(a){c.append(a.cloneNode(true))});var ver=function(x){m.classList.toggle("on",x);b.setAttribute("aria-expanded",x)};b.onclick=function(){ver(!m.classList.contains("on"))};m.onclick=function(e){if(e.target===m||e.target.closest("a"))ver(false)};document.addEventListener("keydown",function(e){if(e.key==="Escape")ver(false)});addEventListener("pageshow",function(){ver(false)})}var k=document.querySelector(".kh-tabs"),o=k&&k.querySelector(".on");if(o&&k.scrollWidth>k.clientWidth)k.scrollLeft=o.offsetLeft-k.offsetLeft-(k.clientWidth-o.offsetWidth)/2})()</script>' : ''}${ayuda}${side ? TEMA_HTML : ''}${ayuda ? AVISOS_HTML : ''}<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});</script></body></html>`;
}
