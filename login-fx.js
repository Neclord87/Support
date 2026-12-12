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
  '@media(max-width:900px){.auth-wrap{align-items:flex-start!important;padding-top:0!important}.auth-grid{flex-direction:column;justify-content:flex-start;gap:0}#fx-emblem{flex:0 0 auto;width:100%;height:min(40dvh,340px);min-height:70px;align-items:center}#fx-emblem svg{width:100%;height:100%}}'+
  '@media(max-width:900px) and (max-height:480px){.auth-grid{flex-direction:row}#fx-emblem{min-height:0;height:100%}#fx-emblem svg{max-height:60vh}}'+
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
    'animation:fxdraw 3.8s cubic-bezier(.6,.05,.3,1) forwards;filter:drop-shadow(0 0 7px var(--acc)) drop-shadow(0 0 18px var(--acc))}'+
  '.fx-logo.b{animation-delay:.4s}'+
  '@keyframes fxdraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}'+
  '.fx-let{fill:#fff;fill-opacity:0;fill-rule:evenodd;stroke:#fff;stroke-width:5;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;'+
    'animation:fxwrite 1.3s ease-in-out forwards;filter:drop-shadow(0 0 5px var(--acc))}'+
  '@keyframes fxwrite{0%{stroke-dashoffset:1;fill-opacity:0;stroke-opacity:1}60%{stroke-dashoffset:0;fill-opacity:0;stroke-opacity:1}100%{stroke-dashoffset:0;fill-opacity:1;stroke-opacity:0}}'+
  '.fx-spark{fill:#fff;filter:drop-shadow(0 0 6px var(--acc)) drop-shadow(0 0 12px var(--acc))}'+
  '.fx-halo{animation:fxpulse 5.5s ease-in-out infinite}@keyframes fxpulse{0%,100%{opacity:.5}50%{opacity:1}}'+
  '@media (prefers-reduced-motion:reduce){.fx-ring,.fx-flow,.fx-tw,.fx-halo{animation:none!important}.fx-logo{animation:none!important;stroke-dashoffset:0}.fx-let{animation:none!important;fill-opacity:1;stroke-opacity:0}.fx-spark{display:none}}';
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
    var GL=["M0 538L0 644 109 644 111 644 115 643 116 640 116 637 116 626 116 623 113 621 56 621 54 621 53 619 53 604 56 602 113 602 116 600 116 598 116 595 116 584 116 582 115 580 114 580 57 580 55 579 53 577 53 563 54 561 56 560 112 560 115 560 116 558 116 556 116 553 116 542 116 540 115 538 112 538 2 538Z", "M144 641L145 643 146 644 148 644 151 644 193 644 196 643 198 640 197 606 198 603 200 602 253 602 264 600 276 594 280 592 284 588 287 585 290 579 291 573 291 567 290 560 288 556 282 549 274 544 265 540 252 538 147 538 145 538 144 540ZM198 556L200 555 201 555 222 555 227 555 230 557 234 560 236 563 237 566 238 573 236 578 232 582 226 585 200 585 199 584 198 583 197 581 198 578 197 559Z", "M312 540L311 541 311 641 313 643 315 644 318 644 420 644 423 644 426 643 428 640 428 625 427 623 424 621 368 621 365 620 364 618 365 615 364 606 365 604 368 602 424 602 427 600 428 598 428 583 426 580 425 580 368 580 365 578 364 576 365 573 364 564 365 562 367 560 424 560 426 560 428 557 428 541 426 538 424 538 314 538Z", "M456 539L455 542 455 640 457 643 459 644 462 644 564 644 567 644 569 644 571 642 572 641 572 624 571 622 568 621 512 621 509 620 509 618 509 543 509 543 509 540 508 538 506 538 458 538Z", "M596 552L592 560 591 569 593 573 597 579 602 584 624 594 651 608 653 610 654 615 653 618 649 621 646 621 636 621 630 620 616 617 600 612 596 609 592 609 591 610 591 611 591 614 591 628 592 631 593 632 608 638 622 641 639 644 660 644 677 641 691 638 699 634 704 629 707 623 708 619 708 615 707 609 704 604 697 598 687 593 649 573 646 570 645 569 645 566 648 562 652 560 666 561 681 564 693 568 704 573 706 573 708 571 708 552 706 550 701 547 690 543 677 540 660 538 644 538 626 540 609 543 602 546Z", "M720 641L720 643 722 644 726 644 768 644 771 644 772 642 776 635 780 626 782 624 784 623 833 623 835 624 837 626 843 641 845 643 848 644 851 644 894 644 896 644 897 642 896 640 888 626 881 614 840 548 839 545 836 540 832 538 784 538 781 539ZM808 564L809 564 810 566 822 594 825 598 826 603 826 604 825 606 793 606 792 606 790 604 790 603 795 593 795 591 797 587 802 576 803 574 804 570 806 566Z"];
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
        GL.map(function(d,i){return '<path class="fx-let" pathLength="1" style="animation-delay:'+(4.1+i*.42).toFixed(2)+'s" d="'+d+'"/>';}).join('')+
      '</g></svg>';
  }
})();
