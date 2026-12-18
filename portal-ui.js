/* Portal de Soporte · interfaz común: cabecera, temas de color, avisos */
(function(){
'use strict';
const _PG='portal';
const THEMES=[
  {id:'azul',   n:'Azul (original)',      g:'linear-gradient(135deg,#0c2461,#1a56db)', pal:['#1a56db','#16a34a','#f59e0b','#dc2626','#7c3aed','#0891b2','#db2777','#65a30d','#ea580c','#475569','#0d9488','#a16207']},
  {id:'verde',  n:'Verde · cyan · lima',  g:'linear-gradient(135deg,#059669,#06b6d4,#a3e635)', pal:['#059669','#06b6d4','#84cc16','#0d9488','#22c55e','#0891b2','#a3e635','#14b8a6','#65a30d','#67e8f9','#15803d','#bef264']},
  {id:'calida', n:'Naranja cálida',g:'linear-gradient(135deg,#7c3a0b,#e8730c,#fcd34d)', pal:['#e8730c','#f59e0b','#c25e08','#fbbf24','#d97706','#7c3a0b','#fb923c','#b45309','#fcd34d','#92400e','#fdba74','#ea580c']},
  {id:'carmesi', n:'Rojo carmesí',g:'linear-gradient(135deg,#5a0a1a,#dc143c,#fb7185)', pal:['#dc143c','#b3102f','#fb7185','#e11d48','#5a0a1a','#f43f5e','#9f1239','#fda4af','#be123c','#7f1d1d','#ef4444','#fbbf24']},
  {id:'fucsia', n:'Rosa chicle · fucsia',g:'linear-gradient(135deg,#9d174d,#ec4899,#f9a8d4)', pal:['#db2777','#ec4899','#d946ef','#f472b6','#9d174d','#f9a8d4','#be185d','#c026d3','#fb7185','#831843','#e879f9','#fbcfe8']},
  {id:'violeta',n:'Violeta · morado · rosa',g:'linear-gradient(135deg,#7c3aed,#a855f7,#ec4899)', pal:['#7c3aed','#ec4899','#a855f7','#6d28d9','#f472b6','#8b5cf6','#be185d','#c084fc','#db2777','#4c1d95','#e879f9','#9333ea']},
  {id:'bosque', n:'Marrón oscuro · verde bosque · dorado',g:'linear-gradient(135deg,#3b2412,#14532d,#d4a017)', pal:['#2f6b3f','#d4a017','#5c3a1e','#14532d','#fbbf24','#7a4e2b','#4d8f5a','#a16207','#3b2412','#86b88f','#8a6a1f','#1f4d2c']},
  {id:'lima', n:'Verde lima · amarillo',g:'linear-gradient(135deg,#4d7c0f,#a3e635,#facc15)', pal:['#65a30d','#facc15','#84cc16','#eab308','#4d7c0f','#bef264','#a3e635','#ca8a04','#3f6212','#fde047','#d9f99d','#a16207']},
  {id:'gris',   n:'Grises',               g:'linear-gradient(135deg,#1f2937,#9ca3af)', pal:['#4b5563','#9ca3af','#1f2937','#6b7280','#d1d5db','#374151','#111827','#78808c','#a3a9b3','#525a66','#c4c9d1','#2b3440']}
];
function applyTheme(i,toast){
  const t=THEMES[i];
  if(t.id==='azul')delete document.body.dataset.theme;else document.body.dataset.theme=t.id;
  try{localStorage.setItem('epelsa_theme_'+_PG,t.id);}catch(e){}
  drawRing(i);
  // (sin aviso al cambiar de tema)
}
function initTheme(){
  let id='azul';try{id=localStorage.getItem('epelsa_theme_'+_PG)||'azul';}catch(e){}
  applyTheme(Math.max(0,THEMES.findIndex(t=>t.id===id)),false);
}
function syncMode(){
  const d=document.body.classList.contains('dark');
  const l=document.getElementById('pm-label'),t=document.getElementById('pm-ic');
  if(l)l.textContent=d?'Noche':'Día';if(t)t.textContent=d?'🌙':'☀️';
}
function toggleDark(){
  const d=document.body.classList.toggle('dark');
  try{localStorage.setItem('epelsa_dark_'+_PG,d?'1':'0');}catch(e){}syncMode();
}
function initDark(){
  try{if(localStorage.getItem('epelsa_dark_'+_PG)==='1')document.body.classList.add('dark');}catch(e){}
  syncMode();
}
function closePal(){
  const m=document.getElementById('pal-bubble'),b=document.getElementById('pal-fab');
  if(m)m.classList.remove('open');if(b)b.classList.remove('open');
}
function palCSS(){
  if(document.getElementById('pal-css'))return;
  const st=document.createElement('style');st.id='pal-css';
  st.textContent='#pal-fab{position:fixed;right:16px;bottom:16px;z-index:9000;width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.7);background:var(--blue,#1d4ed8);color:#fff;font-size:21px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.32);transition:transform .15s}#pal-fab:hover{transform:scale(1.08)}#pal-fab.open{transform:rotate(25deg) scale(1.05)}'+
  '#pal-bubble{position:fixed;right:16px;bottom:70px;z-index:9001;width:250px;height:250px;border-radius:50%;background:var(--surf,#fff);border:1px solid var(--bdr,#d8dee9);box-shadow:0 18px 50px rgba(0,0,0,.38);transform:scale(.2);opacity:0;pointer-events:none;transform-origin:bottom right;transition:transform .22s cubic-bezier(.2,.9,.3,1.2),opacity .18s}#pal-bubble.open{transform:scale(1);opacity:1;pointer-events:auto}'+
  '#pal-bubble .pal-sw{position:absolute;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;border:3px solid var(--surf,#fff);box-shadow:0 0 0 1px var(--bdr,#d8dee9);cursor:pointer;padding:0;transition:transform .15s}#pal-bubble .pal-sw:hover{transform:scale(1.15)}#pal-bubble .pal-sw.on{box-shadow:0 0 0 3px var(--blue,#1d4ed8)}#pal-bubble .pal-sw.on::after{content:"✓";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:16px;font-weight:800;text-shadow:0 1px 3px rgba(0,0,0,.55)}'+
  '#pal-mode{position:absolute;left:50%;top:50%;width:86px;height:86px;margin:-43px 0 0 -43px;border-radius:50%;border:1px solid var(--bdr,#d8dee9);background:var(--blight,#eef2ff);color:var(--txt,#111);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font:600 11px Inter,system-ui,sans-serif;padding:0}#pal-mode:hover{filter:brightness(.96)}'+
  '#pal-mode .pm-track{display:block;flex:none;box-sizing:border-box;width:40px;height:20px;border-radius:10px;background:var(--bdr,#cbd5e1);position:relative;overflow:hidden;transition:background .2s}#pal-mode .pm-thumb{display:block;box-sizing:border-box;position:absolute;left:0;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transform:translateX(2px);transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.4)}body.dark #pal-mode .pm-track{background:var(--blue,#1d4ed8)}body.dark #pal-mode .pm-thumb{transform:translateX(22px)}#pal-mode .pm-ic{font-size:22px;line-height:1}';
  document.head.appendChild(st);
}
function drawRing(cur){
  const box=document.getElementById('pal-ring');if(!box)return;
  const n=THEMES.length,R=96,C=125;
  box.innerHTML=THEMES.map((x,j)=>{const ang=-Math.PI/2+j*2*Math.PI/n;
    return '<button class="pal-sw'+(j===cur?' on':'')+'" title="'+x.n+'" aria-label="'+x.n+'" data-i="'+j+'" style="left:'+(C+R*Math.cos(ang)).toFixed(1)+'px;top:'+(C+R*Math.sin(ang)).toFixed(1)+'px;background:'+x.g+'"></button>';}).join('');
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

const UI={
  version:'2026-12-16a',
  appVersion:'2.12.9',
  esc,
  toast(msg,kind){
    let c=document.getElementById('toast');if(!c){c=document.createElement('div');c.id='toast';document.body.appendChild(c);}
    const t=document.createElement('div');t.className='toast'+(kind?' '+kind:'');t.textContent=msg;c.appendChild(t);
    setTimeout(()=>t.remove(),kind==='err'?6000:3200);
  },
  // Selector de colores: se monta en un hueco (solo en la pantalla de acceso y en la principal)
  mountPal(slot){
    // Botón flotante abajo a la derecha: abre un globo circular con los temas y, en el centro, el interruptor día/noche
    ['pal-fab','pal-bubble'].forEach(i=>{const n=document.getElementById(i);if(n)n.remove();});
    palCSS();
    const f=document.createElement('button');f.id='pal-fab';f.title='Colores y modo día/noche';f.setAttribute('aria-label','Colores y modo día/noche');f.textContent='🎨';
    const bb=document.createElement('div');bb.id='pal-bubble';
    bb.innerHTML='<div id="pal-ring"></div><button id="pal-mode" title="Cambiar entre día y noche"><span class="pm-ic" id="pm-ic">☀️</span><span id="pm-label">Día</span><span class="pm-track"><span class="pm-thumb"></span></span></button>';
    document.body.appendChild(bb);document.body.appendChild(f);
    f.onclick=e=>{e.stopPropagation();const o=bb.classList.toggle('open');f.classList.toggle('open',o);};
    bb.onclick=e=>{e.stopPropagation();const sw=e.target.closest('.pal-sw');if(sw)applyTheme(+sw.dataset.i,true);};
    document.getElementById('pal-mode').onclick=e=>{e.stopPropagation();toggleDark();};
    if(!UI._palDoc){UI._palDoc=1;document.addEventListener('click',closePal);document.addEventListener('keydown',e=>{if(e.key==='Escape')closePal();});}
    initTheme();syncMode();
  },
  // Confirmación para cerrar sesión (ventana modal con la página oscurecida)
  confirmOut(){
    if(document.getElementById('out-ov'))return;
    const o=document.createElement('div');o.id='out-ov';
    o.style.cssText='position:fixed;inset:0;z-index:9500;background:rgba(8,12,24,.68);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px';
    o.innerHTML='<div role="dialog" aria-modal="true" style="background:var(--surf,#fff);color:var(--txt,#111);border:1px solid var(--bdr,#d8dee9);border-radius:16px;padding:24px;max-width:380px;width:100%;box-shadow:0 24px 70px rgba(0,0,0,.5);text-align:center;font-family:Inter,system-ui,sans-serif">'+
      '<div style="margin-bottom:8px;color:var(--blue,#1d4ed8)"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.4 6.8a8 8 0 1 0 11.2 0"/></svg></div><h3 style="margin:0 0 6px;font-size:18px">Cerrar sesión</h3>'+
      '<p style="margin:0 0 18px;color:var(--muted,#64748b);font-size:14px">¿Está seguro que desea cerrar la sesión?</p>'+
      '<div style="display:flex;gap:10px;justify-content:center"><button class="btn" id="out-no">Cancelar</button><button class="btn bad" id="out-yes">Sí, cerrar sesión</button></div></div>';
    document.body.appendChild(o);
    const close=()=>o.remove();
    document.getElementById('out-no').onclick=close;
    o.addEventListener('click',e=>{if(e.target===o)close();});
    document.addEventListener('keydown',function k(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',k);}});
    document.getElementById('out-yes').onclick=async()=>{document.getElementById('out-yes').disabled=true;try{await PortalAuth.signOut();}catch(e){}location.replace(PortalAuth.HOME);};
    document.getElementById('out-no').focus();
  },
  // Cabecera común. opts: {title, sub, me, icon, back, pal (selector de colores), logout (botón Cerrar sesión), extra}
  header(opts){
    opts=opts||{};const me=opts.me;
    const el=document.getElementById('hdr');if(!el)return;
    el.className='phd';
    el.innerHTML='<div class="phd-in"><h1><img class="plogo" src="logo.png?v='+UI.version+'" alt=""><span>'+esc(opts.title||'Portal de Soporte')+
      (opts.sub?'<small>'+esc(opts.sub)+'</small>':'')+'</span></h1>'+
      (me&&(me.role==='owner'||me.role==='admin')&&!/\/(incidencias|documentacion|actualizaciones)\.html$/.test(location.pathname)?'<a class="nb" href="ajustes.html" title="Ajustes de Administrador" aria-label="Ajustes de Administrador" style="font-size:15px;padding:4px 9px">⚙️</a>':'')+
      (opts.back?'<a class="nb" href="'+PortalAuth.HOME+'" title="Inicio" aria-label="Inicio" style="padding:5px 9px;display:inline-flex;align-items:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h4.5v-6h4v6h4.5V10"/></svg></a>':'')+
      '<span class="sp"></span>'+(opts.extra||'')+
      (me?'<div class="who"><b>'+esc(me.nombre||me.email)+'</b>'+esc(window.PortalRoles?PortalRoles.label(me):(me.role==='admin'?'Administrador':(me.distribuidor||'Usuario')))+'</div>':'')+
      (me&&opts.logout?'<button class="nb off" id="btn-out" title="Cerrar sesión" aria-label="Cerrar sesión"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/></svg></button>':'')+
      '</div>';
    if(opts.pal)UI.mountPal();
    try{if(window.PortalRoles&&PortalRoles.menu)PortalRoles.menu(me);}catch(e){}
    const out=document.getElementById('btn-out');
    if(out)out.onclick=()=>UI.confirmOut();
    initTheme();syncMode();
    // «Soporte en línea»: el personal envía un latido mientras tiene el portal abierto
    if(me&&me.role&&!UI._hb){UI._hb=1;const hb=()=>{if(!document.hidden)PortalAuth.rpc('portal_latido').catch(()=>{});};hb();setInterval(hb,90000);PortalAuth.rpc('chat_estado_get').then(v=>{if(typeof v==='string'){try{localStorage.setItem('epelsa_est',v);}catch(e){}UI.paintHelp&&UI.paintHelp();}}).catch(()=>{});}
    UI.help(me);
  },
  // Sonido de «gota» para mensajes nuevos (sintetizado, sin archivos). Silenciable: localStorage epelsa_snd=0
  soundOn(){try{return localStorage.getItem('epelsa_snd')!=='0';}catch(e){return true;}},
  setSound(v){try{localStorage.setItem('epelsa_snd',v?'1':'0');}catch(e){}},
  // Estado de presencia: 'auto' (disponible) · 'no_molestar' (silencia todo) · 'invisible'. Se guarda en el servidor (chat_estado_set) y se copia en este navegador.
  estado(){try{return localStorage.getItem('epelsa_est')||'auto';}catch(e){return 'auto';}},
  async setEstado(v){try{localStorage.setItem('epelsa_est',v);}catch(e){}
    UI.paintHelp&&UI.paintHelp();
    try{await PortalAuth.rpc('chat_estado_set',{p_estado:v});}catch(e){UI.toast&&UI.toast('Estado guardado solo en este navegador (¿has ejecutado supabase_chat4.sql?)','err');}},
  dnd(){return UI.estado()==='no_molestar';},
  drop(){
    try{if(!UI.soundOn()||UI.dnd())return;
      const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
      const ctx=UI._ac||(UI._ac=new C());if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      const t=ctx.currentTime;
      // campanita ligera: dos notas agudas con decaimiento rápido
      [[0,1318.5,.11],[.11,1760,.09]].forEach(([d,f,v])=>{
        const o=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o2.type='sine';
        o.frequency.value=f;o2.frequency.value=f*2.76;
        g.gain.setValueAtTime(0.0001,t+d);g.gain.exponentialRampToValueAtTime(v,t+d+.008);g.gain.exponentialRampToValueAtTime(0.0001,t+d+.55);
        const g2=ctx.createGain();g2.gain.value=.18;o2.connect(g2);g2.connect(g);o.connect(g);g.connect(ctx.destination);
        o.start(t+d);o2.start(t+d);o.stop(t+d+.6);o2.stop(t+d+.6);});
    }catch(e){}
  },
  chatBadge(n){UI._n=n;const t=n>9?'9+':n;const b=document.getElementById('pm-btn');if(b)b.classList.toggle('hasn',n>0&&!UI.dnd());const m=document.getElementById('pm-chatn');if(m){m.textContent=n>0?t:'';m.style.display=n>0?'inline-flex':'none';}},
  // Ventana flotante «Chatea ahora con nosotros» (chat interno con Soporte) · abajo a la izquierda. En las páginas de trabajo (__portalLite) no hay botón flotante: se abre desde el menú ☰ y avisa si llegan mensajes
  help(me){
    if(!me||window.self!==window.top||/(^|\/)ayuda\.html$/.test(location.pathname)||document.getElementById('hlp-btn'))return;
    if(me.status&&me.status!=='approved')return;
    const adm=me.role==='owner'||me.role==='admin';
    const lite=!!window.__portalLite||!/(^|\/)(index\.html)?$/.test(location.pathname);   // el botón del chat solo está en la página de inicio; en el resto solo avisa
    if(lite)return;   // fuera de la página de inicio no hay botón, ni avisos, ni consulta de mensajes
    const st=document.createElement('style');
    st.textContent='#hlp-btn{position:fixed;left:16px;bottom:16px;z-index:9000;display:flex;align-items:center;gap:7px;background:var(--blue,#1d4ed8);color:#fff;border:0;border-radius:999px;padding:9px 14px;font:700 12.5px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.28)}#hlp-btn:hover{filter:brightness(1.1)}'+
      '#hlp-btn .n{background:#dc2626;color:#fff;border-radius:999px;min-width:18px;height:18px;padding:0 5px;font-size:11px;display:none;align-items:center;justify-content:center;animation:hlpP 2.2s ease-in-out infinite}@keyframes hlpP{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.5)}50%{box-shadow:0 0 0 6px rgba(220,38,38,0)}}'+
      '#hlp-win{position:fixed;left:16px;bottom:64px;z-index:9001;width:390px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 90px);background:var(--surf,#fff);border:1px solid var(--bdr,#d8dee9);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.35);display:none;flex-direction:column;overflow:hidden}#hlp-win.open{display:flex}'+
      '#hlp-win .hh{background:var(--blue,#1d4ed8);color:#fff;padding:10px 12px;display:flex;align-items:center;gap:8px;font:700 13px Inter,system-ui,sans-serif}#hlp-win .hh span{flex:1;line-height:1.25}#hlp-win .hh button,#hlp-win .hh a{background:rgba(255,255,255,.18);border:0;color:#fff;border-radius:7px;padding:4px 8px;cursor:pointer;font-size:13px;text-decoration:none}#hlp-win iframe{flex:1;border:0;width:100%;background:transparent}'+
      'body:has(.ov.open) #hlp-btn,body:has(.overlay.open) #hlp-btn,body:has(.modal-bg.open) #hlp-btn{display:none!important}'+
      '@media(max-width:600px){#hlp-win{left:8px;right:8px;top:8px;bottom:62px;width:auto;max-width:none;height:auto;max-height:none}}';
    if(lite)st.textContent+='#hlp-btn{display:none!important}';
    st.textContent+='#hlp-note{position:fixed;left:16px;bottom:16px;z-index:9002;display:flex;align-items:center;gap:9px;background:var(--blue,#1d4ed8);color:#fff;border:0;border-radius:14px;padding:11px 16px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);animation:hlpIn .25s ease-out}@keyframes hlpIn{from{opacity:0;transform:translateY(10px)}}#hlp-note u{text-underline-offset:2px;opacity:.9}';
    document.head.appendChild(st);
    const b=document.createElement('button');b.id='hlp-btn';b.title='Chat interno del portal: habla con Soporte online';b.innerHTML='💬 <span>Chatea ahora con nosotros</span><i class="n" id="hlp-n"></i>';
    const w=document.createElement('div');w.id='hlp-win';w.innerHTML='<div class="hh"><span>Chatea ahora con nosotros<br><small style="font-weight:500;opacity:.9">Chat interno del portal · Soporte online</small></span><button id="hlp-s" title="Ajustes del chat" aria-label="Ajustes del chat" style="position:relative"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><i id="hlp-sd" style="position:absolute;right:-2px;top:-2px;width:9px;height:9px;border-radius:50%;border:2px solid #fff;background:#22c55e"></i></button><a href="ayuda.html" title="Ampliar a pantalla completa" aria-label="Ampliar"><svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" style="display:block"><rect x="2" y="2" width="10" height="10" rx="1.5"/></svg></a><button id="hlp-x" title="Cerrar" aria-label="Cerrar"><svg width="13" height="13" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="display:block"><path d="M2.5 2.5l9 9M11.5 2.5l-9 9"/></svg></button></div><iframe title="Chat con Soporte" allow="microphone"></iframe>';
    document.body.appendChild(b);document.body.appendChild(w);
    const fr=w.querySelector('iframe'),sb=document.getElementById('hlp-s');
    UI.paintHelp=()=>{const e=UI.estado(),d=document.getElementById('hlp-sd');if(d)d.style.background=e==='no_molestar'?'#ef4444':e==='invisible'?'#9ca3af':'#22c55e';if(e==='no_molestar'){const n=document.getElementById('hlp-n');if(n)n.style.display='none';}};UI.paintHelp();
    sb.onclick=()=>{try{fr.contentWindow.postMessage({t:'hlp-cfg'},'*');}catch(e){}};
    window.addEventListener('message',ev=>{if(ev.source===fr.contentWindow&&ev.data&&ev.data.t==='hlp-est')UI.paintHelp();});
    let last=0;
    ['click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{try{if(UI._ac&&UI._ac.state==='suspended')UI._ac.resume();else if(!UI._ac&&UI.soundOn()){const C=window.AudioContext||window.webkitAudioContext;if(C)UI._ac=new C();}}catch(e){}},{once:true,capture:true}));
    const note=()=>{if(!lite||UI.dnd())return;let x=document.getElementById('hlp-note');if(x)x.remove();x=document.createElement('button');x.id='hlp-note';x.innerHTML='💬 <span>Tienes un mensaje nuevo de Soporte</span> <u>Abrir chat</u>';x.onclick=()=>{x.remove();UI.chatOpen();};document.body.appendChild(x);setTimeout(()=>x.remove(),9000);};
    const setN=(n,silent)=>{if(!silent&&n>last&&!w.classList.contains('open')){UI.drop();note();}last=n;UI.chatBadge&&UI.chatBadge(n);const e=document.getElementById('hlp-n');e.textContent=n>9?'9+':n;e.style.display=n>0&&!w.classList.contains('open')&&!UI.dnd()?'flex':'none';};
    const toggle=open=>{w.classList.toggle('open',open);if(open){fr.src='ayuda.html?embed=1';setN(0);}else{fr.src='about:blank';poll(true);}};
    const mob=()=>window.matchMedia('(max-width:600px)').matches;   // en móvil el chat siempre va a pantalla completa
    UI.chatOpen=()=>{if(lite||mob()){location.href='ayuda.html';return;}const x=document.getElementById('hlp-note');if(x)x.remove();toggle(true);};
    UI._n=0;
    b.onclick=()=>{if(mob()){location.href='ayuda.html';return;}toggle(!w.classList.contains('open'));};document.getElementById('hlp-x').onclick=()=>toggle(false);
    const poll=async(silent)=>{if(document.hidden||w.classList.contains('open'))return;
      try{setN(+(await PortalAuth.rpc('chat_nuevas'))||0,silent);}catch(e){}};
    poll(true);setInterval(()=>poll(),30000);
    try{if(localStorage.getItem('hlp_reopen')==='1'){localStorage.removeItem('hlp_reopen');if(!mob())toggle(true);}}catch(e){}
  },
  fmtDate(s){if(!s)return '—';const d=new Date(s);if(isNaN(d))return String(s);
    return d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'});},
  fmtDT(s){const d=new Date(s);if(isNaN(d))return '';
    return d.toLocaleDateString('es-ES')+' '+d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});},
  // Fecha de RMA guardada como AAAA-MM-DD (o ya formateada)
  fmtRma(s){if(!s)return '—';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'/'+m[2]+'/'+m[1]:String(s);},
  openOv(id){document.getElementById(id).classList.add('open');},
  closeOv(id){document.getElementById(id).classList.remove('open');}
};
window.PortalUI=UI;
if(window.self===window.top&&!/(^|\/)ayuda\.html$/.test(location.pathname)){try{sessionStorage.setItem('epelsa_last',location.href);}catch(e){}}   // última página visitada: a ella vuelve el chat a pantalla completa al cerrarlo
if(!window.__portalLite){initDark();   // modo noche antes de pintar para evitar parpadeo
document.addEventListener('DOMContentLoaded',()=>{initDark();initTheme();});}
document.addEventListener('click',closePal);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePal();document.querySelectorAll('.ov.open').forEach(o=>o.classList.remove('open'));}});
})();
