function youtubeId(s){var m=String(s).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtube\.com\/v\/)([\w-]{11})|^([\w-]{11})$/);return m?m[1]||m[2]:null}
function vimeoId(s){if(youtubeId(s))return null;var m=String(s).match(/(\d{5,})/);return /vimeo|^\d+$/.test(s)&&m?m[1]:null}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}

var SOUND_ICON='<span class="snd" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/><path class="off" d="M16 9l5 6M21 9l-5 6"/></svg></span>';

/* ---------- one-sound-at-a-time manager ---------- */
var Sound={cur:null,
  toggle:function(p){
    if(this.cur===p){ p.mute(); this.cur=null; return; }
    if(this.cur) this.cur.mute();
    this.cur=p; p.unmute();
  }
};
window.Sound=Sound;

/* ---------- cards ---------- */
function card(v,i){
  var yt=youtubeId(v.source),vm=vimeoId(v.source),inner,kind;
  if(yt){
    kind='yt';
    inner=`<img class="poster" src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" data-max="https://i.ytimg.com/vi/${yt}/maxresdefault.jpg" alt="" loading="lazy"><div class="ytmount" data-yt="${yt}"></div>`;
  }else if(vm){
    kind='vimeo';
    inner=`<iframe data-src="https://player.vimeo.com/video/${vm}?background=1&muted=1&loop=1" allow="autoplay; fullscreen; picture-in-picture"></iframe>`;
  }else{
    kind='mp4';
    inner=`<video muted loop playsinline preload="metadata" src="${v.source}" ${v.poster?`poster="${v.poster}"`:''}></video>`;
  }
  return `<div class="v ${v.vertical?'vert':''}" data-kind="${kind}"><div class="frame" role="button" tabindex="0" aria-label="Toggle sound: ${esc(v.title)}">${inner}<div class="hit"></div>${kind!=='vimeo'?SOUND_ICON:''}</div><p>${v.title}</p></div>`;
}

/* ---------- YouTube IFrame API ---------- */
var ytReady=null;
function loadYT(){
  if(ytReady) return ytReady;
  ytReady=new Promise(function(res){
    if(window.YT&&YT.Player) return res();
    var prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=function(){ if(prev) prev(); res(); };
    var s=document.createElement('script'); s.src='https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  });
  return ytReady;
}

function setupCard(el,io){
  var frame=el.querySelector('.frame'),kind=el.dataset.kind,ctl={inView:false};
  function setOn(on){ el.classList.toggle('sound',on); }
  if(kind==='mp4'){
    var vid=frame.querySelector('video');
    ctl.play=function(){ vid.play().catch(function(){}); };
    ctl.pause=function(){ vid.pause(); };
    ctl.mute=function(){ vid.muted=true; setOn(false); };
    ctl.unmute=function(){ vid.muted=false; setOn(true); vid.play().catch(function(){}); };
    ctl.isMuted=function(){ return vid.muted; };
  }else if(kind==='yt'){
    var mount=frame.querySelector('.ytmount'),id=mount.dataset.yt,player=null,ready=false,wantSound=false;
    var img=frame.querySelector('img.poster');
    var t=new Image(); t.onload=function(){ if(t.naturalWidth>=480) img.src=img.dataset.max; }; t.src=img.dataset.max;
    function create(){
      if(player) return;
      player='pending';
      loadYT().then(function(){
        player=new YT.Player(mount,{videoId:id,host:'https://www.youtube-nocookie.com',
          playerVars:{autoplay:1,mute:1,playsinline:1,controls:0,rel:0,loop:1,playlist:id,disablekb:1,fs:0,iv_load_policy:3,modestbranding:1,cc_load_policy:0,enablejsapi:1,origin:location.origin},
          events:{
            onReady:function(e){ ready=true; e.target.mute(); if(wantSound) e.target.unMute(); if(ctl.inView) e.target.playVideo(); else e.target.pauseVideo(); },
            onStateChange:function(e){ if(e.data===1) el.classList.add('live'); }
          }});
        el.ytPlayer=player;
      });
    }
    ctl.play=function(){ create(); if(ready) player.playVideo(); };
    ctl.pause=function(){ if(ready) player.pauseVideo(); };
    ctl.mute=function(){ wantSound=false; setOn(false); if(ready){ player.mute(); if(ctl.inView) player.playVideo(); } };
    ctl.unmute=function(){ wantSound=true; setOn(true); create(); if(ready){ player.unMute(); player.setVolume(100); player.playVideo();
      /* if the browser blocks sound (e.g. some mobile browsers), fall back to muted playback instead of freezing */
      setTimeout(function(){ if(wantSound&&ctl.inView&&player.getPlayerState()===2){ player.mute(); player.playVideo(); wantSound=false; setOn(false); if(Sound.cur===ctl) Sound.cur=null; } },700); } };
    ctl.isMuted=function(){ return ready?player.isMuted():!wantSound; };
  }else{
    var ifr=frame.querySelector('iframe');
    ctl.play=function(){ if(!ifr.src) ifr.src=ifr.dataset.src; };
    ctl.pause=function(){}; ctl.mute=function(){}; ctl.unmute=function(){}; ctl.isMuted=function(){return true};
  }
  el.ctl=ctl;
  if(kind!=='vimeo'){
    frame.addEventListener('click',function(){ Sound.toggle(ctl); });
    frame.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); Sound.toggle(ctl); }});
  }
  io.observe(el);
}


