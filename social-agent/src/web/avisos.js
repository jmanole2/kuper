// Campana del panel: con el panel abierto en el navegador, cada aviso suena, sale en una tarjeta y parpadea en el
// título de la pestaña. "Activar avisos" además prende las notificaciones del sistema en ese dispositivo (push),
// que llegan aunque la pestaña esté en segundo plano. Los avisos salen de push.avisar (tabla avisos_panel).
export const AVISOS_HTML = `<style>
#k-av{position:fixed;right:18px;bottom:18px;z-index:60;height:44px;min-width:44px;padding:0;margin:0;gap:8px;border-radius:99px;border:1px solid var(--line);background:rgba(30,28,25,.85);color:#f4f0e8;display:flex;align-items:center;justify-content:center;font:700 14px/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.35);backdrop-filter:blur(10px)}
#k-av svg{width:20px;height:20px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#k-av:hover{transform:none}
#k-av span{display:none}#k-av.falta{padding:0 16px;background:#ffb020;color:#1f1606;border-color:transparent}#k-av.falta span{display:inline}
#k-avp{position:fixed;right:18px;bottom:76px;z-index:62;width:min(340px,calc(100vw - 24px));display:none;padding:16px;background:#1a1816;color:#f4f0e8;border:1px solid var(--line);border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.5);font-size:14px}#k-avp.on{display:block}
#k-avp p{margin:8px 0 12px;line-height:1.45}#k-avp .f{display:flex;gap:8px;flex-wrap:wrap}#k-avp button{padding:9px 14px}
#k-avt{position:fixed;right:18px;top:18px;z-index:90;display:flex;flex-direction:column;gap:10px;width:min(360px,calc(100vw - 36px))}
#k-avt .t{position:relative;padding:14px 40px 14px 16px;border-radius:16px;background:#1a1816;color:#f4f0e8;border:1px solid var(--line);border-left:4px solid #c6ff3d;box-shadow:0 18px 44px rgba(0,0,0,.45)}#k-avt .t.u{border-left-color:#f87171}
#k-avt a{color:inherit;text-decoration:none;display:block}#k-avt b{display:block;margin-bottom:4px}#k-avt small{display:block;opacity:.8;line-height:1.4;overflow-wrap:anywhere}
#k-avt .x{position:absolute;right:6px;top:6px;width:30px;height:30px;padding:0;border:0;background:none;color:inherit;font-size:18px;cursor:pointer}
html[data-tema=claro] #k-av:not(.falta){background:#fff;color:#1d1b18;box-shadow:0 10px 26px rgba(60,40,10,.18)}html[data-tema=claro] #k-avp,html[data-tema=claro] #k-avt .t{background:#fff;color:#1d1b18}
.embed #k-av,.embed #k-avp,.embed #k-avt{display:none!important}@media(max-width:560px){#k-av.falta{padding:0}#k-av.falta span{display:none}}@media print{#k-av,#k-avp,#k-avt{display:none!important}}</style>
<button type="button" id="k-av" title="Avisos" aria-label="Avisos"><svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0"/></svg><span>Activar avisos</span></button>
<div id="k-avp" role="dialog" aria-label="Avisos"><b>Avisos en este dispositivo</b><p id="k-ave"></p><div class="f"><button type="button" class="btn-accent" id="k-avon">Activar avisos</button><button type="button" class="btn-ghost" id="k-avs"></button><button type="button" class="btn-ghost" id="k-avpr">Probar</button></div></div>
<div id="k-avt" role="status" aria-live="polite"></div>
<script>(function(){if(top!==self)return;
var $=function(i){return document.getElementById(i)},b=$('k-av'),p=$('k-avp'),est=$('k-ave'),on=$('k-avon'),bs=$('k-avs'),cont=$('k-avt'),titulo=document.title,sinVer=0,parpadeo=null,ctx=null,sub=null,ocupado=false,reloj=null;
var lee=function(s,k){try{return s.getItem(k)}catch(e){return null}},pon=function(s,k,v){try{s.setItem(k,v)}catch(e){}};
var son=function(){return lee(localStorage,'k-son')!=='0'};
var SW='serviceWorker' in navigator,PUSH=SW&&'PushManager' in window&&'Notification' in window;
function lugar(){var t=$('k-tema');b.style.right=(t&&t.offsetWidth?(parseFloat(t.style.right)||18)+t.offsetWidth+(innerWidth<=760?8:10):18)+'px';}
lugar();addEventListener('load',function(){setTimeout(lugar,0)});addEventListener('resize',function(){setTimeout(lugar,0)});
// El navegador solo deja sonar después del primer clic en la página.
function audio(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();}catch(e){}return ctx;}
['pointerdown','keydown'].forEach(function(e){addEventListener(e,audio,{once:true,capture:true})});
function suena(urgente){var c=audio();if(!c)return;var toca=function(){(urgente?[880,1175,880,1175]:[784,1047]).forEach(function(f,i){var o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.18;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.35,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.34);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+.36);});document.documentElement.dataset.sono=String(Date.now());};
if(c.state==='running')toca();else c.resume().then(toca).catch(function(){});}
// Con varias pestañas abiertas suena solo una.
function unaVez(id,f){var g=function(){if(Number(lee(localStorage,'k-av-son')||0)>=id)return;pon(localStorage,'k-av-son',id);f();};navigator.locks?navigator.locks.request('k-aviso',g):g();}
function pestana(){if(!document.hidden){return;}sinVer++;clearInterval(parpadeo);var x=false;parpadeo=setInterval(function(){x=!x;document.title=x?'🔔 ('+sinVer+') Te escribieron':titulo;},1000);}
document.addEventListener('visibilitychange',function(){if(!document.hidden){clearInterval(parpadeo);sinVer=0;document.title=titulo;mira();}});
function tarjeta(a){var d=document.createElement('div'),l=document.createElement('a'),t=document.createElement('b'),s=document.createElement('small'),x=document.createElement('button');d.className='t'+(a.urgente?' u':'');
l.href=/^\\/app(\\/|$)/.test(a.url||'')?a.url:'/app/leads';t.textContent=a.titulo;s.textContent=a.texto||'';l.append(t,s);l.addEventListener('click',function(){setTimeout(function(){d.remove()},0)});x.type='button';x.className='x';x.textContent='×';x.setAttribute('aria-label','Cerrar');x.onclick=function(){d.remove()};d.append(l,x);cont.append(d);
while(cont.children.length>4)cont.firstChild.remove();if(!a.urgente)setTimeout(function(){d.remove()},20000);}
function sistema(a){if(sub||!SW||!('Notification' in window)||Notification.permission!=='granted')return;navigator.serviceWorker.ready.then(function(r){return r.showNotification(a.titulo,{body:a.texto||'',icon:'/app-icono-192.png',tag:'aviso-'+a.id,data:{url:a.url}})}).catch(function(){});}
function muestra(a){tarjeta(a);pestana();unaVez(a.id,function(){if(son())suena(a.urgente);sistema(a);});}
async function mira(){if(ocupado)return;ocupado=true;try{var u=lee(sessionStorage,'k-av-id'),r=await fetch('/app/avisos/nuevos'+(u===null?'':'?desde='+u),{headers:{accept:'application/json'}});
if(r.redirected||r.status===401||r.status===403){clearInterval(reloj);return;}if(!r.ok)return;var j=await r.json();pon(sessionStorage,'k-av-id',j.ultimo);(j.avisos||[]).forEach(muestra);}catch(e){}finally{ocupado=false;}}
mira();reloj=setInterval(mira,10000);if(SW)navigator.serviceWorker.addEventListener('message',function(e){if(e.data==='kuper-aviso')mira();});
function pinta(txt){var ok=!!sub;b.classList.toggle('falta',PUSH&&!ok);on.style.display=PUSH?'':'none';on.textContent=ok?'Desactivar avisos':'Activar avisos';on.className=ok?'btn-ghost':'btn-accent';bs.textContent=son()?'Silenciar sonido':'Activar sonido';
est.textContent=txt||(ok?'Activos: te avisamos aquí aunque estés en otra pestaña o programa.':PUSH?'Actívalos para que te avisemos aunque estés en otra pestaña o programa.':'Este navegador solo avisa con el panel abierto. En iPhone, agrega el panel a la pantalla de inicio y ábrelo desde ahí.')+(son()?'':' El sonido del panel está silenciado.');lugar();}
if(PUSH)navigator.serviceWorker.ready.then(function(r){return r.pushManager.getSubscription()}).then(function(s){sub=s;pinta();}).catch(function(){pinta()});pinta();
b.onclick=function(){p.classList.toggle('on')};bs.onclick=function(){pon(localStorage,'k-son',son()?'0':'1');pinta();};
var manda=function(u,d){return fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})};
on.onclick=async function(){try{var r=await navigator.serviceWorker.ready;if(sub){await manda('/app/push/quitar',{endpoint:sub.endpoint});await sub.unsubscribe();sub=null;return pinta();}
var perm=await Notification.requestPermission();if(perm!=='granted')return pinta('El navegador tiene bloqueados los avisos de esta página. Haz clic en el candado junto a la dirección, permite Notificaciones y vuelve a intentar.');
var k=(await (await fetch('/app/push/llave')).json()).llave,q=atob((k+'='.repeat((4-k.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(q,function(c){return c.charCodeAt(0)})});
var g=await manda('/app/push/suscribir',s);if(!g.ok){await s.unsubscribe();return pinta((await g.json().catch(function(){return {}})).error||'No se pudo activar.');}sub=s;pinta();}catch(e){pinta('No se pudo activar en este navegador. Con el panel abierto sí te va a sonar.');}};
$('k-avpr').onclick=function(){suena(false);tarjeta({titulo:'Así se ve un aviso',texto:'Si lo escuchaste, el sonido está listo.',url:'/app/leads'});
if(SW&&'Notification' in window&&Notification.permission==='granted')navigator.serviceWorker.ready.then(function(r){r.showNotification('Así llega un aviso de Kuper',{body:'Si ves esto, este dispositivo está listo.',icon:'/app-icono-192.png',tag:'prueba',renotify:true,data:{url:'/app/leads'}})}).catch(function(){});};
})();</script>`;
