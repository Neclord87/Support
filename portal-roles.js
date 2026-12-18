/* ══════════════════════════════════════════════════════════════════
   PORTAL DE SOPORTE · niveles de acceso (se carga después de portal-core.js)
     owner  ★ Administrador principal  · ve y edita todo + Registro de actividad
     admin    Administrador            · ve y edita (botón «Modo edición», sin PIN)
     tech     Empleado                 · ve todo igual que un administrador, sin editar ni eliminar
     user     Usuario / distribuidor   · Incidencias, Mis RMAs, Solicitar RMA
   La seguridad real la impone la base de datos (supabase_roles.sql); esto solo adapta la interfaz.
   ══════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var A=window.PortalAuth;
var STAFF=['owner','admin','tech'], ALL=['owner','admin','tech','user'];
var LABELS={owner:'★ Administrador principal',admin:'Administrador',tech:'Empleado',user:'Usuario'};

var R={
  STAFF:STAFF, ALL:ALL, LABELS:LABELS,
  isOwner:function(me){return !!me&&me.role==='owner';},
  isStaff:function(me){return !!me&&STAFF.indexOf(me.role)>=0;},
  canEdit:function(me){return !!me&&(me.role==='owner'||me.role==='admin');},
  label:function(me){
    if(!me)return '';
    if(me.role==='user')return me.distribuidor||'Usuario';
    return LABELS[me.role]||me.role;
  },
  /* Anota un evento en el Registro de actividad (solo lo guardan owner/admin; si falla, se ignora) */
  log:function(app,accion,detalle){
    try{A.rpc('log_actividad',{p_app:app,p_accion:accion,p_detalle:detalle||null}).catch(function(){});}catch(e){}
  },
  toast:function(msg){
    var d=document.getElementById('pr-toast');
    if(!d){d=document.createElement('div');d.id='pr-toast';
      d.style.cssText='position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:100000;background:#1e293b;color:#fff;padding:11px 18px;border-radius:10px;font:600 13px Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35);max-width:90vw;text-align:center;transition:opacity .25s';
      document.body.appendChild(d);}
    d.textContent=msg;d.style.opacity='1';clearTimeout(d._t);d._t=setTimeout(function(){d.style.opacity='0';},3200);
  }
};

/* ── Registro de aplicaciones: quién ve cada sección ── */
if(A&&A.APPS){
  A.APPS.forEach(function(a){
    if(a.id==='incidencias')a.roles=ALL.slice();
    else if(a.id==='mis-rmas')a.roles=['user'];
    else a.roles=STAFF.slice();
    if(a.id==='rmas')a.icon='📦';
    if(a.id==='calendario')a.name='Calendario de Empleo';
  });
  if(!A.APPS.some(function(a){return a.id==='ayuda';})){
    A.APPS.push({id:'ayuda',name:'Ayuda',icon:'💬',file:'ayuda.html',roles:ALL.slice(),
                 desc:'Habla con un agente de Soporte online'});
  }
  if(!A.APPS.some(function(a){return a.id==='documentacion';})){
    A.APPS.push({id:'documentacion',name:'Documentación',icon:'📚',file:'documentacion.html',roles:ALL.slice(),
                 desc:'Manuales, guías y fichas técnicas para descargar'});
  }
  if(!A.APPS.some(function(a){return a.id==='actualizaciones';})){
    A.APPS.push({id:'actualizaciones',name:'Actualizaciones',icon:'⬇️',file:'actualizaciones.html',roles:ALL.slice(),
                 desc:'Firmware, software y drivers por modelo'});
  }
  if(!A.APPS.some(function(a){return a.id==='avisos';})){
    A.APPS.push({id:'avisos',name:'Avisos por email',icon:'✉️',file:'avisos.html',roles:['owner'],
                 desc:'Correos automáticos de incidencias, solicitudes y RMAs'});
  }
  if(!A.APPS.some(function(a){return a.id==='basedatos';})){
    A.APPS.push({id:'basedatos',name:'Base de datos',icon:'🗄️',file:'basedatos.html',roles:['owner'],
                 desc:'Estado de Supabase · vincular o cambiar la base de datos'});
  }
  if(!A.APPS.some(function(a){return a.id==='regincidencias';})){
    A.APPS.push({id:'regincidencias',name:'Registro de incidencias',icon:'📈',file:'registro_incidencias.html',roles:['owner','admin'],
                 desc:'Quién lleva cada incidencia · pendientes, resueltas y estadísticas'});
  }
  if(!A.APPS.some(function(a){return a.id==='actividad';})){
    A.APPS.push({id:'actividad',name:'Registro de actividad',icon:'🧾',file:'actividad.html',roles:['owner','admin'],
                 desc:'Quién ha cambiado qué y cuándo · copia de seguridad'});
  }
}

