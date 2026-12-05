/* ==========================================================================
   밥값 트레이더 공통 스크립트 — "고밀도 데스크"
   index.html · reports.html · bottom.html 이 함께 쓴다.
   - 자료 읽기: 같은 폴더 우선 → 실패하면 공개 저장소 원본(raw)
   - 맨 위 세 줄(명령줄, 기능키 줄, 알림 줄)과 메뉴 서랍
   - 데이터 상태 판정: 정상 / 지연 / 데이터 멈춤 / 봇 멈춤 / 의도적 중단 / 불러오는 중 / 오류
   - BTC 바닥 스냅샷 읽기와 그리기 (BTC 바닥 화면, 대시보드 요약이 함께 씀)
   원칙: 라이브러리 0, 시각은 전부 JST, 색은 단독 채널이 아님(부호·도형·글자 병기),
        자료에서 온 문자열은 전부 esc() 를 거쳐 넣는다.
   ========================================================================== */
(function(){
"use strict";
var D=window.Desk={};

/* ---------- 자료 주소 ---------- */
var RAW="https://raw.githubusercontent.com/Cctamin/mtf-dash-data/main/";
D.RAW=RAW;
/* 프리뷰 훅 — scripts/build_dashboard_preview.py 가 __PREVIEW_DATA__ 를 주입하면 네트워크를 타지 않는다. */
var PREVIEW=(typeof window.__PREVIEW_DATA__==='object'&&window.__PREVIEW_DATA__)?window.__PREVIEW_DATA__:null;
var PREVIEW_NOW=window.__PREVIEW_NOW__||null;
D.PREVIEW=PREVIEW;
D.now=function(){return PREVIEW_NOW?new Date(PREVIEW_NOW):new Date();};

function bust(u){return u+(u.indexOf('?')>=0?'&':'?')+'_='+Date.now();}
D.fetchJSON=function(u){
  return fetch(bust(u)).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});
};
D.fetchText=function(u){
  return fetch(bust(u)).then(function(r){return r.ok?r.text():null;}).catch(function(){return null;});
};
D.loadJSON=function(rel){
  if(PREVIEW)return Promise.resolve(PREVIEW[rel]!==undefined?PREVIEW[rel]:null);
  return D.fetchJSON(rel).then(function(j){return j||D.fetchJSON(RAW+rel);});
};

/* ---------- 포맷터 / 유틸 ---------- */
var ESC_MAP={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return ESC_MAP[c];});}
function pad2(n){return (n<10?"0":"")+n;}
function fin(v){return v!=null&&v!==''&&isFinite(Number(v));}
function num(v,dp){dp=dp==null?2:dp;if(!fin(v))return '—';return Number(v).toLocaleString('en-US',{minimumFractionDigits:dp,maximumFractionDigits:dp});}
function usd(v,dp){dp=dp==null?2:dp;if(!fin(v))return '—';return (Number(v)<0?"−":"")+"$"+num(Math.abs(Number(v)),dp);}
/* 손익은 언제나 명시적 부호를 단다. 음수는 − (U+2212) */
function sUsd(v,dp){dp=dp==null?2:dp;if(!fin(v))return '—';return (Number(v)>=0?"+":"−")+"$"+num(Math.abs(Number(v)),dp);}
function sPct(v,dp){dp=dp==null?2:dp;if(!fin(v))return '—';return (Number(v)>=0?"+":"−")+num(Math.abs(Number(v)),dp)+"%";}
function sNum(v,dp){dp=dp==null?2:dp;if(!fin(v))return '—';return (Number(v)>=0?"+":"−")+num(Math.abs(Number(v)),dp);}
function signCls(v){return Number(v)>0?'up':(Number(v)<0?'down':'flat');}
function clamp(v,a,b){return v<a?a:(v>b?b:v);}
function pdate(s){if(s==null)return null;var d=new Date(typeof s==='number'?s:Date.parse(s));return isNaN(d.getTime())?null:d;}
/* JST(Asia/Tokyo, DST 없음 = UTC+9) — 내부는 UTC, 표시만 환산 */
function jst(d){return new Date(d.getTime()+9*3600000);}
function jHM(d){var x=jst(d);return pad2(x.getUTCHours())+":"+pad2(x.getUTCMinutes());}
function jMD(d){var x=jst(d);return (x.getUTCMonth()+1)+"/"+x.getUTCDate();}
function jMDHM(d){return jMD(d)+" "+jHM(d);}
function jYMD(d){var x=jst(d);return x.getUTCFullYear()+"-"+pad2(x.getUTCMonth()+1)+"-"+pad2(x.getUTCDate());}
/* 나이: 방금 / N분 / N시간 N분 / N일 */
function durKo(ms){
  var m=Math.floor(ms/60000);
  if(m<1)return "방금";
  if(m<60)return m+"분";
  var h=Math.floor(m/60),r=m%60;
  if(h<24)return h+"시간"+(r?" "+r+"분":"");
  return Math.floor(h/24)+"일";
}
function relKo(ms){var s=durKo(ms);return s==="방금"?s:s+" 전";}
function trendKo(s){
  s=String(s||"").toLowerCase();
  if(s==="bullish"||s==="up")return{t:"상승",g:"▲",cls:"up",fill:"#2EE67A"};
  if(s==="bearish"||s==="down")return{t:"하락",g:"▼",cls:"down",fill:"#FF4B4B"};
  if(s==="neutral"||s==="flat"||s==="sideways")return{t:"중립",g:"●",cls:"flat",fill:"#3A3A3A"};
  return{t:"—",g:"·",cls:"flat",fill:"#1A1A1A"};
}
function $(id){return document.getElementById(id);}
/* DOM 제자리 패치 — 값이 같으면 건드리지 않는다(폴링해도 깜빡이지 않는다) */
function setTxt(id,v){var e=$(id);if(e&&e.textContent!==v)e.textContent=v;}
function setCls(id,v){var e=$(id);if(e&&e.className!==v)e.className=v;}
function setHTML(id,html,sig){
  var e=typeof id==='string'?$(id):id;if(!e)return;
  sig=sig==null?html:String(sig);
  if(e.__sig===sig)return;
  e.__sig=sig;e.innerHTML=html;
}
D.u={esc:esc,pad2:pad2,fin:fin,num:num,usd:usd,sUsd:sUsd,sPct:sPct,sNum:sNum,signCls:signCls,clamp:clamp,pdate:pdate,
  jst:jst,jHM:jHM,jMD:jMD,jMDHM:jMDHM,jYMD:jYMD,durKo:durKo,relKo:relKo,trendKo:trendKo,$:$,setTxt:setTxt,setCls:setCls,setHTML:setHTML};