/* ---------- DP Work only: "Full Screen" label, top-left inside the video (appears on hover; no new tab) ---------- */
function fsElement(){ return document.fullscreenElement||document.webkitFullscreenElement||null; }
function addFullscreen(el){
  var frame=el.querySelector('.frame'),vid=frame.querySelector('video'),ctl=el.ctl;
  if(!vid||!ctl) return;
  var btn=document.createElement('button');
  btn.type='button'; btn.className='fs'; btn.setAttribute('aria-label','Full screen');
  btn.textContent='Full Screen';
  frame.appendChild(btn);
  function soundOn(){ /* same one-sound-at-a-time rule as clicking a video */
    if(Sound.cur&&Sound.cur!==ctl) Sound.cur.mute();
    ctl.unmute(); Sound.cur=ctl;
  }
  var entered=false;
  function onChange(){
    var f=fsElement();
    if(f&&(f===vid||f===frame)){ entered=true; soundOn(); }
    if(f&&f===frame){ /* phones: keep rotation free so turning the phone sideways fills the landscape screen */
      try{ if(screen.orientation&&screen.orientation.unlock) screen.orientation.unlock(); }catch(err){}
    }
    else if(entered&&!f){ entered=false; } /* exiting: leave sound as it is */
  }
  document.addEventListener('fullscreenchange',onChange);
  document.addEventListener('webkitfullscreenchange',onChange);
  /* iOS Safari native video fullscreen */
  vid.addEventListener('webkitbeginfullscreen',function(){ entered=true; soundOn(); });
  vid.addEventListener('webkitendfullscreen',function(){ entered=false; });
  function go(e){
    e.preventDefault(); e.stopPropagation();
    /* fullscreen the frame (holds the video + Return button) so custom buttons can show */
    var target=frame, req=null;
    if(frame.requestFullscreen) req='requestFullscreen';
    else if(frame.webkitRequestFullscreen) req='webkitRequestFullscreen';
    var ios=function(){ if(vid.webkitEnterFullscreen){ try{ vid.webkitEnterFullscreen(); }catch(err){} } };
    if(!req){ ios(); return; }
    try{ var p=target[req](); if(p&&p.catch) p.catch(ios); }catch(err){ ios(); }
  }
  btn.addEventListener('click',go);
  var ret=document.createElement('button');
  ret.type='button'; ret.className='fs ret'; ret.textContent='Return'; ret.setAttribute('aria-label','Return to DP Work');
  frame.appendChild(ret);
  ret.addEventListener('click',function(e){
    e.preventDefault(); e.stopPropagation();
    var ex=document.exitFullscreen||document.webkitExitFullscreen||document.webkitCancelFullScreen;
    if(ex&&fsElement()){ try{ var p=ex.call(document); if(p&&p.catch) p.catch(function(){}); }catch(err){} }
  });
  ret.addEventListener('keydown',function(e){ e.stopPropagation(); });
  btn.addEventListener('keydown',function(e){ e.stopPropagation(); });
}


/* ---------- Production Crew: clean thumbnail, iframe loads + plays only on click ---------- */
function cardCrew(v){
  var yt=youtubeId(v.source);
  if(!yt) return '';
  return `<div class="v"><div class="frame thumb" data-yt="${yt}" role="button" tabindex="0" aria-label="Play ${esc(v.title)}">
    <img class="poster" src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy" data-max="https://i.ytimg.com/vi/${yt}/maxresdefault.jpg">
  </div><p>${v.title}</p></div>`;
}
function bindCrewThumbs(root){
  root.querySelectorAll('.frame.thumb img[data-max]').forEach(function(img){
    var t=new Image(); t.onload=function(){ if(t.naturalWidth>=480) img.src=img.dataset.max; }; t.src=img.dataset.max;
  });
  root.querySelectorAll('.frame.thumb').forEach(function(frame){
    function play(){
      var id=frame.dataset.yt; if(!id||frame.dataset.playing) return;
      frame.dataset.playing='1';
      /* silence any page video that had sound */
      if(Sound.cur){ Sound.cur.mute(); Sound.cur=null; }
      frame.innerHTML=`<iframe src="https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    }
    frame.addEventListener('click',play);
    frame.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); play(); }});
  });
}
function sectionOf(v){ var s=v.section||'wsj'; return s==='home'?'wsj':s; }  /* "home" = old name for "wsj" */
function render(el,section){
  var list=VIDEOS.filter(function(v){return sectionOf(v)===section});
  /* DP Work keeps the exact order listed in videos.js; other pages list verticals first */
  if(section!=='dp') list=list.filter(function(v){return v.vertical}).concat(list.filter(function(v){return !v.vertical}));
  if(section==='crew'){
    el.className='grid grid-crew';
    el.innerHTML=list.map(cardCrew).join('');
    bindCrewThumbs(el);
    return;
  }
  el.className='grid';
  el.innerHTML=list.map(card).join('');
  var io=new IntersectionObserver(function(es){es.forEach(function(e){
    var c=e.target.ctl; c.inView=e.isIntersecting;
    if(e.isIntersecting) c.play(); else c.pause();
  })},{threshold:.25});
  el.querySelectorAll('.v').forEach(function(c){ setupCard(c,io); });
  if(section==='dp') el.querySelectorAll('.v').forEach(addFullscreen);
}

var PAGES=[['wsj-app','./','WSJ App'],['wsj','wsj.html','WSJ'],['crew','production-crew.html','Production Crew'],['dp','dp-work.html','DP Work']];
function siteNav(cur){
  return '<nav class="top">'+PAGES.map(function(p){return `<a href="${p[1]}" class="${cur===p[0]?'on':''}">${p[2]}</a>`}).join('')+'</nav>';
}