/* ══════════════════════════════════════════════════════════════════
   Webs de gestión (RMAs · Calendario · Passwords)
   ══════════════════════════════════════════════════════════════════ */
var CFG={
  rmas:      {label:'RMAs',      flags:['rma_edit_mode','rma_auth'],
              block:['addAnnotation','applyCounterChange','catAdd','catDelete','catFix','catImport','catNormalizeAll','catRename','changeListState','changeState','createRMA','doDeleteRMA','confirmDeleteRMA','saveCurrentRMA','handleFiles','handleNewFiles','solApprove','solReject','sbSaveConfig'],
              hide:['btnE','btnN','btn-logout','edit-mode-banner'],
              allow:['createRMA','handleNewFiles'],keep:['btnN'],note:'Empleado: puede abrir RMAs'},
  calendario:{label:'Calendario',flags:['cal_edit_mode','cal_auth'],
              block:['deleteCurrentEvent','deleteCurrentHoliday','deleteCurrentUser','editEvent','editHoliday','editUser','openAddEvent','openAddEventForDate','openAddEventForUser','openAddHoliday','openAddUser','quickDeleteEvent','saveEvent','saveHoliday','saveUser','sbSaveConfig'],
              hide:['btnE','btn-logout','edit-mode-banner']},
  claves:    {label:'Passwords', flags:[],
              block:['confirmBulkDel','confirmDel','genNew','openBulkDel','openDel','sbSaveConfig'],
              hide:['btnE','btnF','btn-logout'],
              allow:['genNew'],keep:['btnF'],note:'Empleado: puede generar hojas'}
};
function g(name){return window[name];}
function safe(fn){try{if(typeof window[fn]==='function')window[fn]();}catch(e){}}

function css(txt){var s=document.createElement('style');s.textContent=txt;document.head.appendChild(s);}

/* Administrador principal: el modo edición está SIEMPRE activo (sin botón, sin PIN y sin cambiar los colores) */
function ownerAuto(app){
  css('#btn-logout,#edit-mode-banner{display:none!important}'+(app==='claves'?'':'#btnE{display:none!important}'));
  window.applyEditModeStyle=function(){var h=document.querySelector('header');if(h){h.style.background='';h.style.boxShadow='';}};
  var tries=0;
  (function go(){
    tries++;
    try{
      if(app==='claves'){
        sessionStorage.setItem('epelsa_auth','ok');
        if(typeof window.updateAuthUI==='function'){window.updateAuthUI();window.applyEditModeStyle();return;}
      }else{
        localStorage.setItem(app==='rmas'?'rma_auth':'cal_auth','ok');
        var on=false;try{on=!!_editMode;}catch(e){}
        if(typeof window.enterEditMode==='function'&&document.getElementById('edit-mode-banner')){
          if(!on)window.enterEditMode();
          window.applyEditModeStyle();
          return;
        }
      }
    }catch(e){}
    if(tries<40)setTimeout(go,150);
  })();
}