/* 축 눈금 간격: 1·2·5 × 10^n */
D.niceStep=function(span,target){
  var raw=span/Math.max(1,target),p=Math.pow(10,Math.floor(Math.log(raw)/Math.LN10)),f=raw/p;
  return (f<=1?1:(f<=2?2:(f<=5?5:10)))*p;
};
/* 흐름선 (청록 1.2px) */
D.spark=function(pts,w,h){
  pts=(pts||[]).map(Number).filter(function(v){return isFinite(v);});
  if(pts.length<2)return '';
  var mn=Math.min.apply(null,pts),mx=Math.max.apply(null,pts),sp=(mx-mn)||1;
  var s=pts.map(function(v,i){
    return (2+(w-4)*i/(pts.length-1)).toFixed(1)+','+(h-2-(h-4)*(v-mn)/sp).toFixed(1);
  }).join(' ');
  return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" aria-hidden="true"><polyline points="'+s
    +'" fill="none" stroke="#5CC8FF" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
};

/* ==========================================================================
   상태
   ========================================================================== */
D.S=null;D.MACRO=null;D.REG=null;D.SNAP=null;D.MANIFEST=undefined;
D.stateTried=false;
var OK_MIN=75,LATE_MIN=135;   /* 봉 주기 60분 + 여유 15분 / 그 뒤 한 주기 더 */
D.OK_MIN=OK_MIN;D.LATE_MIN=LATE_MIN;
var HOOKS=[];
D.onData=function(fn){HOOKS.push(fn);};
function fire(kind){HOOKS.forEach(function(fn){try{fn(kind);}catch(e){if(window.console)console.error(e);}});}

/* 데이터 상태 판정. 킬스위치는 JSON 에 플래그가 있을 때만 켠다. */
D.health=function(){
  var now=D.now(),S=D.S,o={state:'loading',dRef:null,tRef:null,dAge:null,tAge:null,kill:null};
  if(!S){o.state=D.stateTried?'error':'loading';return o;}
  o.dRef=pdate(S.updated_at);o.tRef=pdate((S.health||{}).last_tick);
  if(o.dRef)o.dAge=(now-o.dRef)/60000;
  if(o.tRef)o.tAge=(now-o.tRef)/60000;
  var k=S.kill_switch!==undefined?S.kill_switch:(S.halted!==undefined?S.halted:null);
  if(k&&typeof k==='object')o.kill=(k.active||k.enabled||k.on)?String(k.reason||k.source||'manual'):null;
  else if(k===true)o.kill='manual';
  if(o.kill)o.state='kill';
  else if(o.dAge==null||o.dAge>LATE_MIN)o.state='stale';
  else if(o.tAge==null||o.tAge>LATE_MIN)o.state='botdown';
  else if(o.dAge>=OK_MIN||o.tAge>=OK_MIN)o.state='late';
  else o.state='ok';
  return o;
};
D.stateLabel={ok:'정상',late:'지연',stale:'데이터 멈춤',botdown:'봇 멈춤',kill:'의도적 중단',loading:'불러오는 중',error:'불러오지 못함'};
D.stateMark=function(st){
  var g=st==='kill'?'■':'●',c=st==='ok'?'up':((st==='late'||st==='kill')?'y':((st==='stale'||st==='botdown'||st==='error')?'down':'g'));
  return '<span class="'+c+'">'+g+' '+D.stateLabel[st]+'</span>';
};

