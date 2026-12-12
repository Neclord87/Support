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
  const box=document.getElementById('pal-opts');
  if(box)box.innerHTML=THEMES.map((x,j)=>'<button class="pal-sw'+(j===i?' on':'')+'" title="'+x.n+'" aria-label="'+x.n+'" data-i="'+j+'" style="background:'+x.g+'"></button>').join('');
  // (sin aviso al cambiar de tema)
}
function initTheme(){
  let id='azul';try{id=localStorage.getItem('epelsa_theme_'+_PG)||'azul';}catch(e){}
  applyTheme(Math.max(0,THEMES.findIndex(t=>t.id===id)),false);
}
function syncMode(){
  const d=document.body.classList.contains('dark');
  const l=document.getElementById('pm-label'),t=document.getElementById('pm-thumb');
  if(l)l.textContent=d?'🌙 Noche':'☀️ Día';if(t)t.textContent=d?'🌙':'☀️';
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
  const m=document.getElementById('pal-menu'),b=document.getElementById('pal-btn');
  if(m)m.classList.remove('open');if(b)b.classList.remove('open');
}
function palHTML(){
  return '<div class="pal-wrap"><button class="nb pal-btn" id="pal-btn" title="Colores y modo día/noche" aria-haspopup="true">🎨</button>'+
   '<div class="pal-menu" id="pal-menu"><div class="pal-t">Tema de color</div><div class="pal-opts" id="pal-opts"></div>'+
   '<div class="pal-sep"></div><div class="pal-t">Modo</div>'+
   '<div class="pal-mode" id="pal-mode"><span id="pm-label">☀️ Día</span><div class="pm-track"><div class="pm-thumb" id="pm-thumb">☀️</div></div></div></div></div>';
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

const UI={
  version:'2026-12-12q',
  appVersion:'2.3.3',
  esc,
  toast(msg,kind){
    let c=document.getElementById('toast');if(!c){c=document.createElement('div');c.id='toast';document.body.appendChild(c);}
    const t=document.createElement('div');t.className='toast'+(kind?' '+kind:'');t.textContent=msg;c.appendChild(t);
    setTimeout(()=>t.remove(),kind==='err'?6000:3200);
  },
  // Selector de colores: se monta en un hueco (solo en la pantalla de acceso y en la principal)
  mountPal(slot){
    document.querySelectorAll('.pal-wrap').forEach(n=>n.remove());
    if(!slot)return;
    slot.innerHTML=palHTML();
    document.getElementById('pal-btn').onclick=e=>{e.stopPropagation();document.getElementById('pal-menu').classList.toggle('open');document.getElementById('pal-btn').classList.toggle('open');};
    document.getElementById('pal-menu').onclick=e=>{e.stopPropagation();const sw=e.target.closest('.pal-sw');if(sw)applyTheme(+sw.dataset.i,true);};
    document.getElementById('pal-mode').onclick=toggleDark;
    initTheme();syncMode();
  },
  // Cabecera común. opts: {title, sub, me, icon, back, pal (selector de colores), logout (botón Cerrar sesión), extra}
  header(opts){
    opts=opts||{};const me=opts.me;
    const el=document.getElementById('hdr');if(!el)return;
    el.className='phd';
    el.innerHTML='<div class="phd-in"><h1><img class="plogo" src="logo.png?v='+UI.version+'" alt=""><span>'+esc(opts.title||'Portal de Soporte')+
      (opts.sub?'<small>'+esc(opts.sub)+'</small>':'')+'</span></h1>'+
      (opts.back?'<a class="nb" href="'+PortalAuth.HOME+'" title="Volver a la página principal">🏠 Inicio</a>':'')+
      '<span class="sp"></span>'+(opts.extra||'')+
      (me&&(me.role==='owner'||me.role==='admin')?'<a class="nb" href="ajustes.html" title="Ajustes de Administrador" aria-label="Ajustes de Administrador" style="font-size:15px;padding:4px 9px">⚙️</a>':'')+
      (me?'<div class="who"><b>'+esc(me.nombre||me.email)+'</b>'+esc(window.PortalRoles?PortalRoles.label(me):(me.role==='admin'?'Administrador':(me.distribuidor||'Usuario')))+'</div>':'')+
      (me&&opts.logout?'<button class="nb off" id="btn-out" title="Cerrar sesión" aria-label="Cerrar sesión"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/></svg></button>':'')+
      (opts.pal?'<span id="pal-slot"></span>':'')+'</div>';
    if(opts.pal)UI.mountPal(document.getElementById('pal-slot'));
    const out=document.getElementById('btn-out');
    if(out)out.onclick=async()=>{await PortalAuth.signOut();location.replace(PortalAuth.HOME);};
    initTheme();syncMode();
    // «Soporte en línea»: el personal envía un latido mientras tiene el portal abierto
    if(me&&['owner','admin'].indexOf(me.role)>=0&&!UI._hb){UI._hb=1;const hb=()=>{if(!document.hidden)PortalAuth.rpc('soporte_latido').catch(()=>{});};hb();setInterval(hb,90000);}
    UI.help(me);
  },
  // Sonido de «gota» para mensajes nuevos (sintetizado, sin archivos). Silenciable: localStorage epelsa_snd=0
  soundOn(){try{return localStorage.getItem('epelsa_snd')!=='0';}catch(e){return true;}},
  setSound(v){try{localStorage.setItem('epelsa_snd',v?'1':'0');}catch(e){}},
  drop(){
    try{if(!UI.soundOn())return;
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
  // Ventana flotante «¿Necesitas ayuda?» (chat con Soporte) · abajo a la izquierda en todas las páginas
  help(me){
    if(!me||window.self!==window.top||/(^|\/)ayuda\.html$/.test(location.pathname)||document.getElementById('hlp-btn'))return;
    if(me.status&&me.status!=='approved')return;
    const adm=me.role==='owner'||me.role==='admin';
    const st=document.createElement('style');
    st.textContent='#hlp-btn{position:fixed;left:16px;bottom:16px;z-index:9000;display:flex;align-items:center;gap:7px;background:var(--blue,#1d4ed8);color:#fff;border:0;border-radius:999px;padding:9px 14px;font:700 12.5px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.28)}#hlp-btn:hover{filter:brightness(1.1)}'+
      '#hlp-btn .n{background:#dc2626;color:#fff;border-radius:999px;min-width:18px;height:18px;padding:0 5px;font-size:11px;display:none;align-items:center;justify-content:center;animation:hlpP 2.2s ease-in-out infinite}@keyframes hlpP{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.5)}50%{box-shadow:0 0 0 6px rgba(220,38,38,0)}}'+
      '#hlp-win{position:fixed;left:16px;bottom:64px;z-index:9001;width:390px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 90px);background:var(--surf,#fff);border:1px solid var(--bdr,#d8dee9);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.35);display:none;flex-direction:column;overflow:hidden}#hlp-win.open{display:flex}'+
      '#hlp-win .hh{background:var(--blue,#1d4ed8);color:#fff;padding:10px 12px;display:flex;align-items:center;gap:8px;font:700 13px Inter,system-ui,sans-serif}#hlp-win .hh span{flex:1;line-height:1.25}#hlp-win .hh button,#hlp-win .hh a{background:rgba(255,255,255,.18);border:0;color:#fff;border-radius:7px;padding:4px 8px;cursor:pointer;font-size:13px;text-decoration:none}#hlp-win iframe{flex:1;border:0;width:100%;background:transparent}'+
      '@media(max-width:520px){#hlp-win{left:8px;bottom:60px;height:calc(100vh - 80px)}}';
    document.head.appendChild(st);
    const b=document.createElement('button');b.id='hlp-btn';b.title='¿Necesitas ayuda? Habla con Soporte online';b.innerHTML='💬 <span>¿Necesitas ayuda?</span><i class="n" id="hlp-n"></i>';
    const w=document.createElement('div');w.id='hlp-win';w.innerHTML='<div class="hh"><span>¿Necesitas ayuda?<br><small style="font-weight:500;opacity:.9">Habla con Soporte online</small></span><button id="hlp-s" title="Sonido de notificación"></button><a href="ayuda.html" title="Abrir en pantalla completa">⤢</a><button id="hlp-x" title="Cerrar">✕</button></div><iframe title="Chat con Soporte"></iframe>';
    document.body.appendChild(b);document.body.appendChild(w);
    const fr=w.querySelector('iframe'),sb=document.getElementById('hlp-s');
    const paintS=()=>{sb.textContent=UI.soundOn()?'🔔':'🔕';};paintS();sb.onclick=()=>{UI.setSound(!UI.soundOn());paintS();if(UI.soundOn())UI.drop();};
    let last=0;
    ['click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{try{if(UI._ac&&UI._ac.state==='suspended')UI._ac.resume();else if(!UI._ac&&UI.soundOn()){const C=window.AudioContext||window.webkitAudioContext;if(C)UI._ac=new C();}}catch(e){}},{once:true,capture:true}));
    const setN=(n,silent)=>{if(!silent&&n>last&&!w.classList.contains('open'))UI.drop();last=n;const e=document.getElementById('hlp-n');e.textContent=n>9?'9+':n;e.style.display=n>0&&!w.classList.contains('open')?'flex':'none';};
    const toggle=open=>{w.classList.toggle('open',open);if(open){fr.src='ayuda.html?embed=1';setN(0);}else{fr.src='about:blank';poll(true);}};
    b.onclick=()=>toggle(!w.classList.contains('open'));document.getElementById('hlp-x').onclick=()=>toggle(false);
    const poll=async(silent)=>{if(document.hidden||w.classList.contains('open'))return;
      try{if(adm){const r=await PortalAuth.rest('chat_hilos?estado=eq.Sin%20atender&select=user_id');setN((r||[]).length,silent);}
          else setN(+(await PortalAuth.rpc('chat_nuevas'))||0,silent);}catch(e){}};
    poll(true);setInterval(()=>poll(),30000);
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
initDark();   // modo noche antes de pintar para evitar parpadeo
document.addEventListener('DOMContentLoaded',()=>{initDark();initTheme();});
document.addEventListener('click',closePal);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePal();document.querySelectorAll('.ov.open').forEach(o=>o.classList.remove('open'));}});
})();