/* Administrador: edita pero no borra (solo el Administrador principal elimina) */
function noDelete(app){
  var deny=function(){R.toast('🚫 Solo el Administrador principal puede eliminar.');};
  var names=app==='rmas'?['confirmDeleteRMA','doDeleteRMA','catDelete']:app==='calendario'?['deleteCurrentEvent','deleteCurrentHoliday','deleteCurrentUser','quickDeleteEvent','confirmDelete']:['openDel','confirmDel','openBulkDel','confirmBulkDel','rowDel'];
  names.forEach(function(n){if(typeof window[n]==='function')window[n]=deny;});
  css('#d-del-btn,.cat-x,.btn-del,#bulk-bar,.bulk-bar,[onclick^="confirmDeleteRMA("],[onclick^="catDelete("],[onclick^="rowDel("],[onclick^="openDel("],[onclick^="openBulkDel("],[onclick*="confirmDeleteRMA"],#ev-del-btn,#usr-del-btn,#hol-del-btn,[onclick^="quickDeleteEvent("],[onclick^="deleteCurrent"]{display:none!important}');
  window.__noDelete=true;
}

/* Administrador / principal: «Modo edición» con un clic, sin PIN */
function wireEditor(app,me){
  var cfg=CFG[app];
  css('.change-pin{display:none!important}');
  window.showChangePin=function(){};
  if(app==='rmas'){
    window.reqAuth=function(cb,once){
      if(!once){try{localStorage.setItem('rma_auth','ok');}catch(e){}safe('updateAuthUI');}
      if(cb)cb();
    };
  }else if(app==='calendario'){
    window.reqAuth=function(cb){
      try{localStorage.setItem('cal_auth','ok');}catch(e){}safe('updateAuthUI');
      if(cb)cb();
    };
  }else if(app==='claves'){
    var first=true;
    window.reqAuth=function(cb){
      try{sessionStorage.setItem('epelsa_auth','ok');}catch(e){}safe('updateAuthUI');
      if(first){first=false;R.log(cfg.label,'Modo edición activado');}
      if(cb)cb();
    };
    window.reqPinConfirm=function(cb){if(cb)cb();};
  }
  if(me&&(R.isOwner(me)||(me.role==='admin'))){
    ownerAuto(app);
    if(!R.isOwner(me))noDelete(app);
    return;
  }
  /* El lápiz ya no pide PIN: texto del botón y registro de entradas/salidas del modo edición */
  var oUi=g('updateAuthUI');
  if(typeof oUi==='function'){
    window.updateAuthUI=function(){
      var r=oUi.apply(this,arguments);
      var b=document.getElementById('btnE');
      if(b&&!/activo/.test(b.title||''))b.title='Activar el modo edición';
      return r;
    };
    window.updateAuthUI();
  }
  ['enterEditMode','exitEditMode'].forEach(function(n,i){
    var f=g(n);if(typeof f!=='function')return;
    window[n]=function(){var r=f.apply(this,arguments);R.log(cfg.label,i?'Modo edición desactivado':'Modo edición activado');return r;};
  });
}

/* Técnico: solo consulta. Se ocultan/bloquean todas las acciones de cambio */
function wireReadOnly(app,me){
  var cfg=CFG[app];
  /* 1) si quedó un modo edición guardado en este navegador, se anula */
  cfg.flags.forEach(function(k){try{localStorage.removeItem(k);}catch(e){}});
  try{sessionStorage.removeItem('epelsa_auth');}catch(e){}
  try{if(typeof _editMode!=='undefined'&&_editMode){_editMode=false;}}catch(e){}
  safe('lockEditing');safe('updateAuthUI');
  var banner=document.getElementById('edit-mode-banner');if(banner)banner.style.display='none';

  var msg='Tu perfil ('+R.label(me)+') no permite esta acción. Solo el Administrador principal edita.';
  var deny=function(){R.toast('👁 '+msg);};
  /* 2) cualquier petición de edición se rechaza */
  window.reqAuth=deny;window.reqPinConfirm=deny;window.showChangePin=function(){};
  var allow=cfg.allow||[],keep=cfg.keep||[];
  var block=cfg.block.filter(function(n){return allow.indexOf(n)<0;});
  block.forEach(function(n){if(typeof window[n]==='function')window[n]=deny;});
  var sv0=g('sv');
  if(app==='claves'&&typeof sv0==='function'){
    window.sv=function(v){if(v==='e'){deny();return;}return sv0.apply(this,arguments);};
  }
  /* 3) se ocultan los botones de acción y se desactivan los campos que cambian datos */
  var sel=block.map(function(n){return '[onclick^="'+n+'("]';}).concat(['[onclick^="reqAuth("]','[onclick^="reqPinConfirm("]','.change-pin'])
    .concat(cfg.hide.filter(function(id){return keep.indexOf(id)<0;}).map(function(id){return '#'+id;})).join(',');
  css(sel+'{display:none!important}.ro-badge{display:none!important;display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:8px;padding:5px 10px;font:600 11.5px Inter,system-ui,sans-serif;white-space:nowrap}');
  var chg=block.map(function(n){return '[onchange^="'+n+'("]';}).join(',');
  function lock(){
    try{document.querySelectorAll(chg).forEach(function(el){el.disabled=true;el.style.pointerEvents='none';});}catch(e){}
  }
  lock();
  try{new MutationObserver(function(){lock();}).observe(document.body,{childList:true,subtree:true});}catch(e){}
  /* 4) etiqueta visible en la cabecera */
  var nav=document.querySelector('header .hnav')||document.querySelector('header');
  if(nav){var b=document.createElement('span');b.className='ro-badge';b.textContent=cfg.note?'✏️ '+cfg.note:'👁 Solo consulta';
    b.title=cfg.note?'Tu perfil es Empleado: puedes ver todo y, además, '+cfg.note.split(': ')[1]+'. No puedes modificar ni eliminar lo demás.':'Tu perfil es Empleado: puedes ver todo, pero no modificar ni eliminar.';nav.insertBefore(b,nav.firstChild);}
}