/* 일봉 레짐의 마지막 연속 구간 */
D.regimeRun=function(){
  var days=(D.REG&&D.REG.days)||[];
  if(!days.length)return null;
  var r=days[days.length-1].r,n=0;
  for(var i=days.length-1;i>=0&&days[i].r===r;i--)n++;
  return{r:r,n:n,all:n===days.length};
};
D.gateKo=function(r){return r==='bullish'?'롱 허용':(r==='bearish'?'숏 허용':'진입 잠김');};

D.chg24=function(){
  var S=D.S;
  if(!S||!S.price_series||S.price_series.length<25)return null;
  var ps=S.price_series,last=Number(S.last_price);
  if(!isFinite(last))last=Number(ps[ps.length-1][4]);
  var base=Number(ps[ps.length-25][4]);
  if(!isFinite(base)||base<=0)return null;
  return{abs:last-base,pct:(last-base)/base*100};
};
D.metric=function(key){
  var m=(D.MACRO&&D.MACRO.metrics)||[];
  for(var i=0;i<m.length;i++)if(m[i].key===key)return m[i];
  return null;
};

/* ==========================================================================
   맨 위 세 줄
   ========================================================================== */
var SCREENS=[
  {id:'dash',k:'F1',t:'대시보드',href:'index.html'},
  {id:'reports',k:'F2',t:'분석 리포트',href:'reports.html'},
  {id:'bottom',k:'F3',t:'BTC 바닥',href:'bottom.html'}
];
D.PANELS=[
  {v:'pos',k:'6',t:'포지션'},{v:'trades',k:'0',t:'최근 매매'},{v:'dev',k:'9',t:'라이브 vs 백테스트'},
  {v:'market',k:'5',t:'시장 지표'},{v:'rules',k:'8',t:'규칙 / 헬스'},{v:'bottom',k:'B',t:'BTC 바닥 요약'},{v:'equity',k:'7',t:'자산 곡선'}
];
var OPT={screen:'dash',hint:''};

D.mount=function(opt){
  OPT=opt||OPT;
  var top=$('deskTop');if(!top)return;
  var fk=SCREENS.map(function(s){
    return '<a href="'+s.href+'"'+(s.id===OPT.screen?' class="on" aria-current="page"':'')+'><b>'+s.k+'</b>'+s.t+'</a>';
  }).join('');
  top.innerHTML=''
    +'<div class="cmd">'
    +'<button type="button" class="burger" id="cBurger" aria-label="메뉴 열기">☰</button>'
    +'<button type="button" class="brand" id="cBrand" data-tip="메뉴 열기 (M)"><b>밥값 트레이더</b></button>'
    +'<span class="sym" id="cSym">BTCUSDT Perp</span>'
    +'<span class="g mh" id="cLev">—</span>'
    +'<span class="px flat" id="cPx">—</span>'
    +'<span id="cChg" class="flat">—</span>'
    +'<span class="scroll">'
    +'<span><span class="g">일봉 레짐</span> <b id="cReg">—</b></span>'
    +'<span><span class="g">펀딩비/8h</span> <b id="cFund">—</b></span>'
    +'<span><span class="g">다음 봉 마감</span> <b class="y" id="cCd">—</b> <span class="mh" id="cCdT"></span></span>'
    +'<span class="hl hl-data" id="cHlData" data-tip="데이터 나이. 75분부터 지연, 135분부터 멈춤으로 표시"><span class="g">데이터</span> <b class="dot">●</b> <span id="cData">확인 중</span></span>'
    +'<span class="hl hl-bot" id="cHlBot" data-tip="봇이 마지막으로 돈 시각. 매시 정각 직후 한 번"><span class="g">봇 틱</span> <b class="dot">●</b> <span id="cTick">—</span></span>'
    +'<span class="mh"><span class="g">자산</span> <b id="cEq">—</b> <span id="cCum"></span></span>'
    +'</span>'
    +'<span class="env" id="cEnv" data-tip="테스트넷 계정. 실제 돈이 아님">TESTNET</span>'
    +'</div>'
    +'<nav class="fk" aria-label="화면">'+fk+'<span id="hint" data-default="'+esc(OPT.hint||'')+'">'+esc(OPT.hint||'')+'</span></nav>'
    +'<div id="pkHost"></div>'
    +'<div class="notice" id="notice" role="status" aria-live="polite"></div>';
  $('cBurger').addEventListener('click',D.toggleMenu);
  $('cBrand').addEventListener('click',D.toggleMenu);
  document.body.classList.add('data-loading');
};
D.setHint=function(t){
  var h=$('hint');if(!h)return;
  h.setAttribute('data-default',t||'');
  if(h.className!=='live')h.textContent=t||'';
};

