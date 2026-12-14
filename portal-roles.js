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
  if(me&&R.isOwner(me)){ownerAuto(app);return;}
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

  var msg='Tu perfil (Empleado) no permite esta acción.';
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
  css(sel+'{display:none!important}.ro-badge{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:8px;padding:5px 10px;font:600 11.5px Inter,system-ui,sans-serif;white-space:nowrap}');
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

R.wire=function(app){
  var cfg=CFG[app];if(!cfg)return;
  var p=window.__portalMe||A.getProfile();
  Promise.resolve(p).then(function(me){
    if(!me)return;
    R.me=me;
    if(R.canEdit(me))wireEditor(app,me);else wireReadOnly(app,me);
  });
};

window.PortalRoles=R;
})();
