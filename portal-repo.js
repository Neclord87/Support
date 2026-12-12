/* Repositorio de ficheros del portal (Documentación y Actualizaciones).
   Metadatos: tabla repo_items · Ficheros: bucket privado «repositorio» de Supabase Storage.
   Para cambiar de alojamiento solo hay que reescribir upload()/signedUrl()/removeFile() de este archivo. */
(function(){
var A=PortalAuth,U=PortalUI,R=PortalRoles,esc=U.esc,$=function(id){return document.getElementById(id);};
var BUCKET='repositorio',MAXB=50*1024*1024;            // 50 MB (límite del plan Free de Supabase; súbelo si pasas a Pro)
var fsize=function(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';};
var uuid=function(){return crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2);};
var ICON=function(n){var e=(n.split('.').pop()||'').toLowerCase();return /pdf/.test(e)?'📕':/docx?|odt|rtf|txt/.test(e)?'📄':/xlsx?|csv/.test(e)?'📊':/zip|rar|7z|gz|tar/.test(e)?'🗜️':/exe|msi|deb|bin|sh|run|apk/.test(e)?'⚙️':/png|jpe?g|gif|webp|svg/.test(e)?'🖼️':/mp4|mov|avi|mkv/.test(e)?'🎬':'📎';};

window.PortalRepo={init:async function(cfg){
  var me=await A.guard({roles:R.ALL});
  var canUp=R.canEdit(me),owner=R.isOwner(me),staff=R.isStaff(me),delMode=false,rows=[],models=[],sortby=cfg.group?'modelo':'fecha',editing=null;
  U.header({title:'GRUPO EPELSA',sub:cfg.sub,icon:cfg.icon,me:me,back:true});
  var mk=function(l){return '<option value="">'+l+'</option>';};

  /* ── ficheros (Supabase Storage) ── */
  function sbH(t,extra){return Object.assign({apikey:A.CFG.key,Authorization:'Bearer '+(t||A.CFG.key)},extra||{});}
  async function upload(path,file){
    var t=await A.token();
    var r=await fetch(A.CFG.url+'/storage/v1/object/'+BUCKET+'/'+path,{method:'POST',headers:sbH(t,{'Content-Type':file.type||'application/octet-stream','x-upsert':'false'}),body:file});
    if(!r.ok){var m='';try{m=(await r.json()).message;}catch(e){}throw new Error(m||('Error '+r.status+' al subir el archivo'));}
  }
  async function signedUrl(path,name){
    var t=await A.token();
    var r=await fetch(A.CFG.url+'/storage/v1/object/sign/'+BUCKET+'/'+path,{method:'POST',headers:sbH(t,{'Content-Type':'application/json'}),body:JSON.stringify({expiresIn:120})});
    var j=await r.json();if(!r.ok||!j.signedURL)throw new Error(j.message||'No se pudo generar el enlace');
    return A.CFG.url+'/storage/v1'+j.signedURL+'&download='+encodeURIComponent(name);
  }
  async function removeFile(path){
    var t=await A.token();
    var r=await fetch(A.CFG.url+'/storage/v1/object/'+BUCKET+'/'+path,{method:'DELETE',headers:sbH(t)});
    if(!r.ok){var m='';try{m=(await r.json()).message;}catch(e){}throw new Error(m||('Error '+r.status+' al borrar el archivo'));}
  }

  /* ── página ── */
  document.querySelector('main').innerHTML=
   '<div class="card" style="padding:18px">'+
   '<div style="background:#fef9c3;border:1px solid #fde047;color:#713f12;border-radius:10px;padding:9px 13px;font-size:13px;margin-bottom:14px">🚧 <b>Sección en construcción.</b> '+esc(cfg.aviso)+'</div>'+
   '<div class="toolbar">'+(canUp?'<button class="btn pri" id="r-up">⬆ '+esc(cfg.subir)+'</button>':'')+
   '<select id="r-fm" class="btn sm"></select><select id="r-fc" class="btn sm"></select>'+
   '<select id="r-sort" class="btn sm"><option value="modelo">Ordenar: Modelo (agrupado)</option><option value="fecha">Ordenar: Fecha (recientes)</option><option value="titulo">Ordenar: Título</option><option value="categoria">Ordenar: Categoría</option></select>'+
   '<input id="r-q" class="grow" placeholder="Buscar por título, modelo, versión…"><button class="btn sm" id="r-rel">↻ Actualizar</button>'+
   (owner?'<button class="btn sm" id="r-edit" title="Solo el administrador principal">✏️ Modo edición</button>':'')+'</div>'+
   '<div style="overflow-x:auto"><table class="t"><thead><tr id="r-thr"></tr></thead><tbody id="r-tb"></tbody></table></div><div id="r-empty" class="empty" style="display:none"></div></div>'+
   '<div class="ov" id="r-ov"><div class="mb"><h2 id="r-h"></h2><form id="r-f" class="fgrid">'+
   '<div class="fg full"><label>Título *</label><input id="f-t" required minlength="3" maxlength="200"></div>'+
   '<div class="fg"><label>Categoría *</label><select id="f-c" required><option value="">— Elige —</option>'+cfg.cats.map(function(c){return '<option>'+esc(c)+'</option>';}).join('')+'</select></div>'+
   '<div class="fg"><label>Modelo'+(cfg.needModelo?' *':'')+'</label><select id="f-m"></select><input id="f-m2" maxlength="120" placeholder="Escribe el modelo" style="display:none;margin-top:6px"></div>'+
   '<div class="fg"><label>Versión'+(cfg.needVersion?' *':'')+'</label><input id="f-v" maxlength="60" placeholder="'+esc(cfg.verEj)+'"'+(cfg.needVersion?' required':'')+'></div>'+
   '<div class="fg"><label>Idioma</label><input id="f-i" maxlength="30" list="r-idm" placeholder="Español"><datalist id="r-idm"><option>Español</option><option>English</option><option>Français</option><option>Português</option><option>Deutsch</option><option>Multiidioma</option></datalist></div>'+
   '<div class="fg"><label>Fecha del documento</label><input type="date" id="f-f"></div>'+
   '<div class="fg full"><label>Descripción / notas</label><textarea id="f-d" maxlength="2000" style="min-height:70px"></textarea></div>'+
   '<div class="fg full" id="f-filew"><label>Archivo * <span style="text-transform:none;font-weight:400">(máx. '+fsize(MAXB)+')</span></label><input type="file" id="f-file"></div>'+
   '<label class="full" style="display:flex;gap:7px;align-items:center;font-size:13px"><input type="checkbox" id="f-p"> 🔒 Solo personal de Soporte (los distribuidores no lo ven)</label>'+
   '<div class="full" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" onclick="PortalUI.closeOv(\'r-ov\')">Cancelar</button><button class="btn pri" id="f-ok">Guardar</button></div></form></div></div>';

  function fill(){
    var ms=models.slice();rows.forEach(function(r){if(r.modelo&&ms.indexOf(r.modelo)<0)ms.push(r.modelo);});ms.sort(function(a,b){return a.localeCompare(b,'es');});
    var fm=$('r-fm').value,fc=$('r-fc').value;
    $('r-fm').innerHTML=mk('Todos los modelos')+'<option value="__gen">Generales (sin modelo)</option>'+ms.map(function(m){return '<option>'+esc(m)+'</option>';}).join('');$('r-fm').value=fm;
    $('r-fc').innerHTML=mk('Todas las categorías')+cfg.cats.map(function(c){return '<option>'+esc(c)+'</option>';}).join('');$('r-fc').value=fc;
    $('f-m').innerHTML='<option value="">'+(cfg.needModelo?'— Elige el modelo —':'General (todos los modelos)')+'</option>'+ms.map(function(m){return '<option>'+esc(m)+'</option>';}).join('')+'<option value="__otro">Otro (escribir a mano)…</option>';
  }
  function render(){
    var q=$('r-q').value.trim().toLowerCase(),fm=$('r-fm').value,fc=$('r-fc').value;
    var list=rows.filter(function(r){return(!fm||(fm==='__gen'?!r.modelo:r.modelo===fm))&&(!fc||r.categoria===fc)&&(!q||[r.titulo,r.descripcion,r.modelo,r.version,r.categoria,r.nombre,r.idioma].some(function(v){return String(v||'').toLowerCase().indexOf(q)>=0;}));});
    var cmpF=function(a,b){return String(b.fecha).localeCompare(String(a.fecha))||b.id-a.id;};
    if(sortby==='titulo')list.sort(function(a,b){return a.titulo.localeCompare(b.titulo,'es');});
    else if(sortby==='categoria')list.sort(function(a,b){return String(a.categoria||'').localeCompare(String(b.categoria||''),'es')||cmpF(a,b);});
    else if(sortby==='modelo')list.sort(function(a,b){return String(a.modelo||'~').localeCompare(String(b.modelo||'~'),'es')||cmpF(a,b);});
    else list.sort(cmpF);
    var cols=7+(canUp||delMode?1:0);
    $('r-thr').innerHTML='<th>Título</th><th>Categoría</th><th>Modelo</th><th>Versión</th><th>Fecha</th><th>Tamaño</th><th></th>'+(canUp||delMode?'<th></th>':'');
    var html='',last=null;
    list.forEach(function(r){
      if(sortby==='modelo'&&(r.modelo||'')!==last){last=r.modelo||'';var n=list.filter(function(x){return(x.modelo||'')===last;}).length;
        html+='<tr class="grp"><td colspan="'+cols+'" style="background:var(--surf);font-weight:700;font-size:12px">'+(last?'📦 '+esc(last):'🌐 Generales (todos los modelos)')+' <span class="muted">'+n+'</span></td></tr>';}
      html+='<tr><td><b>'+ICON(r.nombre)+' '+esc(r.titulo)+'</b>'+(r.solo_personal?' <span class="badge b-amb" title="Los distribuidores no lo ven">🔒 Personal</span>':'')+
        (r.descripcion?'<div class="muted" style="font-size:12px;max-width:520px">'+esc(r.descripcion).replace(/\n/g,'<br>')+'</div>':'')+'<div class="muted" style="font-size:11px">'+esc(r.nombre)+(r.idioma?' · '+esc(r.idioma):'')+'</div></td>'+
        '<td><span class="badge b-blue">'+esc(r.categoria||'—')+'</span></td><td>'+esc(r.modelo||'General')+'</td><td class="mono">'+esc(r.version||'—')+'</td><td>'+U.fmtDate(r.fecha)+'</td><td class="muted">'+fsize(r.size)+'</td>'+
        '<td><button class="btn sm pri" data-dl="'+r.id+'">⬇ Descargar</button></td>'+
        (canUp||delMode?'<td style="white-space:nowrap">'+(canUp?'<button class="btn sm" data-ed="'+r.id+'" title="Editar ficha">✏️</button> ':'')+(delMode?'<button class="btn sm bad" data-rm="'+r.id+'" title="Eliminar">🗑</button>':'')+'</td>':'')+'</tr>';
    });
    $('r-tb').innerHTML=html;
    var e=$('r-empty');e.style.display=list.length?'none':'';
    e.textContent=rows.length?'Nada coincide con los filtros.':cfg.vacio;
  }
  async function load(){
    try{rows=await A.rest('repo_items?seccion=eq.'+cfg.seccion+'&select=*&order=fecha.desc')||[];}catch(e){U.toast('No se pudo cargar: '+e.message+' (¿has ejecutado supabase_repositorio.sql?)','err');rows=[];}
    fill();render();
  }
  function openForm(r){
    editing=r||null;$('r-h').textContent=r?'✏️ Editar ficha':'⬆ '+cfg.subir;$('r-f').reset();
    $('f-filew').style.display=r?'none':'';$('f-m2').style.display='none';
    $('f-f').value=(r?r.fecha:new Date().toISOString().slice(0,10));
    if(r){$('f-t').value=r.titulo;$('f-c').value=r.categoria||'';$('f-v').value=r.version||'';$('f-i').value=r.idioma||'';$('f-d').value=r.descripcion||'';$('f-p').checked=!!r.solo_personal;
      if(r.modelo&&![].some.call($('f-m').options,function(o){return o.value===r.modelo;})){$('f-m').value='__otro';$('f-m2').style.display='';$('f-m2').value=r.modelo;}else $('f-m').value=r.modelo||'';}
    U.openOv('r-ov');
  }
  $('f-m').onchange=function(){$('f-m2').style.display=$('f-m').value==='__otro'?'':'none';};
  $('r-f').onsubmit=async function(e){
    e.preventDefault();var b=$('f-ok');b.disabled=true;
    try{
      var modelo=($('f-m').value==='__otro'?$('f-m2').value.trim():$('f-m').value)||null;
      if(cfg.needModelo&&!modelo)throw new Error('Elige el modelo');
      var body={titulo:$('f-t').value.trim(),categoria:$('f-c').value||null,modelo:modelo,version:$('f-v').value.trim()||null,idioma:$('f-i').value.trim()||null,
        fecha:$('f-f').value||new Date().toISOString().slice(0,10),descripcion:$('f-d').value.trim()||null,solo_personal:$('f-p').checked};
      if(editing){await A.rest('repo_items?id=eq.'+editing.id,{method:'PATCH',body:body});R.log(cfg.seccion,'editar',{titulo:body.titulo});}
      else{
        var f=$('f-file').files[0];if(!f)throw new Error('Elige el archivo a subir');
        if(f.size>MAXB)throw new Error('El archivo supera '+fsize(MAXB)+' (límite actual de almacenamiento)');
        var safe=f.name.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').slice(-90);
        var path=cfg.seccion+'/'+uuid()+'-'+safe;
        U.toast('Subiendo '+f.name+'… ('+fsize(f.size)+')');
        await upload(path,f);
        try{await A.rest('repo_items',{method:'POST',body:Object.assign(body,{seccion:cfg.seccion,nombre:f.name.slice(0,200),mime:(f.type||'').slice(0,150)||null,size:f.size,path:path})});}
        catch(err){throw new Error('El archivo se subió pero no se pudo registrar: '+err.message);}
        R.log(cfg.seccion,'subir',{titulo:body.titulo,archivo:f.name,version:body.version,modelo:body.modelo});
      }
      U.closeOv('r-ov');await load();U.toast(editing?'Ficha actualizada':'Archivo subido','ok');
    }catch(err){U.toast(err.message,'err');}finally{b.disabled=false;}
  };
  async function del(r){
    if(!owner)return;
    if(!confirm('¿Eliminar DEFINITIVAMENTE «'+r.titulo+'» ('+r.nombre+')?\nSe borrará el archivo del repositorio. No se puede deshacer.'))return;
    try{await removeFile(r.path);
      var res=await A.rest('repo_items?id=eq.'+r.id,{method:'DELETE',prefer:'return=representation'});
      if(!res||!res.length)throw new Error('No se pudo eliminar la ficha');
      R.log(cfg.seccion,'eliminar',{titulo:r.titulo,archivo:r.nombre});await load();U.toast('Eliminado','ok');}
    catch(e){U.toast(e.message,'err');}
  }
  document.addEventListener('click',async function(e){
    var d=e.target.closest('[data-dl]');
    if(d){var r=rows.find(function(x){return String(x.id)===d.dataset.dl;});if(!r)return;
      try{var u=await signedUrl(r.path,r.nombre);window.open(u,'_blank','noopener');}catch(err){U.toast(err.message,'err');}return;}
    var ed=e.target.closest('[data-ed]');if(ed){openForm(rows.find(function(x){return String(x.id)===ed.dataset.ed;}));return;}
    var rm=e.target.closest('[data-rm]');if(rm){del(rows.find(function(x){return String(x.id)===rm.dataset.rm;}));}
  });
  if($('r-up'))$('r-up').onclick=function(){openForm(null);};
  if($('r-edit'))$('r-edit').onclick=function(){delMode=!delMode;$('r-edit').classList.toggle('pri',delMode);$('r-edit').textContent=delMode?'✏️ Salir del modo edición':'✏️ Modo edición';render();};
  $('r-sort').value=sortby;$('r-sort').onchange=function(){sortby=$('r-sort').value;render();};
  ['r-fm','r-fc'].forEach(function(i){$(i).onchange=render;});$('r-q').oninput=render;
  $('r-rel').onclick=async function(){await load();U.toast('Actualizado');};
  try{var m=await A.rpc('catalogo_modelos');models=(Array.isArray(m)?m:[]).map(function(x){return String(x||'').trim();}).filter(Boolean);}catch(e){}
  await load();
}};
})();