D.renderShell=function(){
  var S=D.S,u=D.u;
  var last=S?Number(S.last_price):NaN,c=D.chg24();
  setTxt('cSym',(S&&S.symbol?String(S.symbol):'BTCUSDT')+' Perp');
  setTxt('cLev',S?((S.leverage||5)+'x 격리 '+(S.timeframe||'1h')):'—');
  setTxt('cPx',isFinite(last)?num(last,1):'—');
  setCls('cPx','px '+(c?signCls(c.pct):'flat'));
  setHTML('cChg',c?(esc(sPct(c.pct))+' <span class="mh">'+esc(sUsd(c.abs,1))+'</span> <span class="g">24h</span>'):'—');
  setCls('cChg',c?signCls(c.pct):'flat');

  var run=D.regimeRun(),tk=trendKo(run?run.r:(S?(S.signal||{}).regime_daily_trend:null));
  setTxt('cReg',tk.t==='—'?'—':(tk.g+' '+tk.t+(run?' '+run.n+'일'+(run.all?'+':''):'')));
  setCls('cReg',tk.cls);

  var f=D.metric('funding'),fv=f?String(f.value||'—'):'—';
  setTxt('cFund',fv);

  var perf=(S&&S.performance)||{};
  setTxt('cEq',fin(perf.current_equity)?usd(perf.current_equity):'—');
  setTxt('cCum',fin(perf.cumulative_return_pct)?sPct(perf.cumulative_return_pct):'');
  setCls('cCum',fin(perf.cumulative_return_pct)?signCls(perf.cumulative_return_pct):'');

  D.renderHealth();
};

D.renderCountdown=function(){
  var now=D.now().getTime();
  var next=Math.ceil((now+1)/3600000)*3600000,left=Math.max(0,next-now);
  var mm=Math.floor(left/60000),ss=Math.floor(left%60000/1000);
  D.cd=pad2(mm)+':'+pad2(ss);
  setTxt('cCd',D.cd);
  setTxt('cCdT','→ '+jHM(new Date(next))+' JST');
  setTxt('mCd',D.cd+' 뒤');
};

var STATES=['ok','late','stale','botdown','kill','loading','error'];
D.renderHealth=function(){
  var h=D.health(),now=D.now(),S=D.S,cl=document.body.classList;
  D.H=h;
  STATES.forEach(function(s){cl.toggle('data-'+s,s===h.state);});

  var dTxt,tTxt;
  if(h.state==='loading'){dTxt='확인 중';tTxt='—';}
  else if(h.state==='error'){dTxt='불러오지 못함';tTxt='—';}
  else{
    dTxt=h.dRef?(relKo(now-h.dRef)+((h.dAge<OK_MIN)?' '+jHM(h.dRef):'')):'—';
    tTxt=h.tRef?relKo(now-h.tRef):'—';
  }
  setTxt('cData',dTxt);setTxt('cTick',tTxt);
  var hd=$('cHlData'),hb=$('cHlBot');
  if(hd)hd.classList.toggle('is-late',h.state==='late'&&h.dAge!=null&&h.dAge>=OK_MIN);
  if(hb)hb.classList.toggle('is-late',h.state==='late'&&h.tAge!=null&&h.tAge>=OK_MIN);
  setTxt('cEnv','TESTNET'+(S&&S.mode?' '+String(S.mode):'')+(h.kill?' · 킬스위치 ON':''));

  /* 알림 줄: 무슨 일인지, 언제부터인지, 숫자를 믿어도 되는지를 한 줄로 */
  var n='';
  function at(d){return (now-d>20*3600000?jMDHM(d):jHM(d))+' JST';}
  if(h.state==='late'){
    if(h.dAge!=null&&h.dAge>=OK_MIN)n='<div class="n-warn"><b>데이터 지연</b> '+esc(durKo(now-h.dRef))+'째 새 값이 없음. 마지막 갱신 '+esc(at(h.dRef))+'. 아래 숫자는 그때 값.</div>';
    else n='<div class="n-warn"><b>봇 틱 지연</b> 봇 틱이 '+esc(durKo(now-h.tRef))+'째 없음. 가격 데이터는 들어오는 중.</div>';
  }else if(h.state==='stale'){
    n=h.dRef?('<div class="n-bad"><b>데이터 멈춤</b> '+esc(durKo(now-h.dRef))+'째 새 값이 없음 (노트북 잠자기 추정). 아래 숫자는 '+esc(at(h.dRef))+' 값이며 지금과 다를 수 있음.</div>')
      :'<div class="n-bad"><b>데이터 멈춤</b> 상태 파일에 갱신 시각이 없음. 아래 숫자가 언제 값인지 알 수 없음.</div>';
  }else if(h.state==='botdown'){
    n='<div class="n-bad"><b>봇 멈춤</b> '+(h.tRef?('봇 틱이 '+esc(durKo(now-h.tRef))+'째 없음.'):'봇 틱 시각이 없음.')+' 가격 데이터는 들어오지만 신호 판정과 주문은 멈춘 상태.</div>';
  }else if(h.state==='kill'){
    n='<div class="n-warn"><b>의도적 중단</b> 킬스위치 ON ('+esc(h.kill)+'). 사람이 세운 상태이며 새 진입 없음.</div>';
  }else if(h.state==='error'){
    n='<div class="n-bad"><b>불러오지 못함</b> 상태 파일을 읽지 못함. 5분 뒤 다시 시도. 숫자 대신 빈칸으로 둠.</div>';
  }
  setHTML('notice',n);
  fire('health');
};