/* ══════════════ MENÚ DESPLEGABLE COMÚN (☰) ══════════════
   Un solo menú para todas las páginas: Inicio, aplicaciones según el rol, Ajustes y Cerrar sesión.
   Se coloca delante del logo de la cabecera (R.menu(me)). */
var MENU_ORDER=['incidencias','mis-rmas','rmas','claves','calendario','documentacion','actualizaciones'];
var MENU_ADM=['usuarios','avisos','basedatos','regincidencias','actividad'];
var MENU_NAME={claves:'Hojas de claves',avisos:'Configuración email',rmas:'Gestión de RMAs'};
function mcss(){
  if(document.getElementById('pm-css'))return;
  var st=document.createElement('style');st.id='pm-css';
  st.textContent=
  '#pm-btn{flex:0 0 auto;width:38px;height:36px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.12);color:#fff;cursor:pointer;padding:0;margin-right:2px}'+
  '#pm-btn:hover{background:rgba(255,255,255,.24)}#pm-btn{position:relative}#pm-btn.hasn::after{content:"";position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;background:#ef4444;border:2px solid #fff}#pm-chatn{margin-left:auto;background:#ef4444;color:#fff;border-radius:999px;min-width:20px;height:20px;padding:0 6px;font-size:11px;font-weight:700;display:none;align-items:center;justify-content:center}'+
  '#pm-ov{position:fixed;inset:0;z-index:9800;background:rgba(8,12,24,.55);backdrop-filter:blur(2px);opacity:0;pointer-events:none;transition:opacity .2s}'+
  '#pm-ov.on{opacity:1;pointer-events:auto}'+
  '#pm-dr{position:fixed;top:0;left:0;bottom:0;width:min(300px,86vw);z-index:9801;background:var(--surf,#fff);color:var(--txt,#0f172a);box-shadow:8px 0 40px rgba(0,0,0,.35);transform:translateX(-102%);transition:transform .22s ease;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif}'+
  '#pm-dr.on{transform:none}'+
  '#pm-dr .pm-h{padding:16px 16px 14px;color:#fff;background:linear-gradient(135deg,var(--hd1,#1e3a8a),var(--hd2,#1d4ed8),var(--hd3,#0369a1));display:flex;align-items:center;gap:10px}'+
  '#pm-dr .pm-h img{height:30px;width:30px;object-fit:contain;filter:brightness(0) invert(1)}'+
  '#pm-dr .pm-h b{display:block;font-size:14px;line-height:1.2}#pm-dr .pm-h span{display:block;font-size:11.5px;opacity:.85}'+
  '#pm-dr .pm-x{margin-left:auto;background:rgba(255,255,255,.15);border:0;color:#fff;width:32px;height:32px;border-radius:8px;cursor:pointer;font-size:16px}'+
  '#pm-dr nav{flex:1;overflow-y:auto;padding:8px}'+
  '#pm-dr a,#pm-dr button.pm-i{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;text-align:left;padding:11px 12px;border-radius:10px;color:inherit;text-decoration:none;font:600 14px Inter,system-ui,sans-serif;border:0;background:none;cursor:pointer}'+
  '#pm-dr a:hover,#pm-dr button.pm-i:hover{background:var(--hov,rgba(0,0,0,.06))}'+
  '#pm-dr a.cur{background:var(--blight,rgba(37,99,235,.12));color:var(--blue,#1d4ed8)}'+
  '#pm-dr .pm-ic{width:26px;text-align:center;font-size:18px;flex:0 0 26px;display:inline-flex;justify-content:center}'+
  '#pm-dr .pm-sep{margin:10px 12px 4px;font-size:10.5px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--muted,#64748b)}'+
  '#pm-dr .pm-f{padding:8px;border-top:1px solid var(--bdr,#e2e8f0)}'+
  '#pm-dr .pm-out{color:#b91c1c!important}'+
  '#pm-dr .pm-gh{display:flex;align-items:center;gap:2px}#pm-dr .pm-gh a{flex:1}'+
  '#pm-dr .pm-chev{flex:0 0 auto;width:38px;height:38px;border-radius:10px;border:0;background:none;color:inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}'+
  '#pm-dr .pm-chev:hover{background:var(--hov,rgba(0,0,0,.06))}#pm-dr .pm-chev svg{transition:transform .2s}'+
  '#pm-dr .pm-grp.open .pm-chev svg{transform:rotate(180deg)}'+
  '#pm-dr .pm-sub{display:none;margin:2px 0 4px 18px;padding-left:8px;border-left:2px solid var(--bdr,#e2e8f0)}#pm-dr .pm-grp.open .pm-sub{display:block}'+
  '#pm-dr .pm-sub a{font-weight:500;font-size:13.5px;padding:9px 10px}'+
  'body.pm-lock{overflow:hidden}'+
  '@media(max-width:600px){#pm-btn{width:36px;height:34px}}';
  document.head.appendChild(st);
}
function mclose(){var o=document.getElementById('pm-ov'),d=document.getElementById('pm-dr');if(o)o.classList.remove('on');if(d)d.classList.remove('on');document.body.classList.remove('pm-lock');}
function mopen(){var o=document.getElementById('pm-ov'),d=document.getElementById('pm-dr');if(!o||!d)return;o.classList.add('on');d.classList.add('on');document.body.classList.add('pm-lock');}
R.menu=function(me){
  if(!me||!me.role||!A||!A.appsFor)return;
  var host=document.querySelector('#hdr .phd-in')||document.querySelector('header .hbrand');
  if(!host)return;
  mcss();
  var old=document.getElementById('pm-btn');if(old)old.remove();
  ['pm-ov','pm-dr'].forEach(function(i){var n=document.getElementById(i);if(n)n.remove();});
  var file=(location.pathname.split('/').pop()||'index.html').toLowerCase();
  var e=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  var apps=A.appsFor(me.role).filter(function(a){return a.id!=='ayuda';});
  var main=apps.filter(function(a){return MENU_ADM.indexOf(a.id)<0;}).sort(function(a,b){var x=MENU_ORDER.indexOf(a.id),y=MENU_ORDER.indexOf(b.id);return (x<0?99:x)-(y<0?99:y);});
  var adm=apps.filter(function(a){return MENU_ADM.indexOf(a.id)>=0;}).sort(function(a,b){return MENU_ADM.indexOf(a.id)-MENU_ADM.indexOf(b.id);});
  var adminOpen=MENU_ADM.some(function(i){var a=apps.filter(function(x){return x.id===i;})[0];return a&&a.file.toLowerCase()===file;});
  var item=function(href,ic,txt){return '<a href="'+href+'"'+(href.toLowerCase()===file?' class="cur"':'')+'><span class="pm-ic">'+ic+'</span>'+e(txt)+'</a>';};
  var h='<div class="pm-h"><img src="logo.png" alt=""><div><b>'+e(me.nombre||me.email||'')+'</b><span>'+e(R.label(me))+'</span></div><button class="pm-x" id="pm-x" aria-label="Cerrar menú">✕</button></div><nav>'+
    item('index.html','🏠','Inicio')+
    main.map(function(a){return item(a.file,a.icon,MENU_NAME[a.id]||a.name);}).join('')+
    (file==='ayuda.html'?'':'<button type="button" class="pm-i" id="pm-chat"><span class="pm-ic">💬</span>Chat con Soporte<span id="pm-chatn"></span></button>')+
    (adm.length||me.role==='owner'||me.role==='admin'?
      '<div class="pm-grp'+(adminOpen?' open':'')+'"><div class="pm-gh"><a href="ajustes.html"'+(file==='ajustes.html'?' class="cur"':'')+'><span class="pm-ic">⚙️</span>Ajustes de Administrador</a>'+
      '<button type="button" class="pm-chev" id="pm-chev" aria-label="Desplegar o plegar" aria-expanded="'+(adminOpen?'true':'false')+'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></div>'+
      '<div class="pm-sub">'+adm.map(function(a){return item(a.file,a.icon,MENU_NAME[a.id]||a.name);}).join('')+'</div></div>':'')+
    '</nav><div class="pm-f">'+
    '<button class="pm-i pm-out" id="pm-out"><span class="pm-ic"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.4 6.8a8 8 0 1 0 11.2 0"/></svg></span>Cerrar sesión</button></div>';
  var ov=document.createElement('div');ov.id='pm-ov';
  var dr=document.createElement('aside');dr.id='pm-dr';dr.setAttribute('aria-label','Menú');dr.innerHTML=h;
  document.body.appendChild(ov);document.body.appendChild(dr);
  var b=document.createElement('button');b.id='pm-btn';b.type='button';b.title='Menú';b.setAttribute('aria-label','Abrir menú');
  b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>';
  host.insertBefore(b,host.firstChild);
  b.onclick=function(ev){ev.stopPropagation();mopen();};
  ov.onclick=mclose;document.getElementById('pm-x').onclick=mclose;
  var ch=document.getElementById('pm-chev');
  if(ch)ch.onclick=function(ev){ev.stopPropagation();var g=ch.closest('.pm-grp');var o=g.classList.toggle('open');ch.setAttribute('aria-expanded',o?'true':'false');};
  dr.addEventListener('click',function(ev){if(ev.target.closest('a'))mclose();});
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape')mclose();});
  var pc=document.getElementById('pm-chat');if(pc)pc.onclick=function(){mclose();if(window.PortalUI&&PortalUI.chatOpen)PortalUI.chatOpen();else location.href='ayuda.html';};
  if(window.PortalUI&&PortalUI.chatBadge)PortalUI.chatBadge(PortalUI._n||0);
  document.getElementById('pm-out').onclick=function(){mclose();
    if(window.PortalUI&&PortalUI.confirmOut)PortalUI.confirmOut();
    else if(confirm('¿Está seguro que desea cerrar la sesión?')){Promise.resolve(A.signOut()).catch(function(){}).then(function(){location.replace(A.HOME);});}};
  // limpiar la cabecera: la casa, Ajustes y el cierre de sesión pasan al menú
  css('#btn-home,#hdr .phd-in>a[href="ajustes.html"],'+(file==='index.html'||file===''?'':'#hdr #btn-out,')+'#hdr .phd-in>a[href="index.html"].nb{display:none!important}'+
      '#hdr .who{display:none!important}');
};

R.wire=function(app){
  var cfg=CFG[app];if(!cfg)return;
  var p=window.__portalMe||A.getProfile();
  Promise.resolve(p).then(function(me){
    if(!me)return;
    R.me=me;
    R.menu(me);
    try{if(window.PortalUI&&PortalUI.help)PortalUI.help(me);}catch(e){}
    if(R.isOwner(me)||(me.role==='admin'))wireEditor(app,me);else wireReadOnly(app,me);
  });
};

window.PortalRoles=R;
})();
