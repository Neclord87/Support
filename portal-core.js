/* ══════════════════════════════════════════════════════════════════
   PORTAL DE SOPORTE · núcleo de acceso (compartido por TODAS las páginas)
   - Inicio de sesión con Supabase Auth (correo + contraseña)
   - Perfil (rol admin/user, estado pending/approved/rejected, distribuidor)
   - Guardia de página: guard({roles:['admin']})
   - Registro de aplicaciones: para añadir una web nueva basta una línea en APPS
   ══════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

// ── Conexión (clave pública "publishable": es seguro que esté en la web) ──
const CFG = {
  url: 'https://jtduxqtrpfjbfjmlryke.supabase.co',
  key: 'sb_publishable_5-62rV0EHtTT5Lvy3NETZg_B6Rod9OF'
};
const HOME = 'index.html';            // portal (login + inicio)
const SK   = 'epelsa_portal_session'; // sesión en localStorage

// ── REGISTRO DE APLICACIONES ──────────────────────────────────────
//  Para añadir una página nueva: súbela junto al portal y añade una línea aquí.
//  roles: quién la ve ('admin' = administradores, 'user' = usuarios/distribuidores).
const APPS = [
  {id:'incidencias', name:'Incidencias',        icon:'🛠️', file:'incidencias.html', roles:['admin','user'], desc:'Crear incidencias y seguir su estado'},
  {id:'mis-rmas',    name:'Mis RMAs',           icon:'📦', file:'mis-rmas.html',    roles:['user'],         desc:'Consulta el estado de tus RMAs y descarga la etiqueta'},
  {id:'calendario',  name:'Calendario Laboral', icon:'📅', file:'calendario.html',  roles:['admin'],        desc:'Vacaciones y festivos del equipo'},
  {id:'rmas',        name:'Gestión de RMAs',    icon:'🔁', file:'rmas.html',        roles:['admin'],        desc:'Alta, seguimiento y estadísticas de RMAs'},
  {id:'claves',      name:'Hojas de Password',  icon:'🔐', file:'claves.html',      roles:['admin'],        desc:'Hojas de claves de equipos'},
  {id:'usuarios',    name:'Usuarios',           icon:'👥', file:'usuarios.html',    roles:['admin'],        desc:'Aprobar cuentas y asignar distribuidores'}
];

// ── Sesión ────────────────────────────────────────────────────────
function loadSession(){try{return JSON.parse(localStorage.getItem(SK)||'null');}catch(e){return null;}}
function saveSession(s){try{s?localStorage.setItem(SK,JSON.stringify(s)):localStorage.removeItem(SK);}catch(e){}}
function toSession(j){
  if(!j||!j.access_token)return null;
  return {access_token:j.access_token,refresh_token:j.refresh_token,
          expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),
          user:j.user?{id:j.user.id,email:j.user.email}:null};
}
const _fetch = window.fetch.bind(window);   // fetch original (sin parchear)

function errMsg(j,status){
  const m=String((j&&(j.msg||j.message||j.error_description||j.error))||'').toLowerCase();
  if(m.includes('invalid login'))return 'Correo o contraseña incorrectos.';
  if(m.includes('email not confirmed'))return 'Debes confirmar tu correo (revisa tu bandeja de entrada y el spam).';
  if(m.includes('already registered')||m.includes('already been registered'))return 'Ese correo ya está registrado. Prueba a iniciar sesión.';
  if(m.includes('password should be')||m.includes('weak'))return 'La contraseña es demasiado débil (mínimo 8 caracteres).';
  if(m.includes('rate limit')||status===429)return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if(m.includes('signups not allowed'))return 'El registro de nuevas cuentas está desactivado.';
  if(m.includes('unable to validate email')||m.includes('invalid format'))return 'El correo no tiene un formato válido.';
  if(m.includes('same password'))return 'La nueva contraseña debe ser distinta de la anterior.';
  return (j&&(j.msg||j.message||j.error_description||j.error))||('Error '+status);
}
async function auth(path,opts){
  opts=opts||{};
  let r;
  try{
    r=await _fetch(CFG.url+'/auth/v1/'+path,{method:opts.method||'POST',
      headers:Object.assign({apikey:CFG.key,'Content-Type':'application/json'},opts.headers||{}),
      body:opts.body?JSON.stringify(opts.body):undefined});
  }catch(e){throw new Error('Sin conexión con el servidor. Revisa tu red e inténtalo de nuevo.');}
  let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok)throw new Error(errMsg(j,r.status));
  return j;
}

let _refreshing=null;
async function refresh(){
  const s=loadSession();if(!s||!s.refresh_token)return null;
  if(_refreshing)return _refreshing;
  _refreshing=(async()=>{
    try{
      const j=await auth('token?grant_type=refresh_token',{body:{refresh_token:s.refresh_token}});
      const n=toSession(j);if(n&&!n.user)n.user=s.user;saveSession(n);return n;
    }catch(e){
      // Solo cerramos sesión si el servidor la rechaza (no si simplemente no hay red)
      if(!/Sin conexión/.test(e.message)){saveSession(null);}
      return null;
    }finally{_refreshing=null;}
  })();
  return _refreshing;
}
async function token(){
  let s=loadSession();if(!s)return null;
  if(s.expires_at-60<Math.floor(Date.now()/1000))s=await refresh();
  return s?s.access_token:null;
}

async function signIn(email,password){
  const j=await auth('token?grant_type=password',{body:{email:email.trim(),password}});
  saveSession(toSession(j));return loadSession();
}
async function signUp(email,password,meta){
  const j=await auth('signup',{body:{email:email.trim(),password,data:meta||{}}});
  if(j&&j.access_token){saveSession(toSession(j));return {needsConfirm:false};}
  return {needsConfirm:true};
}
async function recover(email){
  const back=location.origin+location.pathname.replace(/[^/]*$/,'')+HOME;
  await auth('recover?redirect_to='+encodeURIComponent(back),{body:{email:email.trim()}});
}
async function updatePassword(password){
  const t=await token();if(!t)throw new Error('La sesión ha caducado. Vuelve a entrar.');
  await auth('user',{method:'PUT',headers:{Authorization:'Bearer '+t},body:{password}});
}
async function signOut(){
  const t=await token().catch(()=>null);
  saveSession(null);
  if(t){try{await _fetch(CFG.url+'/auth/v1/logout',{method:'POST',headers:{apikey:CFG.key,Authorization:'Bearer '+t}});}catch(e){}}
}
// Enlaces de correo (confirmar cuenta / restablecer contraseña) llegan en el #hash
function consumeHash(){
  const h=location.hash.replace(/^#/,'');
  if(h.indexOf('access_token=')<0)return null;
  const p=new URLSearchParams(h);
  const s=toSession({access_token:p.get('access_token'),refresh_token:p.get('refresh_token'),
                     expires_in:parseInt(p.get('expires_in')||'3600',10)});
  if(!s)return null;
  try{ // el usuario viene dentro del propio JWT
    const pl=JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
    s.user={id:pl.sub,email:pl.email};
  }catch(e){}
  saveSession(s);
  history.replaceState(null,'',location.pathname+location.search);
  return p.get('type')||'signin';
}

// ── Acceso a datos (siempre con el token del usuario) ──────────────
async function rest(path,opts){
  opts=opts||{};
  async function go(){
    const t=await token();
    const h={apikey:CFG.key,Authorization:'Bearer '+(t||CFG.key),'Content-Type':'application/json'};
    if(opts.prefer)h.Prefer=opts.prefer;
    return _fetch(CFG.url+'/rest/v1/'+path,{method:opts.method||'GET',headers:h,body:opts.body!==undefined?JSON.stringify(opts.body):undefined});
  }
  let r;
  try{r=await go();}catch(e){throw new Error('Sin conexión con el servidor.');}
  if(r.status===401){await refresh();try{r=await go();}catch(e){}}
  let j=null;const txt=await r.text();try{j=txt?JSON.parse(txt):null;}catch(e){}
  if(!r.ok){
    if(r.status===401){saveSession(null);}
    const m=(j&&(j.message||j.hint))||('Error '+r.status);
    const err=new Error(m);err.status=r.status;throw err;
  }
  return j;
}
function rpc(name,args){return rest('rpc/'+name,{method:'POST',body:args||{}});}

async function getProfile(){
  const s=loadSession();if(!s||!s.user)return null;
  const rows=await rest('profiles?id=eq.'+encodeURIComponent(s.user.id)+'&select=*');
  return rows&&rows[0]||null;
}

// ── Guardia de página ──────────────────────────────────────────────
//  Uso: const me = await PortalAuth.guard({roles:['admin']});
function goHome(q){location.replace(HOME+(q?'?'+q:''));}
async function guard(opts){
  opts=opts||{};
  const html=document.documentElement;html.style.visibility='hidden';
  if(!loadSession()){goHome('next='+encodeURIComponent(location.pathname.split('/').pop()));return new Promise(()=>{});}
  let me=null;
  try{me=await getProfile();}catch(e){
    if(e.status===401||!loadSession()){goHome('next='+encodeURIComponent(location.pathname.split('/').pop()));return new Promise(()=>{});}
    html.style.visibility='';throw e;
  }
  if(!me||me.status!=='approved'){goHome();return new Promise(()=>{});}
  if(opts.roles&&opts.roles.indexOf(me.role)<0){goHome('denied=1');return new Promise(()=>{});}
  html.style.visibility='';
  return me;
}

// Las webs antiguas (RMAs, Calendario, Claves) usan fetch() con la clave pública:
// aquí se sustituye por el token del usuario conectado, sin tocar su código.
function patchFetch(){
  if(window.__portalFetchPatched)return;window.__portalFetchPatched=true;
  window.fetch=async function(input,init){
    const url=typeof input==='string'?input:(input&&input.url)||'';
    if(url.indexOf(CFG.url+'/rest/v1/')===0){
      const t=await token();
      if(!t){goHome('next='+encodeURIComponent(location.pathname.split('/').pop()));return new Promise(()=>{});}
      init=Object.assign({},init);
      const h=new Headers(init.headers||{});
      h.set('Authorization','Bearer '+t);if(!h.has('apikey'))h.set('apikey',CFG.key);
      init.headers=h;
    }
    return _fetch(input,init);
  };
}

// Pastilla flotante para volver al portal desde las webs de gestión
function mountBar(me){
  const d=document.createElement('div');
  d.id='portal-bar';
  d.style.cssText='position:fixed;left:12px;bottom:12px;z-index:9999;display:flex;gap:6px;align-items:center;background:rgba(15,23,42,.88);color:#fff;font:600 12px Inter,system-ui,sans-serif;border-radius:22px;padding:5px 6px 5px 12px;box-shadow:0 4px 16px rgba(0,0,0,.35)';
  d.innerHTML='<a href="'+HOME+'" style="color:#fff;text-decoration:none" title="Volver al Portal de Soporte">🏠 Portal</a>'+
    '<span style="opacity:.6;font-weight:500;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(me.email||'')+'</span>'+
    '<button id="portal-out" style="background:rgba(255,255,255,.16);border:0;color:#fff;border-radius:16px;padding:4px 10px;cursor:pointer;font:600 11px Inter,system-ui,sans-serif">Salir</button>';
  document.body.appendChild(d);
  d.querySelector('#portal-out').onclick=async()=>{await signOut();location.replace(HOME);};
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

window.PortalAuth={CFG,APPS,HOME,signIn,signUp,signOut,recover,updatePassword,consumeHash,
  session:loadSession,token,rest,rpc,getProfile,guard,patchFetch,mountBar,esc,
  appsFor:role=>APPS.filter(a=>a.roles.indexOf(role)>=0)};
})();