/* 도움말 줄: [data-tip] 위에 올리면 기능키 줄 오른쪽에 설명. 풍선 도움말은 쓰지 않는다. */
document.addEventListener('mouseover',function(e){
  var hint=$('hint');if(!hint||!e.target.closest)return;
  var t=e.target.closest('[data-tip]');
  if(t){hint.textContent=t.getAttribute('data-tip');hint.className='live';}
});
document.addEventListener('mouseout',function(e){
  var hint=$('hint');if(!hint||!e.target.closest)return;
  var t=e.target.closest('[data-tip]');
  if(t){hint.className='';hint.textContent=hint.getAttribute('data-default')||'';}
});

/* ==========================================================================
   자료 읽기 주기
   ========================================================================== */
function loadState(){
  return D.loadJSON('public_state_1h.json').then(function(j){
    D.stateTried=true;
    if(j){D.S=j;}
    D.renderShell();fire('state');
  });
}
function loadMacro(){
  return D.loadJSON('macro.json').then(function(j){if(j){D.MACRO=j;D.renderShell();fire('macro');}});
}
function loadRegime(){
  return D.loadJSON('regime_history.json').then(function(j){if(j){D.REG=j;D.renderShell();fire('regime');}});
}
D.start=function(){
  D.renderShell();D.renderCountdown();
  loadState();loadMacro();loadRegime();
  if(!PREVIEW){
    setInterval(function(){loadState();loadMacro();},300000);   /* 5분 — 봇은 1h 종가에만 판단한다 */
    setInterval(loadRegime,900000);                             /* 레짐은 일봉 파생 — 15분 */
    setInterval(D.renderHealth,60000);                          /* 나이는 1분마다 다시 계산 */
    setInterval(D.renderCountdown,1000);                        /* 다음 봉 마감 카운트다운 */
  }
};

/* ==========================================================================
   리포트 목록 (메뉴와 리포트 화면이 함께 씀)
   ========================================================================== */
var manP=null;
D.loadManifest=function(){
  if(manP)return manP;
  manP=(PREVIEW?Promise.resolve(PREVIEW['reports/manifest.json']||null):D.fetchJSON('reports/manifest.json')).then(function(j){
    D.MANIFEST=(j&&Array.isArray(j.reports))?j.reports:null;
    return D.MANIFEST;
  });
  return manP;
};

/* ==========================================================================
   BTC 바닥 스냅샷
   같은 폴더의 bottom_snapshot.html(로컬 확인용) → 공개 저장소의 bottom.html.
   스냅샷 HTML 을 그대로 띄우지 않고 안에 든 자료(window.__SNAPSHOT__)만 읽어 이 화면 규칙으로 그린다.
   ========================================================================== */
