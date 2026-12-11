/* Fondo tecnológico + emblema animado (contorno del logo de Epelsa) para la pantalla de acceso.
   Sin dependencias. Usa los colores del tema activo (variables --acc / --hd*). */
(function(){
  var bg=document.getElementById('fx-bg'), em=document.getElementById('fx-emblem');
  if(!bg&&!em)return;

  /* ── CSS ─────────────────────────────────────────────── */
  var css=
  '.auth-wrap{position:relative;overflow:hidden}'+
  '#fx-bg{position:absolute;inset:0;z-index:0;pointer-events:none}'+
  '#fx-bg svg{width:100%;height:100%;display:block}'+
  '.auth-grid{position:relative;z-index:1;width:100%;max-width:1060px;display:flex;align-items:center;justify-content:center;gap:clamp(10px,4vw,60px)}'+
  '#fx-emblem{flex:1 1 0;min-width:0;display:flex;justify-content:center;pointer-events:none}'+
  '#fx-emblem svg{width:min(100%,520px);height:auto;display:block;overflow:visible}'+
  '.auth-grid .auth-card{flex:0 0 auto;box-shadow:0 24px 70px rgba(0,0,0,.38)}'+
  '@media(max-width:900px){.auth-grid{flex-direction:column}#fx-emblem{flex:none}#fx-emblem svg{width:min(70vw,260px)}}'+
  '@media(max-width:900px) and (max-height:760px){#fx-emblem{display:none}}'+
  /* tapiz */
  '.fx-grid{opacity:.06}.fx-tr{fill:none;stroke:#fff;stroke-width:1.2;opacity:.10;stroke-linejoin:round}'+
  '.fx-nd{fill:var(--acc);opacity:.45}.fx-big{fill:none;stroke:#fff;opacity:.07}'+
  '.fx-flow{fill:none;stroke:var(--acc);stroke-width:1.6;opacity:.55;stroke-dasharray:70 900;stroke-linecap:round;animation:fxflow 9s linear infinite}'+
  '@keyframes fxflow{from{stroke-dashoffset:970}to{stroke-dashoffset:0}}'+
  '.fx-tw{animation:fxtw 4s ease-in-out infinite}@keyframes fxtw{0%,100%{opacity:.15}50%{opacity:.7}}'+
  /* emblema */
  '.fx-ring{transform-origin:300px 300px;fill:none;stroke-linecap:round}'+
  '.fx-r1{stroke:#fff;opacity:.55;animation:fxrot 60s linear infinite}'+
  '.fx-r2{stroke:var(--acc);opacity:.7;animation:fxrot 38s linear infinite reverse}'+
  '.fx-r3{stroke:#fff;opacity:.28;animation:fxrot 90s linear infinite}'+
  '.fx-r4{stroke:#fff;opacity:.4;animation:fxrot 120s linear infinite reverse}'+
  '.fx-r5{stroke:var(--acc);opacity:.8;animation:fxrot 24s linear infinite}'+
  '@keyframes fxrot{to{transform:rotate(360deg)}}'+
  '.fx-logo{fill:none;stroke:#fff;stroke-width:28;stroke-linecap:butt;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;'+
    'animation:fxdraw 11s cubic-bezier(.6,.05,.3,1) infinite;filter:drop-shadow(0 0 7px var(--acc)) drop-shadow(0 0 18px var(--acc))}'+
  '.fx-logo.b{animation-delay:.5s}'+
  '@keyframes fxdraw{0%{stroke-dashoffset:1;opacity:1}38%{stroke-dashoffset:0;opacity:1}85%{stroke-dashoffset:0;opacity:1}94%{stroke-dashoffset:0;opacity:0}95%{stroke-dashoffset:1;opacity:0}100%{stroke-dashoffset:1;opacity:1}}'+
  '.fx-spark{fill:#fff;filter:drop-shadow(0 0 6px var(--acc)) drop-shadow(0 0 12px var(--acc))}'+
  '.fx-halo{animation:fxpulse 5.5s ease-in-out infinite}@keyframes fxpulse{0%,100%{opacity:.5}50%{opacity:1}}'+
  '@media (prefers-reduced-motion:reduce){.fx-ring,.fx-flow,.fx-tw,.fx-halo{animation:none!important}.fx-logo{animation:none!important;stroke-dashoffset:0}.fx-spark{display:none}}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  /* ── Tapiz de fondo ──────────────────────────────────── */
  if(bg){
    var W=1600,H=900,seed=7;
    function rnd(){seed=(seed*16807)%2147483647;return (seed-1)/2147483646;}
    var s='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
      '<defs><pattern id="fxg" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#fff" stroke-width="1"/></pattern>'+
      '<radialGradient id="fxv" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".38"/></radialGradient>'+
      '<radialGradient id="fxl" cx="32%" cy="50%" r="45%"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="'+W+'" height="'+H+'" fill="url(#fxg)" class="fx-grid"/>'+
      '<rect width="'+W+'" height="'+H+'" fill="url(#fxl)"/>';
    /* grandes arcos suaves (como el tapiz de la referencia) */
    [[1250,470,560],[1250,470,700],[1250,470,860]].forEach(function(a){s+='<circle class="fx-big" cx="'+a[0]+'" cy="'+a[1]+'" r="'+a[2]+'" stroke-width="1.5"/>';});
    /* pistas de circuito: paseo aleatorio por rejilla con tramos rectos y diagonales a 45º */
    var G=64,paths=[];
    for(var i=0;i<16;i++){
      var x=Math.round(rnd()*W/G)*G,y=Math.round(rnd()*H/G)*G,d='M'+x+' '+y,steps=4+Math.floor(rnd()*4);
      for(var k=0;k<steps;k++){
        var dir=Math.floor(rnd()*4),len=(1+Math.floor(rnd()*3))*G;
        if(dir===0)x+=len;else if(dir===1)y+=len*(rnd()<.5?1:-1);else if(dir===2)x-=len;
        else if(rnd()<.35){var dd=G*.75;x+=dd;y+=dd*(rnd()<.5?1:-1);}
        x=Math.max(0,Math.min(W,x));y=Math.max(0,Math.min(H,y));d+=' L'+x+' '+y;
      }
      paths.push(d);s+='<path class="fx-tr" d="'+d+'"/><circle class="fx-nd" cx="'+x+'" cy="'+y+'" r="3.2"/>';
    }
    /* destellos de datos recorriendo algunas pistas */
    [1,5,9,13].forEach(function(n,i){s+='<path class="fx-flow" pathLength="1000" d="'+paths[n]+'" style="animation-delay:'+(-i*2.3)+'s;animation-duration:'+(8+i*1.5)+'s"/>';});
    /* puntos que titilan */
    for(var j=0;j<26;j++){s+='<circle class="fx-tw" cx="'+Math.round(rnd()*W)+'" cy="'+Math.round(rnd()*H)+'" r="1.6" fill="#fff" style="animation-delay:'+(-rnd()*4).toFixed(2)+'s"/>';}
    s+='<rect width="'+W+'" height="'+H+'" fill="url(#fxv)"/></svg>';
    bg.innerHTML=s;
  }

  /* ── Emblema: contorno del logo que se dibuja + anillos ─ */
  if(em){
    /* Contorno de la "pesa" del logo (sin el texto), en coordenadas 900×900 del logo original */
    var top='M118 490V428Q118 398 150 398H360C392 398 406 372 404 344C402 312 372 300 352 290C312 272 304 240 306 215C308 170 350 150 400 140Q450 130 500 140C550 150 592 170 594 215C596 240 588 272 548 290C528 300 498 312 496 344C494 372 508 398 540 398H750Q782 398 782 428V490';
    var bot='M118 700V738Q118 756 136 756H764Q782 756 782 738V700';
    var sc=.36,tx=300-450*sc,ty=300-449*sc;
    em.innerHTML='<svg viewBox="0 0 600 600" aria-hidden="true">'+
      '<defs><radialGradient id="fxh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="var(--acc)" stop-opacity=".35"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></radialGradient></defs>'+
      '<circle class="fx-halo" cx="300" cy="300" r="170" fill="url(#fxh)"/>'+
      /* anillos (inspirados en la referencia) */
      '<circle class="fx-ring fx-r1" cx="300" cy="300" r="146" stroke-width="2.2" stroke-dasharray="7 11"/>'+
      '<g class="fx-ring fx-r2"><path d="M300 138A162 162 0 0 1 462 300" stroke-width="5"/><path d="M300 127A173 173 0 0 1 473 300" stroke-width="2"/></g>'+
      '<g class="fx-ring fx-r3"><path d="M300 76A224 224 0 0 1 524 300" stroke-width="1.6"/><path d="M76 300A224 224 0 0 1 150 135" stroke-width="1.6"/></g>'+
      '<g class="fx-ring fx-r4"><path d="M300 524A224 224 0 0 0 524 300" stroke-width="1.2" opacity=".6"/><path d="M164 470A262 262 0 0 1 60 300" stroke-width="1.2"/></g>'+
      '<g class="fx-ring fx-r5" stroke-width="3.2"><path d="M300 58V42"/><path d="M542 300H558"/><path d="M300 542V558"/><path d="M42 300H58"/><path d="M471 129l11-11" opacity=".6"/><path d="M129 471l-11 11" opacity=".6"/></g>'+
      '<g transform="translate('+tx+' '+ty+') scale('+sc+')">'+
        '<path class="fx-logo" pathLength="1" d="'+top+'"/>'+
        '<path class="fx-logo b" pathLength="1" d="'+bot+'"/>'+
      '</g></svg>';
  }
})();