var SNAP_MARK="<title>BTC 지표 스냅샷 ",SNAP_KEY="window.__SNAPSHOT__=";
function parseSnap(t){
  if(!t||t.indexOf(SNAP_MARK)<0)return null;      /* 다른 페이지(404 안내 등)는 버린다 */
  var i=t.indexOf(SNAP_KEY);if(i<0)return null;
  i+=SNAP_KEY.length;
  var j=t.indexOf('</script>',i);if(j<0)return null;
  var raw=t.slice(i,j).replace(/;\s*$/,'');
  try{var o=JSON.parse(raw);}catch(e){return null;}
  return(o&&o.latest&&typeof o.latest==='object')?o:null;
}
var snapP=null;
D.loadSnapshot=function(){
  if(snapP)return snapP;
  var src=PREVIEW?[]:["bottom_snapshot.html",RAW+"bottom.html"];
  function step(i){
    if(i>=src.length)return Promise.resolve(null);
    return D.fetchText(src[i]).then(function(t){return parseSnap(t)||step(i+1);});
  }
  snapP=step(0).then(function(o){
    D.SNAP=o;D.snapTried=true;
    if(!o)setTimeout(function(){snapP=null;},300000);   /* 못 받았으면 5분 뒤 다시 받을 수 있게 */
    fire('snap');
    return o;
  });
  return snapP;
};
/* history: CSV 문자열 → {cols, rows[[...]]}. 한 번만 푼다. */
D.snapHistory=function(){
  var o=D.SNAP;if(!o||typeof o.history!=='string')return null;
  if(o.__hist)return o.__hist;
  var lines=o.history.split('\n').filter(function(l){return l;});
  var cols=lines[0].split(','),rows=[];
  for(var i=1;i<lines.length;i++)rows.push(lines[i].split(','));
  var idx={};cols.forEach(function(c,k){idx[c]=k;});
  o.__hist={cols:cols,idx:idx,rows:rows};
  return o.__hist;
};
var EX_CLS={1:'g',2:'y',3:'y',4:'down'};
D.exitCls=function(st){return EX_CLS[st]||'g';};
/* 한 줄 요약 (메뉴, 대시보드 시장 지표 패널) */
D.snapLine=function(){
  var o=D.SNAP;if(!o)return null;
  var L=o.latest,ex=L.exit||{},rc=L.recovery||{};
  return '탈출 <b class="'+D.exitCls(ex.stage)+'">'+esc(ex.stage)+'단계 '+esc(ex.name||'')+'</b>, 회복 <b class="c">'+esc(rc.stage)+'단계</b>';
};
function sigSpans(lit,unlit){
  return (lit||[]).map(function(s){return '<span class="lit">'+esc(s)+'</span>';}).join('')
    +(unlit||[]).map(function(s){return '<span>'+esc(s)+'</span>';}).join('');
}
function stageCells(names,cur){
  var ks=Object.keys(names||{}).sort(function(a,b){return Number(a)-Number(b);});
  return ks.map(function(k){
    return '<span class="'+(String(cur)===k?'on':'')+'"><b>'+esc(k)+'</b>'+esc(names[k])+'</span>';
  }).join('');
}
D.snapExitHTML=function(){
  var ex=(D.SNAP.latest.exit)||{},dg=ex.danger||{},wn=ex.worsening||{};
  var dl=(dg.lit||[]).length,dn=dl+(dg.unlit||[]).length,wl=(wn.lit||[]).length,wnn=wl+(wn.unlit||[]).length;
  var nStage=Object.keys(ex.names||{}).length||4;
  return ''
    +'<div><span class="big '+D.exitCls(ex.stage)+'">'+esc(ex.stage)+'단계 '+esc(ex.name||'')+'</span> <span class="g">'+esc(ex.next||'')+'</span></div>'
    +'<div class="stg ex" style="grid-template-columns:repeat('+nStage+',1fr)">'+stageCells(ex.names,ex.stage)+'</div>'
    +'<div class="lbl"><span>위험 신호</span><b class="'+(dl?'down':'g')+'">'+dl+' / '+dn+' 켜짐</b></div>'
    +'<div class="sig ex">'+sigSpans(dg.lit,dg.unlit)+'</div>'
    +'<div class="lbl"><span>악화 신호</span><b class="'+(wl?'y':'g')+'">'+wl+' / '+wnn+' 켜짐</b></div>'
    +'<div class="sig wn">'+sigSpans(wn.lit,wn.unlit)+'</div>'
    +'<div class="lbl"><span>위험권 지표</span><b class="'+((ex.red_list||[]).length?'down':'g')+'">'+(ex.red_list||[]).length+'개</b></div>'
    +'<div class="sig ex">'+(sigSpans(ex.red_list,[])||'<span>없음</span>')+'</div>'
    +(ex.lower?'<div class="note sep">내려가려면: '+esc(ex.lower)+'</div>':'')
    +((ex.left||[]).length?'<div class="note sep">다음 단계까지: '+esc(ex.left.join(', '))+'</div>':'');
};
D.snapRecHTML=function(){
  var rc=(D.SNAP.latest.recovery)||{},sg=rc.signals||[];
  var nLit=sg.filter(function(s){return s.lit;}).length;
  var rows=sg.map(function(s){
    return '<tr><td class="'+(s.lit?'c':'d')+'">'+(s.lit?'■':'□')+' '+esc(s.id)+'</td><td class="wrap'+(s.lit?'':' g')+'">'+esc(s.rule||s.label||'')
      +'</td><td class="r '+(s.lit?'c':'d')+'">'+(s.lit?'켜짐':'꺼짐')+'</td></tr>';
  }).join('');
  var nStage=Object.keys(rc.names||{}).length||4;
  return ''
    +'<div><span class="big c">'+esc(rc.stage)+'단계</span> <b>'+esc(rc.name||'')+'</b></div>'
    +'<div class="stg rc" style="grid-template-columns:repeat('+Math.max(1,Math.ceil(nStage/2))+',1fr)">'+stageCells(rc.names,rc.stage)+'</div>'
    +'<div class="lbl"><span>회복 신호</span><b class="c">'+nLit+' / '+sg.length+' 켜짐</b></div>'
    +'<table style="margin:3px 0 6px"><tbody>'+rows+'</tbody></table>'
    +((rc.left||[]).length?('<div class="lbl"><span>다음 단계까지 남은 것</span></div><div class="sig todo">'
      +rc.left.map(function(s){return '<span>'+esc(s)+'</span>';}).join('')+'</div>'):'')
    +((rc.macro_danger_lit||[]).length?'<div class="note">거시 위험 신호: '+esc(rc.macro_danger_lit.join(', '))+'</div>':'');
};
var LVL=[{t:'양호',c:'b-ok',h:'h-ok'},{t:'주의',c:'b-warm',h:'h-warm'},{t:'위험권',c:'b-bad',h:'h-bad'}];
D.snapCounts=function(){
  var n=[0,0,0,0];
  (D.SNAP.latest.indicators||[]).forEach(function(x){n[(x.level===0||x.level===1||x.level===2)?x.level:3]++;});
  return n;
};
D.snapCountsHTML=function(){
  var n=D.snapCounts();
  return '<span class="up">양호 '+n[0]+'</span> · <span class="y">주의 '+n[1]+'</span> · <span class="down">위험권 '+n[2]+'</span> · 자료 없음 '+n[3];
};
/* 지표 표. strips=true 면 최근 52주 판정 띠(주 1칸)를 붙인다. */
D.snapIndHTML=function(strips){
  var L=D.SNAP.latest,H=strips?D.snapHistory():null;
  var body=(L.indicators||[]).map(function(x){
    var lv=LVL[x.level],th=x.threshold||{};
    var tip=x.label+': 양호 '+(th.green||'—')+' / 주의 '+(th.yellow||'—')+' / 위험권 '+(th.red||'—')+(x.note?'. '+x.note:'');
    var strip='';
    if(H){
      var ci=H.idx[x.key+'_lvl'],cells='';
      if(ci!=null){
        for(var w=51;w>=0;w--){
          var row=H.rows[H.rows.length-1-w*7],v=row?row[ci]:'';
          var k=(v===''||v==null)?null:Math.round(Number(v));
          cells+='<i class="'+(LVL[k]?LVL[k].h:'h-na')+'"'+(row?' title="'+esc(row[0])+' '+(LVL[k]?LVL[k].t:'자료 없음')+'"':'')+'></i>';
        }
      }
      strip='<td class="g mh">'+esc(x.asof?String(x.asof).slice(5):'—')+'</td><td class="mh">'+(cells?'<div class="hm">'+cells+'</div>':'')+'</td>';
    }
    return '<tr data-tip="'+esc(tip)+'"><td class="g mh">'+esc(x.group||'')+'</td><td>'+esc(x.label)+'</td><td class="r"><b>'+esc(x.text!=null?x.text:'—')
      +'</b></td><td>'+(lv?'<span class="bd '+lv.c+'">'+lv.t+'</span>':'<span class="bd b-na">자료 없음</span>')+'</td>'+strip+'</tr>';
  }).join('');
  return '<table><thead class="stick"><tr><th class="mh">묶음</th><th>지표</th><th class="r">값</th><th>판정</th>'
    +(strips?'<th class="mh">기준일</th><th class="mh" style="width:34%">52주 전 → 지금</th>':'')+'</tr></thead><tbody>'+body+'</tbody></table>'
    +'<div class="note sep">'+esc(L.disclaimer||'지표 모니터링이며 매매 권유가 아닙니다.')+'</div>';
};
D.snapEmpty=function(msg){
  return '<div class="empty"><b>준비 중</b><span>'+esc(msg||'BTC 바닥 스냅샷을 아직 받지 못했습니다. 매일 09:15 JST에 갱신됩니다.')+'</span></div>';
};

/* ==========================================================================
   메뉴 서랍
   ========================================================================== */
var menuEl=null;
function menuHTML(){
  var S=D.S,h=D.H||D.health(),now=D.now();
  var sub={dash:'',reports:'',bottom:''};
  if(S){
    var perf=S.performance||{},pos=S.position||{},side=String(pos.side||'').toLowerCase(),hold=S.holding||{};
    var mo=jst(now).getUTCMonth()+1,inPos=(side==='long'||side==='short');
    sub.dash=mo+'월 밥값 <span class="'+signCls(perf.monthly_profit_usd)+'">'+esc(sUsd(perf.monthly_profit_usd))+'</span>, '
      +(inPos?((side==='long'?'▲ 롱':'▼ 숏')+' 보유'+(fin(hold.bars_held)&&fin(hold.holding_bars)?' '+esc(hold.bars_held)+'/'+esc(hold.holding_bars)+'봉':'')):'포지션 없음');
  }else sub.dash=h.state==='error'?'상태 파일을 읽지 못함':'불러오는 중';
  if(D.MANIFEST===undefined)sub.reports='불러오는 중';
  else if(!D.MANIFEST)sub.reports='목록을 읽지 못함';
  else if(!D.MANIFEST.length)sub.reports='0편';
  else sub.reports=D.MANIFEST.length+'편. 최근 '+esc(D.MANIFEST[0].date||'')+' '+esc(D.MANIFEST[0].title||'');
  if(D.SNAP)sub.bottom=D.snapLine()+'. 기준일 '+esc(String(((D.SNAP.latest.asof||{}).date)||'—').slice(5));
  else sub.bottom=D.snapTried?'준비 중':'불러오는 중';

  var items=SCREENS.map(function(s){
    var on=s.id===OPT.screen;
    return '<a class="mi'+(on?' on':'')+'" href="'+s.href+'"><b>'+s.k+'</b><span class="t">'+s.t+'</span><span class="s">'+(on?'지금 화면. ':'')+sub[s.id]+'</span></a>';
  }).join('');
  var base=OPT.screen==='dash'?'':'index.html';   /* 대시보드 안에서는 주소만 바꾼다(다시 읽지 않음) */
  var panels=D.PANELS.map(function(p){return '<a href="'+base+'#'+p.v+'"><b>'+p.k+'</b>'+p.t+'</a>';}).join('')
    +'<a href="'+(base||'#')+'"><b>Esc</b>대시보드 전체</a>';
  function dot(cls){return '<b class="'+cls+'">●</b> ';}
  var dCls=(h.state==='stale'||h.state==='error')?'down':((h.state==='late'&&h.dAge>=OK_MIN)?'y':(h.state==='loading'?'d':'up'));
  var tCls=(h.state==='botdown'||h.state==='stale'||h.state==='error')?'down':((h.state==='late'&&h.tAge>=OK_MIN)?'y':(h.state==='loading'?'d':'up'));
  return ''
    +'<h2>밥값 트레이더 메뉴<button type="button" id="mClose">Esc 닫기</button></h2>'
    +'<h3>화면</h3>'+items
    +'<h3>패널 크게 보기</h3><div class="mp">'+panels+'</div>'
    +'<h3>상태</h3><dl class="kv">'
    +'<dt>데이터</dt><dd>'+dot(dCls)+esc(h.dRef?relKo(now-h.dRef)+' '+jHM(h.dRef)+' JST':D.stateLabel[h.state])+'</dd>'
    +'<dt>봇 틱</dt><dd>'+dot(tCls)+esc(h.tRef?relKo(now-h.tRef):'—')+'</dd>'
    +'<dt>다음 봉 마감</dt><dd class="y" id="mCd">'+esc(D.cd||'—')+' 뒤</dd>'
    +'<dt>환경</dt><dd><span class="y">TESTNET'+(S&&S.mode?' '+esc(S.mode):'')+(h.kill?' · 킬스위치 ON':'')+'</span></dd></dl>'
    +'<h3 class="mh">단축키</h3><dl class="kv mh">'
    +'<dt>숫자, B</dt><dd>그 패널만 크게</dd><dt>Esc</dt><dd>대시보드 전체로</dd><dt>Alt + 1~3</dt><dd>화면 이동 (F1~F3 자리)</dd><dt>M</dt><dd>이 메뉴</dd></dl>';
}
function paintMenu(){
  if(!menuEl)return;
  var d=menuEl.querySelector('.drawer');
  d.innerHTML=menuHTML();
  $('mClose').addEventListener('click',D.closeMenu);
}
D.menuOpen=function(){return !!menuEl;};
D.openMenu=function(){
  if(menuEl)return;
  menuEl=document.createElement('div');
  menuEl.innerHTML='<div class="scrim"></div><aside class="drawer" aria-label="사이트 메뉴" tabindex="-1"></aside>';
  document.body.appendChild(menuEl);
  menuEl.querySelector('.scrim').addEventListener('click',D.closeMenu);
  menuEl.querySelector('.drawer').addEventListener('click',function(e){
    if(e.target.closest&&e.target.closest('a'))D.closeMenu();   /* 같은 화면 안 이동(#패널)에서도 닫는다 */
  });
  paintMenu();
  menuEl.querySelector('.drawer').focus();
  D.loadManifest().then(paintMenu);
  D.loadSnapshot().then(paintMenu);
};
D.closeMenu=function(){
  if(!menuEl)return;
  document.body.removeChild(menuEl);menuEl=null;
};
D.toggleMenu=function(){if(menuEl)D.closeMenu();else D.openMenu();};
D.onData(function(kind){if(menuEl&&(kind==='state'||kind==='health'))paintMenu();});

/* ==========================================================================
   단축키: 숫자·B = 패널 크게 보기, Esc = 대시보드 전체, Alt+1~3 = 화면, M = 메뉴
   화면이 D.keyHook 을 주면 먼저 물어본다(true 를 돌려주면 처리한 것).
   ========================================================================== */
D.keyHook=null;
document.addEventListener('keydown',function(e){
  var t=e.target;
  if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName||''))return;
  if(e.metaKey||e.ctrlKey)return;
  var key=e.key||'';
  if(e.altKey){
    var n=/^Digit([1-3])$/.exec(e.code||'');
    if(n){
      var s=SCREENS[Number(n[1])-1];
      if(s.id!==OPT.screen){e.preventDefault();location.href=s.href;}
    }
    return;
  }
  if(key==='Escape'&&menuEl){e.preventDefault();D.closeMenu();return;}
  if(key.toLowerCase()==='m'){e.preventDefault();D.toggleMenu();return;}
  if(menuEl)return;
  if(D.keyHook&&D.keyHook(e)){e.preventDefault();return;}
  var k=key.length===1?key.toUpperCase():key;
  for(var i=0;i<D.PANELS.length;i++){
    if(D.PANELS[i].k===k){e.preventDefault();location.href='index.html#'+D.PANELS[i].v;return;}
  }
  if(key==='Escape'&&OPT.screen!=='dash'){e.preventDefault();location.href='index.html';}
});

})();
