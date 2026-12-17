/* Mastermind standalone app — multi-level (A1–B2; A2/B1 live), Final v1 Liquid Glass.
   Supabase auth + per-user data; RLS protects every row. */
(function(){
"use strict";
var SUPABASE_URL="https://goiedamkziqcjavwrjom.supabase.co";
var SUPABASE_KEY="sb_publishable_9foO6SslPP3NBo7tz__Psg_KQMem9JJ";
var CONTENT={B1:window.B1_CONTENT,A2:window.A2_CONTENT||window.B1_CONTENT};
var C=CONTENT.B1;
var sb=null;
try{ sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY); }catch(e){ sb=null; }

var S={user:null,profile:null,progress:{},attempts:[],errors:[],vocab:{},activity:{},
  resume:{view:"home",day:null},view:"home",day:null,loaded:false,dbError:null,arenaProgress:{},
  level:"B1",schedule:null,schedules:{},needsOnboarding:false,
  raw:{progress:[],attempts:[],errors:[],vocab:[],arena:[],activity:[],resume:[]}};
function totalDays(){return C.ROADMAP.length;}
function levelTitle(){return S.level+" Mastermind";}
/* Universal before login/onboarding; personal only after a level is chosen. */
function hasChosenLevel(){return !!(S.user&&S.loaded&&!S.needsOnboarding);}
function updateDocumentTitle(){
  document.title=(hasChosenLevel()?levelTitle():"A1\u2013B2 Mastermind")+
    " — Mission Far from Home";}
function introIdentity(){
  if(!hasChosenLevel())return {name:"STUDENT",passenger:"Student",
    gate:"A1 \u00b7 A2 \u00b7 B1 \u00b7 B2",journey:"Your Pace",
    boarding:"Boarding \u00b7 Goethe A1\u2013B2"};
  var name=String(displayName()||"Student").trim().toUpperCase().slice(0,12)||"STUDENT";
  return {name:name,passenger:name,gate:S.level,
    journey:totalDays()+" Tage",
    boarding:"Boarding \u00b7 Goethe-Zertifikat "+S.level};}
function rowLevel(r){return (r&&r.level)||"B1";}
function applyLevel(level){
  S.level=CONTENT[level]?level:"B1";C=CONTENT[S.level];
  S.schedule=S.schedules[S.level]||null;
  S.progress={};S.raw.progress.filter(function(r){return rowLevel(r)===S.level;})
    .forEach(function(r){S.progress[r.day]=r;});
  S.attempts=S.raw.attempts.filter(function(r){return rowLevel(r)===S.level;});
  S.errors=S.raw.errors.filter(function(r){return rowLevel(r)===S.level;});
  S.vocab={};S.raw.vocab.filter(function(r){return rowLevel(r)===S.level;})
    .forEach(function(r){S.vocab[r.day+"|"+r.word]=r;});
  S.arenaProgress={};S.raw.arena.filter(function(r){return rowLevel(r)===S.level;})
    .forEach(function(r){S.arenaProgress[r.day]=r;});
  /* streak + resume are per user AND per level: A2 activity never counts
     toward B1 streak (and vice versa); legacy rows without level = B1. */
  S.activity={};(S.raw.activity||[]).filter(function(r){return rowLevel(r)===S.level;})
    .forEach(function(r){S.activity[r.activity_date]=true;});
  var rr=(S.raw.resume||[]).filter(function(r){return rowLevel(r)===S.level;})[0];
  S.resume=rr?{view:rr.view||"home",day:rr.day||null}:{view:"home",day:null};
  updateDocumentTitle();
}
function isoDate(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function parseISO(x){var a=String(x||"").split("-");return a.length===3?new Date(+a[0],+a[1]-1,+a[2]):new Date();}
function genSchedule(level,opts){
  var total=(CONTENT[level]||CONTENT.B1).ROADMAP.length;
  var perWeek=Math.max(1,Math.min(7,+opts.daysPerWeek||7));
  var rest=(opts.restDays||[]).map(Number);
  var study=[0,1,2,3,4,5,6].filter(function(d){return rest.indexOf(d)<0;});
  while(study.length>perWeek){var drop=[6,0,5,4,3,2,1].find(function(d){return study.indexOf(d)>=0;});study.splice(study.indexOf(drop),1);}
  if(!study.length)study=[1];
  var dates=[],d=parseISO(opts.startDate||todayStr());
  while(dates.length<total){if(study.indexOf(d.getDay())>=0)dates.push(isoDate(d));d.setDate(d.getDate()+1);}
  var out=Object.assign({},opts,{level:level,totalDays:total,studyWeekdays:study,dates:dates,
    earlyUnlocks:(opts.earlyUnlocks||[]).map(Number),
    finishDate:dates[dates.length-1]});
  if(opts.targetDate){
    var target=parseISO(opts.targetDate),finish=parseISO(out.finishDate);
    var diff=Math.round((finish-target)/86400000);
    out.paceWarning=diff>14?"Target se "+diff+" din late finish hoga — days/week ya daily time barhao, ya target aage karo."
      :diff<-30?"Schedule target se bohat pehle finish hai — pace slow karke revision time le sakte ho.":null;
  }
  return out;
}
function defaultSchedule(level){
  if(level==="B1")return genSchedule("B1",{startDate:"2026-12-11",targetDate:"2027-02-28",daysPerWeek:7,restDays:[],dailyMinutes:90,goal:"exam"});
  return genSchedule(level,{startDate:todayStr(),daysPerWeek:6,restDays:[0],dailyMinutes:60,goal:"exam"});
}
function localProfileKey(){return "mastermind-profile-"+(S.user?S.user.id:"anon");}
async function saveProfileLevel(){
  var data={level:S.level,schedule:{levels:S.schedules}};
  try{localStorage.setItem(localProfileKey(),JSON.stringify(data));}catch(e){}
  if(S.profile){S.profile.level=S.level;S.profile.schedule=data.schedule;}
  if(sb&&S.user){
    var r=await sb.from("profiles").update({level:S.level,schedule:data.schedule,
      updated_at:new Date().toISOString()}).eq("id",S.user.id);
    if(r&&r.error&&window.console)console.warn("profile level save (pre-migration?):",r.error.message);
  }
}
var app=document.getElementById("app");
var START=new Date(2026,11,11);
var FINE=window.matchMedia("(pointer:fine)").matches;
var REDUCED=window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function esc(x){return String(x==null?"":x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function dayDate(day){
  var d=(S.schedule&&S.schedule.dates&&S.schedule.dates[day-1])
    ?parseISO(S.schedule.dates[day-1]):null;
  if(!d){d=new Date(START);d.setDate(d.getDate()+(day-1));}
  return d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"});}
function isTodayDay(day){return !!(S.schedule&&S.schedule.dates&&S.schedule.dates[day-1]===todayStr());}
/* ---------- date-based lecture unlocking (per user + level schedule) ----------
   Rule (Hamza, 2026-12-16): a lecture unlocks on ITS date in the learner's
   own selected schedule. Today/past = open (falling behind never re-locks:
   past-due lectures stay open for catch-up and the schedule does NOT shift
   on its own — reschedule is a Profile choice). Future = locked, unless
   the day is already completed / in progress, or the learner explicitly
   chose "unlock early" for that day (saved in their own schedule). */
function scheduledISO(day){return (S.schedule&&S.schedule.dates)?(S.schedule.dates[day-1]||null):null;}
function earlyUnlocked(day){return !!(S.schedule&&Array.isArray(S.schedule.earlyUnlocks)&&
  S.schedule.earlyUnlocks.indexOf(+day)>=0);}
function dayInProgress(day){
  if(S.progress[day])return true; /* completed or in_progress row */
  if(S.arenaProgress&&S.arenaProgress[day])return true;
  try{if(savedArena(day))return true;}catch(e){}
  return S.attempts.some(function(a){return a.day===day;});}
function isDateLocked(day){
  var iso=scheduledISO(day);
  if(!iso)return false;                 /* no schedule date: do not lock */
  if(iso<=todayStr())return false;      /* today or past-due catch-up */
  if(earlyUnlocked(day))return false;   /* learner chose to study ahead */
  if(dayInProgress(day))return false;   /* already started: always open */
  return true;}
function unlockLabel(day){return "Unlocks on "+dayDate(day);}
function overdueDays(){var t=todayStr(),n=0;
  for(var d=1;d<=totalDays();d++){var iso=scheduledISO(d);
    if(iso&&iso<t&&!(S.progress[d]&&S.progress[d].status==="completed"))n++;}
  return n;}
async function unlockEarly(day){
  if(!S.schedule){S.schedule=defaultSchedule(S.level);S.schedules[S.level]=S.schedule;}
  if(!Array.isArray(S.schedule.earlyUnlocks))S.schedule.earlyUnlocks=[];
  if(S.schedule.earlyUnlocks.indexOf(+day)<0)S.schedule.earlyUnlocks.push(+day);
  S.schedules[S.level]=S.schedule;
  await saveProfileLevel(); /* profiles.schedule jsonb + local, keyed to this user */
  toast("Day "+day+" early unlock ho gaya — study ahead, apni pace par.");
  lectureView(+day);}
function bindEarlyUnlock(root){
  (root||app).querySelectorAll("[data-early-unlock]").forEach(function(b){
    b.onclick=function(){var day=+b.dataset.earlyUnlock;
      if(confirm("Day "+day+" schedule mein "+dayDate(day)+" ko unlock hona tha.\n\n"+
        "Kya tum is lecture ko early unlock karke aage parhna chahte ho? "+
        "Tumhari progress aur streak tumhare apne "+S.level+" schedule ke hisaab se hi update hogi."))
        unlockEarly(day);};});}
function phaseOf(day){for(var i=0;i<C.PHASES.length;i++){if(day>=C.PHASES[i].from&&day<=C.PHASES[i].to)return C.PHASES[i];}return C.PHASES[0];}
function todayStr(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function toast(msg){var t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove("show");},3400);}
/* Professional empty state: icon + title + copy + optional CTA (data-go) */
function emptyState(ic,title,copy,ctaView,ctaLabel){
  return '<div class="empty-state"><span class="icon-tile lg">'+icon(ic)+"</span>"+
   '<h3>'+title+'</h3><p>'+copy+"</p>"+
   (ctaView?'<button type="button" class="btn btn-ghost" data-go="'+ctaView+'">'+ctaLabel+"</button>":"")+"</div>";}
function speak(text,slow){try{var u=new SpeechSynthesisUtterance(text);u.lang="de-DE";u.rate=slow?0.58:0.92;
  var vs=speechSynthesis.getVoices().filter(function(v){return v.lang&&v.lang.indexOf("de")===0;});
  if(vs.length)u.voice=vs[0];speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){toast("Audio is device par available nahi.");}}

/* ---------- Lucide-style icons (teal stroke 2.5) ---------- */
var ICONS={
 home:'<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
 roadmap:'<circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/>',
 lectures:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
 resume:'<polygon points="6 3 20 12 6 21 6 3"/>',
 exam:'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.5"/><path d="M22 10v6"/>',
 vocab:'<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
 docs:'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
 dashboard:'<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
 assistant:'<path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 x:'<path d="M18 6 6 18M6 6l12 12"/>',
 volume:'<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.6 5.4a9 9 0 0 1 0 13.2"/>',
 turtle:'<path d="M12 10c-4.4 0-8 3-8 6.5 0 .8.7 1.5 1.5 1.5h13c.8 0 1.5-.7 1.5-1.5C20 13 16.4 10 12 10z"/><circle cx="19.5" cy="9" r="2.3"/><path d="M7 18v2M17 18v2M9 13.5c1-1.2 5-1.2 6 0"/>',
 plane:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
 arrow:'<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
 check:'<path d="M20 6 9 17l-5-5"/>',
 trophy:'<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4a1 1 0 0 0-1 1c0 2.2 1.8 4 4 4"/><path d="M17 5h3a1 1 0 0 1 1 1c0 2.2-1.8 4-4 4"/><path d="M12 14v4"/><path d="M8 21h8"/><path d="M10 18h4l.6 3H9.4z"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
 calendar:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
 headphones:'<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
 pen:'<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
 mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 19v3"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
 shield:'<path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="m9 11.5 2 2 4-4.5"/>',
 star:'<polygon points="12 2 15.1 8.6 22 9.3 16.7 14 18.2 21 12 17.3 5.8 21 7.3 14 2 9.3 8.9 8.6 12 2"/>',
 message:'<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"/>',
 download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
 logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
 rotate:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
 flag:'<path d="M4 22V4"/><path d="M4 4c4-2 8 2 12 0v10c-4 2-8-2-12 0"/>',
 send:'<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
 copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
 file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h6"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
 flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
 map:'<path d="M14.1 5.6 9 3 3.7 5.3a1 1 0 0 0-.7 1v12.4a.5.5 0 0 0 .7.5L9 17l6 2.7 5.3-2.3a1 1 0 0 0 .7-1V4.3a.5.5 0 0 0-.7-.5z"/><path d="M9 3v14M15 6v14"/>',
 bot:'<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
 history:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>'
};
function icon(n){if(n==="diagnostic")n="star";return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[n]||"")+"</svg>";}
function speakBtn(word){return '<span class="speak-pair">'+
  '<button type="button" class="speak" data-speak="'+esc(word)+'" aria-label="Listen: '+esc(word)+'">'+icon("volume")+"</button>"+
  '<button type="button" class="speak" data-speak-slow="'+esc(word)+'" aria-label="Listen slow: '+esc(word)+'">'+icon("turtle")+"</button></span>";}
var DOCK=[["home","Home"],["roadmap","Roadmap"],["lectures","Lectures"],["resume","Resume"],
  ["exam","Exam"],["vocab","Vocab"],["docs","Docs"],["dashboard","Dashboard"],["assistant","Assistant"]];
var PANEL=[["home","Home"],["roadmap","Roadmap"],["lectures","Lectures"],["diagnostic","Diagnostic"],
  ["exam","Exam Prep"],["vocab","Vocab Vault"],["docs","Documents"],["dashboard","Dashboard"],
  ["assistant","AI Assistant"],["resume","Start where you left"],["profile","Profile"]];
var BOTTOM=[["home","Home"],["roadmap","Roadmap"],["lectures","Lectures"],["vocab","Vocab"],["assistant","Assistant"]];

/* ---------- background: DotField + CursorGlow ---------- */
(function(){
  var cv=document.getElementById("dots"),glow=document.getElementById("glow");
  var ctx=cv.getContext&&cv.getContext("2d");if(!ctx)return;
  var W,H,dots=[],mx=-9999,my=-9999,gx=-9999,gy=-9999,tx=-9999,ty=-9999,gvx=0,gvy=0;
  function build(){W=cv.width=innerWidth;H=cv.height=innerHeight;dots=[];
    var cols=Math.ceil(W/34),rows=Math.ceil(H/34);
    for(var r=0;r<=rows;r++)for(var c=0;c<=cols;c++){
      var x=c*34+17,y=r*34+17,k=(r*31+c*17)%29;
      var col=k===0?"45,212,191":(k===11?"255,122,24":"255,255,255");
      var a=k===0?.11:(k===11?.09:.06);
      dots.push({x:x,y:y,ox:x,oy:y,vx:0,vy:0,c:col,a:a});}}
  build();addEventListener("resize",function(){build();if(!(FINE&&!REDUCED))drawStatic();});
  function drawStatic(){
    ctx.clearRect(0,0,W,H);
    for(var i=0;i<dots.length;i++){var d=dots[i];
      ctx.beginPath();ctx.arc(d.x,d.y,1.25,0,7);
      ctx.fillStyle="rgba("+d.c+","+d.a+")";ctx.fill();}}
  if(FINE&&!REDUCED)addEventListener("pointermove",function(e){
    mx=e.clientX;my=e.clientY;tx=mx;ty=my;glow.style.opacity="1";
    gx=tx;gy=ty; /* 1:1, no magnetic lag */
    glow.style.transform="translate("+(gx-300)+"px,"+(gy-300)+"px)";
  },{passive:true});
  if(!(FINE&&!REDUCED)){drawStatic();return;}
  (function loop(){
    if(document.hidden){requestAnimationFrame(loop);return;}
    ctx.clearRect(0,0,W,H);
    var live=true;
    for(var i=0;i<dots.length;i++){var d=dots[i],alpha=d.a;
      if(live){
        var dx=mx-d.ox,dy=my-d.oy,dist=Math.hypot(dx,dy);
        var targX=d.ox,targY=d.oy; /* dots stay put: no magnetic pull */
        if(dist<150&&dist>1){var near=1-dist/150;
          alpha=Math.min(.42,d.a+near*.36);}
        d.vx=(d.vx+(targX-d.x)*.085)*.8;
        d.vy=(d.vy+(targY-d.y)*.085)*.8;
        d.x+=d.vx;d.y+=d.vy;
      }
      ctx.beginPath();ctx.arc(d.x,d.y,1.25,0,7);
      ctx.fillStyle="rgba("+d.c+","+alpha+")";ctx.fill();}
    if(live&&gx>-900){
      glow.style.transform="translate("+(gx-300)+"px,"+(gy-300)+"px)";}
    requestAnimationFrame(loop);})();
})();

/* ---------- intro: boarding pass, once/session, 4.1s, tap-skip ----------
   Universal for everyone before login/onboarding (Hamza's photo stays);
   once the learner + level are known it personalizes in place. */
function introCardHTML(id){
  var letters=id.name.split("").map(function(ch,i){
    return '<span class="ltr" style="animation-delay:'+(i*140)+'ms">'+
      esc(ch===" "?"\u00a0":ch)+"</span>";}).join("");
  return '<div class="intro-card" id="introCard">'+
    '<div class="intro-stage" style="animation-delay:.3s"><div class="intro-photo"><b>M</b>'+
      '<img src="assets/intro.jpg" alt="" onerror="this.remove()" /></div></div>'+
    '<div class="intro-stage" style="animation-delay:.15s"><div class="intro-kicker">'+
      esc(id.boarding)+'</div></div>'+
    '<div class="intro-name" aria-label="'+esc(id.name)+'">'+letters+"</div>"+
    '<div class="intro-stage" style="animation-delay:1.05s"><p class="intro-mission">Mission Far from Home</p></div>'+
    '<div class="intro-stage" style="animation-delay:1.55s"><div class="intro-route"><span>Home</span>'+
      '<span class="track"><span class="intro-plane">'+icon("plane")+"</span></span><span>Deutschland</span></div></div>"+
    '<div class="intro-stage" style="animation-delay:2.2s"><div class="intro-pass">'+
      "<span><small>Passenger</small><b>"+esc(id.passenger)+"</b></span>"+
      "<span><small>Gate</small><b>"+esc(id.gate)+"</b></span>"+
      "<span><small>Journey</small><b>"+esc(id.journey)+"</b></span>"+
      "<span><small>Seat</small><b>1A \u00b7 Focus</b></span></div></div>"+
    '<div class="intro-stage" style="animation-delay:2.75s"><p class="intro-line">Jeden Tag ein Schritt — roz ek qadam Deutschland ki taraf.</p>'+
      '<div class="intro-progress"><i></i></div>'+'<p class="intro-skip">Tap to skip</p></div></div>';
}
function updateIntroIdentity(){
  var el=document.getElementById("intro");
  if(!el||el.classList.contains("gone"))return;
  var id=introIdentity(),sig=JSON.stringify(id);
  if(el.dataset.identity===sig)return;
  var wasPlaying=!!el.querySelector(".intro-card.play");
  el.dataset.identity=sig;el.innerHTML=introCardHTML(id);
  requestAnimationFrame(function(){requestAnimationFrame(function(){
    var card=document.getElementById("introCard");
    if(card){card.classList.add("play");if(wasPlaying)card.classList.add("instant");}});});
}
(function(){
  var el=document.getElementById("intro");
  window.__introActive=true;
  if(sessionStorage.getItem("b1-intro")){window.__introActive=false;el.remove();return;}
  updateIntroIdentity();
  var done=false;
  function close(){if(done)return;done=true;sessionStorage.setItem("b1-intro","1");
    el.classList.add("gone");
    setTimeout(function(){el.remove();window.__introActive=false;
      document.dispatchEvent(new Event("b1-intro-done"));},460);}
  el.addEventListener("click",close);setTimeout(close,4100);
})();

/* ---------- German-flag cursor ---------- */
(function(){
  if(!FINE)return;
  var cur=document.getElementById("cursor");if(!cur)return;
  document.body.classList.add("flag-cursor");
  addEventListener("pointermove",function(e){
    cur.style.transform="translate("+(e.clientX-2.2)+"px,"+(e.clientY-1.2)+"px)";
    var t=e.target;
    cur.classList.toggle("hovering",!!(t.closest&&t.closest("button,a,[role=button],.chip,.opt")));
    cur.classList.toggle("typing",!!(t.closest&&t.closest("input,textarea,select")));
  },{passive:true});
  addEventListener("pointerdown",function(){cur.classList.add("pressing");});
  addEventListener("pointerup",function(){cur.classList.remove("pressing");});
})();

/* ---------- reveal / jelly / count-up / section titles ---------- */
var revealIO=null;
function finishReveal(el){
  /* One-shot only: once the entrance animation ends, drop the composited
     layer (will-change) so scrolling text can never ghost/double-paint. */
  el.classList.add("rv-done");
  el.style.willChange="auto";
}
function revealNow(el){
  if(el.classList.contains("in"))return;
  el.classList.add("in");
  if(revealIO)revealIO.unobserve(el);
  /* Lecture theory is reading material: no transform/filter entrance at
     all (CSS fades it), so finish immediately and keep a single layer. */
  if(REDUCED||el.closest(".theory-wrap")){finishReveal(el);return;}
  el.addEventListener("animationend",function h(ev){
    if(ev.target!==el)return;
    el.removeEventListener("animationend",h);finishReveal(el);
  });
  /* Safety: if animationend never fires (hidden tab, interrupted paint),
     still release the layer shortly after the longest reveal. */
  setTimeout(function(){finishReveal(el);},1600);
}
function initReveals(root){
  if(window.__introActive){
    document.addEventListener("b1-intro-done",function h(){
      document.removeEventListener("b1-intro-done",h);initReveals(root);});
    return;}
  var els=(root||app).querySelectorAll(".rv:not(.in),.section-title:not(.in),.mission:not(.in)");
  if(REDUCED||!("IntersectionObserver" in window)){
    els.forEach(revealNow);return;}
  if(!revealIO)revealIO=new IntersectionObserver(function(entries){
    entries.forEach(function(en){if(en.isIntersecting)revealNow(en.target);});
  },{rootMargin:"0px 0px -20% 0px"});
  els.forEach(function(el){
    /* Theory sections reveal instantly (fade via CSS), never on scroll:
       a scroll-triggered transform under reading text is the ghost source. */
    if(el.closest(".theory-wrap"))revealNow(el);
    else revealIO.observe(el);
  });
  setTimeout(function(){els.forEach(function(el){
    var r=el.getBoundingClientRect();
    if(r.top<innerHeight*.8)revealNow(el);});},800);
}
function rv(personality,i,cap,per){
  var delay=Math.min(cap==null?460:cap,(i||0)*(per==null?80:per));
  return ' class="rv rv-'+personality+'" style="animation-delay:'+delay+'ms"';
}
function sectionTitle(title,sub){
  var words=title.split(" ").map(function(w,i){
    return '<span class="w" style="animation-delay:'+(i*110)+'ms">'+esc(w)+"</span>";}).join(" ");
  return '<div class="section-title"><div class="st-row"><span class="st-line"></span><h2>'+
    words+"</h2></div>"+(sub?'<p class="st-sub">'+esc(sub)+"</p>":"")+"</div>";
}
function countUps(root){
  if(window.__introActive){
    document.addEventListener("b1-intro-done",function h(){
      document.removeEventListener("b1-intro-done",h);countUps(root);});
    return;}
  (root||app).querySelectorAll("[data-count]:not([data-counted])").forEach(function(el){
    el.dataset.counted="1";
    var target=+el.dataset.count,suffix=el.dataset.suffix||"";
    if(REDUCED){el.textContent=target+suffix;return;}
    var t0=null;
    function step(t){if(!t0)t0=t;var p=Math.min(1,(t-t0)/1100);
      var e=1-Math.pow(1-p,3);
      el.textContent=Math.round(target*e)+suffix;
      if(p<1)requestAnimationFrame(step);}
    requestAnimationFrame(step);});
}
document.addEventListener("pointermove",function(e){
  if(!FINE||REDUCED)return;
  var el=e.target.closest&&e.target.closest(".glass");
  if(el&&S.view==="lecture")el=null; /* calm in theory/exercise */
  if(el){var r=el.getBoundingClientRect();
    el.style.setProperty("--jelly-x",((e.clientX-r.left)/r.width*100)+"%");
    el.style.setProperty("--jelly-y",((e.clientY-r.top)/r.height*100)+"%");}
},{passive:true});
function bindJelly(root){
  if(!FINE||REDUCED)return;
  if(S.view==="lecture")return; /* NO tilt in lecture theory/exercise */
  (root||app).querySelectorAll(".jelly").forEach(function(el){
    if(el.closest&&el.closest(".theory-wrap,#arenaBox"))return;
    if(el._jelly)return;el._jelly=true;
    el.addEventListener("pointermove",function(e){
      var r=el.getBoundingClientRect();
      var dx=(e.clientX-r.left)/r.width-.5,dy=(e.clientY-r.top)/r.height-.5;
      el.classList.remove("settle");el.classList.add("jelly-live");
      /* PC tilt halved vs previous values */
      el.style.transform="perspective(800px) translate("+(dx*6.5)+"px,"+(dy*5.5-3)+"px) "+
        "rotateX("+(-dy*3.5)+"deg) rotateY("+(dx*4.5)+"deg) scale("+(1.01+Math.max(Math.abs(dx),Math.abs(dy))*.019)+")";
      var swell=28,base=16;
      el.style.borderRadius=(dy<0&&dx<0?swell:base)+"px "+(dy<0&&dx>=0?swell:base)+"px "+
        (dy>=0&&dx>=0?swell:base)+"px "+(dy>=0&&dx<0?swell:base)+"px";
    });
    el.addEventListener("pointerleave",function(){
      el.classList.remove("jelly-live");
      el.style.transform="";el.style.borderRadius="";
      el.classList.add("settle");
      setTimeout(function(){el.classList.remove("settle");},740);
    });
  });
}
function afterRender(){
  initReveals(app);bindJelly(app);countUps(app);
}

/* ---------- data layer (unchanged wiring) ---------- */
var syncToastShown=false;
function dbFail(e){if(window.console)console.warn("sync:",e&&e.message);
  S.dbError="sync";
  if(!syncToastShown){syncToastShown=true;
    toast("Progress sync mein chhoti si rukawat hai — tumhara kaam device par safe hai, hum khud dobara try karenge.");}}
async function dbRetry(fn){var r=await fn();
  if(r&&r.error){await new Promise(function(res){setTimeout(res,900);});r=await fn();}
  if(r&&r.error)dbFail(r.error);else if(S.dbError&&!r.error){S.dbError=null;syncToastShown=false;}
  return r;}
function clearUserState(){
  /* Nothing from the previous account may leak into the next one on this
     device: raw rows, schedules, streak, resume and in-memory threads. */
  S.profile=null;S.progress={};S.attempts=[];S.errors=[];S.vocab={};S.activity={};
  S.arenaProgress={};S.schedule=null;S.schedules={};S.resume={view:"home",day:null};
  S.raw={progress:[],attempts:[],errors:[],vocab:[],arena:[],activity:[],resume:[]};
  S.dbError=null;S.day=null;gateState={};askThread=[];askCache={};askBusy=false;arena=null;OB=null;}
async function loadUserData(){
  clearUserState();
  if(!sb||!S.user)return;
  try{
    var uid=S.user.id;
    var fetchAll=function(){return Promise.all([
      sb.from("profiles").select("*").eq("id",uid).maybeSingle(),
      sb.from("day_progress").select("*").eq("user_id",uid),
      sb.from("attempts").select("*").eq("user_id",uid).order("created_at",{ascending:false}).limit(500),
      sb.from("error_list").select("*").eq("user_id",uid).eq("resolved",false).order("created_at",{ascending:false}).limit(100),
      sb.from("vocab_marks").select("*").eq("user_id",uid),
      sb.from("activity_days").select("*").eq("user_id",uid),
      sb.from("resume_state").select("*").eq("user_id",uid)
    ]);};
    var r=await fetchAll();
    if(r.some(function(x){return x.error;})){
      await new Promise(function(res){setTimeout(res,900);});r=await fetchAll();}
    for(var i=0;i<r.length;i++)if(r[i].error)throw r[i].error;
    S.profile=r[0].data;
    S.raw.progress=r[1].data||[];S.raw.attempts=r[2].data||[];
    S.raw.errors=r[3].data||[];S.raw.vocab=r[4].data||[];
    S.raw.activity=r[5].data||[];   /* own rows only (user_id filter + RLS) */
    S.raw.resume=r[6].data||[];     /* one row per level after migration */
    try{var ap=await sb.from("arena_progress").select("*").eq("user_id",uid);
      if(ap&&!ap.error&&ap.data)S.raw.arena=ap.data;
    }catch(e){/* arena_progress table not migrated yet: localStorage backup carries resume */}
    /* level + schedule: profile columns, local fallback, existing-user default */
    var localProf=null;
    try{localProf=JSON.parse(localStorage.getItem(localProfileKey())||"null");}catch(e){}
    var sched=(S.profile&&S.profile.schedule)||(localProf&&localProf.schedule)||null;
    S.schedules=(sched&&sched.levels)?sched.levels:(sched&&sched.level?{[sched.level]:sched}:{});
    var chosen=(S.profile&&S.profile.level)||(localProf&&localProf.level)||null;
    var hasData=S.raw.progress.length||S.raw.attempts.length;
    if(chosen&&CONTENT[chosen]){
      if(!S.schedules[chosen])S.schedules[chosen]=defaultSchedule(chosen);
      applyLevel(chosen);S.needsOnboarding=false;
    }else if(hasData){
      /* existing B1 user (Hamza): keep B1 + 11Dec-28Feb, no forced onboarding */
      if(!S.schedules.B1)S.schedules.B1=defaultSchedule("B1");
      applyLevel("B1");S.needsOnboarding=false;
    }else{
      applyLevel("B1");S.needsOnboarding=true;
    }
    if(!S.needsOnboarding)await markActivity();
  }catch(e){dbFail(e);}
  S.loaded=true;updateDocumentTitle();updateIntroIdentity();
}
async function markActivity(){
  var t=todayStr();if(S.activity[t]||!sb||!S.user)return;S.activity[t]=true;
  if(!S.raw.activity.some(function(r){return rowLevel(r)===S.level&&r.activity_date===t;}))
    S.raw.activity.push({user_id:S.user.id,level:S.level,activity_date:t});
  var r=await sb.from("activity_days").upsert(
    {user_id:S.user.id,level:S.level,activity_date:t});
  if(r&&r.error) /* pre-migration schema: legacy row (defaults to B1 later) */
    await sb.from("activity_days").upsert({user_id:S.user.id,activity_date:t});
}
async function saveResume(view,day){
  if(S.needsOnboarding)return;
  S.resume={view:view,day:day||null};
  S.raw.resume=(S.raw.resume||[]).filter(function(r){return rowLevel(r)!==S.level;});
  S.raw.resume.push({user_id:S.user?S.user.id:null,level:S.level,view:view,day:day||null});
  if(!sb||!S.user)return;
  var row={user_id:S.user.id,level:S.level,view:view,day:day||null,
    scroll_y:Math.round(scrollY),updated_at:new Date().toISOString()};
  var r=await sb.from("resume_state").upsert(row);
  if(r&&r.error){var copy=Object.assign({},row);delete copy.level;
    await sb.from("resume_state").upsert(copy);} /* pre-migration fallback */
}
async function dbWrite(table,row,op){
  if(!sb||!S.user)return null;
  var run=function(r){return op==="upsert"?sb.from(table).upsert(r):sb.from(table).insert(r);};
  var res=await run(row);
  if(res&&res.error&&row.level){var copy=Object.assign({},row);delete copy.level;res=await run(copy);}
  if(res&&res.error)dbFail(res.error);
  return res;
}
async function recordAttempt(day,ex,correct,given,marks){
  var exId=ex.id+"#"+(marks==null?(correct?1:0):marks);
  S.attempts.unshift({level:S.level,day:day,exercise_id:exId,concept:ex.concept,correct:correct,answer:given});
  S.raw.attempts.unshift(S.attempts[0]);
  if(!sb||!S.user)return;
  await dbWrite("attempts",{user_id:S.user.id,level:S.level,day:day,exercise_id:exId,
    concept:ex.concept,correct:correct,answer:String(given).slice(0,300)},"insert");
  if(!correct){
    var er={user_id:S.user.id,level:S.level,day:day,concept:ex.concept,prompt:ex.prompt,
      wrong_answer:String(given).slice(0,300),correct_answer:ex.answer,explanation:ex.explanation};
    S.errors.unshift(er);S.raw.errors.unshift(er);
    await dbWrite("error_list",er,"insert");
  }
}
function fmtMarks(m){m=+m||0;return (Math.round(m*10)/10).toString().replace(/\.0$/,"");}
function resultKey(day){return "mastermind-result-"+(S.user?S.user.id:"anon")+"-"+S.level+"-"+day;}
/* ---------- mid-arena resume/lock ----------
   Every answered question (and a first wrong try + hint state) is saved
   immediately: localStorage backup keyed user+day, plus Supabase
   arena_progress upsert when the table exists. Before the migration the
   upsert fails silently and localStorage alone carries the resume. */
function arenaKey(day){return "mastermind-arena-"+(S.user?S.user.id:"anon")+"-"+S.level+"-"+day;}
function loadArenaLocal(day){
  try{var v=JSON.parse(localStorage.getItem(arenaKey(day))||"null");
    if(!v&&S.level==="B1")v=JSON.parse(localStorage.getItem(
      "b1-arena-progress-"+(S.user?S.user.id:"anon")+"-"+day)||"null");
    return v;}catch(e){return null;}}
function savedArena(day){
  var local=loadArenaLocal(day),remote=S.arenaProgress&&S.arenaProgress[day];
  if(local&&remote&&remote.state)
    return (remote.updated_at||"")>(local.updatedAt||"")?remote.state:local;
  return local||(remote?remote.state:null);}
function persistArena(day,state){
  state.updatedAt=new Date().toISOString();
  try{localStorage.setItem(arenaKey(day),JSON.stringify(state));}catch(e){}
  if(S.arenaProgress)S.arenaProgress[day]={state:state,updated_at:state.updatedAt};
  if(sb&&S.user){try{
    var r=sb.from("arena_progress").upsert({user_id:S.user.id,level:S.level,day:day,
      idx:state.idx||0,state:state,updated_at:state.updatedAt});
    if(r&&r.then)r.then(function(res){
      if(res&&res.error)sb.from("arena_progress").upsert({user_id:S.user.id,day:day,
        idx:state.idx||0,state:state,updated_at:state.updatedAt}).then(function(){},function(){});
    },function(){});
  }catch(e){/* pre-migration: localStorage backup already saved */}}}
function clearArena(day){
  try{localStorage.removeItem(arenaKey(day));}catch(e){}
  if(S.arenaProgress)delete S.arenaProgress[day];
  if(sb&&S.user){try{
    var r=sb.from("arena_progress").delete().eq("user_id",S.user.id).eq("level",S.level).eq("day",day);
    if(r&&r.then)r.then(function(){},function(){});
  }catch(e){}}}
function arenaSnapshot(){
  return {day:arena.day,idx:arena.idx,marks:arena.marks,solved:arena.solved,
    firstTry:arena.firstTry,secondTry:arena.secondTry,unsolved:arena.unsolved,
    perType:arena.perType,tries:arena.tries||0,wrongGiven:arena.wrongGiven||null,
    answers:arena.answers||[]};}
function dedupedAttempts(){
  var seen={},out=[];
  for(var i=S.attempts.length-1;i>=0;i--){var a=S.attempts[i];
    if(!a.day||(S.level==="B1"&&a.day===1))continue;
    var base=String(a.exercise_id||"").split("#")[0],k=a.day+"|"+base;
    if(seen[k])continue;seen[k]=true;out.push(a);}
  return out;
}
function attemptMarks(a){
  var parts=String(a.exercise_id||"").split("#");
  if(parts.length>1&&!isNaN(+parts[1]))return +parts[1];
  return a.correct?1:0;
}
function resultOf(day){
  var p=S.progress[day];
  if(p&&p.arena_detail&&p.arena_detail.total)return p.arena_detail;
  try{var local=JSON.parse(localStorage.getItem(resultKey(day))||"null");
    if(!local&&S.level==="B1")local=JSON.parse(localStorage.getItem(
      "b1-result-"+(S.user?S.user.id:"anon")+"-"+day)||"null");
    if(local&&local.total)return local;}catch(e){}
  var mine=dedupedAttempts().filter(function(a){return a.day===day;});
  var total=(C.AUTHORED[day]?C.AUTHORED[day].arena.length:(p&&p.arena_total)||0);
  if(mine.length&&total&&(mine.length>=total||(p&&p.status==="completed"))){
    var kinds={};if(C.AUTHORED[day])C.AUTHORED[day].arena.forEach(function(q){kinds[q.id]=q.kind;});
    var d={marks:0,total:total,solved:0,firstTry:0,secondTry:0,unsolved:0,perType:{}};
    mine.forEach(function(a){var m=attemptMarks(a);d.marks+=m;
      if(m===1){d.solved++;d.firstTry++;}else if(m===0.5){d.solved++;d.secondTry++;}
      else d.unsolved++;
      var kind=kinds[String(a.exercise_id||"").split("#")[0]]||"mcq";
      d.perType[kind]=d.perType[kind]||{marks:0,total:0};
      d.perType[kind].marks+=m;d.perType[kind].total++;});
    return d;
  }
  if(p&&p.status==="completed"&&p.arena_total)
    return {marks:p.arena_score||0,total:p.arena_total,solved:p.arena_score||0,
      firstTry:p.arena_score||0,secondTry:0,unsolved:Math.max(0,p.arena_total-(p.arena_score||0)),perType:{}};
  return null;
}
async function completeDay(day,marks,total,detail){
  var existing=S.progress[day];
  if(existing&&existing.status==="completed"){clearArena(day);return resultOf(day);}
  detail=detail||{marks:marks,total:total,solved:marks,firstTry:marks,secondTry:0,
    unsolved:Math.max(0,total-marks),perType:{}};
  S.progress[day]={level:S.level,day:day,status:"completed",arena_score:marks,arena_total:total,arena_detail:detail};
  S.raw.progress=S.raw.progress.filter(function(r){return !(rowLevel(r)===S.level&&r.day===day);});
  S.raw.progress.push(S.progress[day]);
  try{localStorage.setItem(resultKey(day),JSON.stringify(detail));}catch(e){}
  clearArena(day);
  if(!sb||!S.user)return detail;
  var row={user_id:S.user.id,level:S.level,day:day,status:"completed",arena_score:marks,arena_total:total,
    arena_detail:detail,completed_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  var r=await dbWrite("day_progress",row,"upsert");
  if(r&&r.error){
    /* older live schema without arena_detail / numeric score: basic row,
       exact marks still derivable from attempts exercise_id suffix */
    var basic={user_id:S.user.id,level:S.level,day:day,status:"completed",
      arena_score:Math.round(marks),arena_total:total,
      completed_at:row.completed_at,updated_at:row.updated_at};
    await dbWrite("day_progress",basic,"upsert");
  }
  return detail;
}
async function markVocab(day,word,known){
  var key=day+"|"+word,cur=S.vocab[key]||{box:1};
  var box=known?Math.min(5,(cur.box||1)+1):1;
  var due=new Date();due.setDate(due.getDate()+(known?[1,2,4,7,14][box-1]:0));
  var row={user_id:S.user?S.user.id:null,level:S.level,day:day,word:word,known:known,box:box,
    due_at:due.toISOString().slice(0,10),updated_at:new Date().toISOString()};
  S.vocab[key]=row;
  S.raw.vocab=S.raw.vocab.filter(function(r){return !(rowLevel(r)===S.level&&r.day===day&&r.word===word);});
  S.raw.vocab.push(row);
  if(!sb||!S.user)return;
  await dbWrite("vocab_marks",row,"upsert");
}
function completedCount(){return Object.keys(S.progress).filter(function(d){return S.progress[d].status==="completed";}).length;}
function currentDay(){for(var d=1;d<=totalDays();d++)if(!S.progress[d]||S.progress[d].status!=="completed")return d;return totalDays();}
function streak(){var n=0,d=new Date();
  if(!S.activity[todayStr()])d.setDate(d.getDate()-1);
  while(true){var k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    if(S.activity[k]){n++;d.setDate(d.getDate()-1);}else break;}
  return n;}
function arenaAttempts(){return dedupedAttempts();}
function accuracy(){var a=arenaAttempts();return a.length?
  Math.round(a.filter(function(x){return x.correct;}).length/a.length*100):0;}
function vocabKnownCount(){
  var n=0;
  Object.keys(C.AUTHORED).forEach(function(day){
    if(!S.progress[day]||S.progress[day].status!=="completed")return;
    C.AUTHORED[day].vocab.forEach(function(w){
      var m=S.vocab[day+"|"+w[0]];if(m&&m.known)n++;});});
  return n;
}
function vocabTotalCount(){
  var n=0;
  Object.keys(C.AUTHORED).forEach(function(day){
    if(S.progress[day]&&S.progress[day].status==="completed")
      n+=C.AUTHORED[day].vocab.length;});
  return n;
}
function displayName(){return (S.profile&&S.profile.display_name)||
  (S.user&&S.user.user_metadata&&S.user.user_metadata.display_name)||
  (S.user?S.user.email.split("@")[0]:"Student");}

/* ---------- auth ---------- */
var authMode="login",authNotice="";
function validEmail(e){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);}
function pwScore(p){var s=0;if(p.length>=8)s++;if(p.length>=12)s++;
  if(/[a-z]/.test(p)&&/[A-Z]/.test(p))s++;if(/\d/.test(p))s++;if(/[^A-Za-z0-9]/.test(p))s++;return s;}
function fieldErr(id,msg){var i=document.getElementById(id),e=document.getElementById(id+"-err");
  if(i)i.setAttribute("aria-invalid",msg?"true":"false");
  if(e){e.textContent=msg||"";e.classList.toggle("show",!!msg);}return !msg;}
function authView(){
  updateDocumentTitle();
  var signup=authMode==="signup";
  app.innerHTML='<div class="view-enter auth-wrap">'+
   '<div class="eyebrow">Mission Far from Home</div>'+
   '<h1>Mission <em style="font-style:italic">Far from Home</em></h1><p class="lede">A1–B2 Mastermind — Goethe Deutsch system. Login karo, apna level choose karo; tumhari progress, streak, errors aur vocab sirf tumhari.</p>'+
   '<div class="glass glass-strong feature" style="margin-top:22px">'+
   '<div class="tabs" role="tablist"><button type="button" class="chip" data-auth="login" data-active="'+(!signup)+'">Log in</button>'+
   '<button type="button" class="chip" data-auth="signup" data-active="'+signup+'">Sign up</button></div>'+
   (authNotice?'<div class="notice" role="status">'+esc(authNotice)+"</div>":"")+
   '<form id="authForm" novalidate>'+
   (signup?'<label class="f" for="name">Display name</label><input id="name" type="text" autocomplete="name" placeholder="Your name" />'+
     '<div class="err" id="name-err"></div>':"")+
   '<label class="f" for="email">Email</label><input id="email" type="email" autocomplete="email" placeholder="you@example.com" />'+
   '<div class="err" id="email-err"></div>'+
   '<label class="f" for="password">Password</label><input id="password" type="password" autocomplete="'+(signup?"new-password":"current-password")+'" placeholder="'+(signup?"Kam az kam 8 characters":"Your password")+'" />'+
   (signup?'<div class="strength"><i id="pwBar"></i></div><small class="dim" id="pwHint">8+ characters, bare/chhote letters, number aur symbol best hai.</small>':"")+
   '<div class="err" id="password-err"></div>'+
   (signup?'<label class="f" for="confirm">Confirm password</label><input id="confirm" type="password" autocomplete="new-password" placeholder="Password dobara likho" />'+
     '<div class="err" id="confirm-err"></div>':"")+
   '<button class="btn btn-solid" id="authBtn" type="submit" style="width:100%;margin-top:22px">'+
     (signup?"Create account":"Log in")+"</button>"+
   '<div class="err" id="form-err" style="text-align:center"></div></form>'+
   (signup?"":'<p style="text-align:center;margin:14px 0 0"><a href="#" id="forgot">Password bhool gaye?</a></p>')+
   "</div><p style='text-align:center'><small class='dim'>Har user ki progress, streak aur errors sirf usi ke account mein rehte hain.</small></p></div>";
  app.querySelectorAll("[data-auth]").forEach(function(b){b.onclick=function(){authMode=b.dataset.auth;authNotice="";authView();};});
  var pw=document.getElementById("password");
  if(signup)pw.addEventListener("input",function(){var s=pwScore(pw.value),bar=document.getElementById("pwBar");
    bar.style.width=(s*20)+"%";bar.className=s>=3?"ok":"";
    document.getElementById("pwHint").textContent=
      ["Bohat kamzor","Kamzor","Theek hai","Strong","Bohat strong","Excellent"][s]+" — 8+ characters lazmi hain.";});
  var fg=document.getElementById("forgot");
  if(fg)fg.onclick=async function(ev){ev.preventDefault();
    var email=document.getElementById("email").value.trim();
    if(!validEmail(email)){fieldErr("email","Pehle sahi email likho, phir reset link bhejte hain.");return;}
    if(!sb){toast("Connection issue hai — internet check karke dobara try karo.");return;}
    var r=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
    authNotice=r.error?("Reset link nahi gaya: "+r.error.message):"Password reset link tumhare email par bhej diya hai — inbox check karo.";
    authView();};
  document.getElementById("authForm").onsubmit=async function(ev){
    ev.preventDefault();
    var email=document.getElementById("email").value.trim(),pass=pw.value,ok=true;
    ok=fieldErr("email",validEmail(email)?"":"Sahi email likho, maslan you@example.com")&&ok;
    ok=fieldErr("password",pass.length>=8?"":"Password kam az kam 8 characters ka hona chahiye.")&&ok;
    var name="";
    if(signup){
      name=document.getElementById("name").value.trim();
      ok=fieldErr("name",name.length>=2?"":"Display name likho (2+ characters).")&&ok;
      var conf=document.getElementById("confirm").value;
      ok=fieldErr("confirm",conf===pass?"":"Dono passwords match nahi kar rahe.")&&ok;
    }
    if(!ok)return;
    if(!sb){fieldErr("form","Connection issue hai — internet check karke refresh karo.");return;}
    var btn=document.getElementById("authBtn");btn.disabled=true;btn.classList.add("is-loading");btn.setAttribute("aria-busy","true");
    btn.textContent=signup?"Account ban raha hai…":"Login ho raha hai…";
    try{
      if(signup){
        var r=await sb.auth.signUp({email:email,password:pass,
          options:{data:{display_name:name},emailRedirectTo:location.origin+location.pathname}});
        if(r.error)throw r.error;
        if(r.data.user&&!r.data.session){
          authMode="login";
          authNotice="Account ban gaya! Email confirmation link "+email+" par bheja hai — inbox (aur spam) check karke link par click karo, phir yahan login karo.";
          authView();return;
        }
        toast("Welcome to A1\u2013B2 Mastermind!");
      }else{
        var r2=await sb.auth.signInWithPassword({email:email,password:pass});
        if(r2.error)throw r2.error;
        toast("Welcome back!");
      }
    }catch(e){
      var m=(e&&e.message)||"Kuch ghalat ho gaya.";
      if(/invalid login credentials/i.test(m))m="Email ya password ghalat hai.";
      if(/email not confirmed/i.test(m))m="Email confirm nahi hua — inbox mein confirmation link par click karo.";
      if(/already registered/i.test(m))m="Ye email pehle se registered hai — Log in karo.";
      fieldErr("form",m);btn.disabled=false;btn.classList.remove("is-loading");btn.removeAttribute("aria-busy");
      btn.textContent=signup?"Create account":"Log in";
    }
  };
  afterRender();
}
async function logout(){if(sb)await sb.auth.signOut();S.user=null;clearUserState();S.loaded=false;
  document.body.classList.remove("arena-active");render();}

/* ---------- home ---------- */
function missionCard(){
  var done=completedCount(),cur=currentDay(),pct=Math.round(done/totalDays()*100);
  var resumeDay=cur; /* home CTA = next incomplete day */
  var letters=String(displayName()||"Student").trim().toUpperCase().slice(0,12)
    .split("").map(function(ch,i){
    return '<span class="ltr" style="animation-delay:'+(250+i*90)+'ms">'+
      esc(ch===" "?"\u00a0":ch)+"</span>";}).join("");
  return '<div class="mission-wrap"><button type="button" class="glass glass-strong mission jelly" '+
   'data-go="lecture" data-day="'+resumeDay+'" aria-label="Mission ID — resume Day '+resumeDay+'">'+
   '<span class="mission-top"><span class="mt-l">'+icon("plane")+"Mission ID · Goethe "+S.level+"</span>"+
   '<span class="gate-pill">Gate '+S.level+' · Seat 1A</span></span>'+
   '<span class="mission-photo" style="display:block"><img src="assets/mission.jpg" alt="Mission — Pakistan to Deutschland" />'+
   '<svg class="route-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+
   '<path d="M3 97 C32 93 68 58 96 11" fill="none" stroke="#2dd4bf" stroke-width="1.2" stroke-dasharray="4 3.2" opacity=".9"/>'+
   '<circle cx="3" cy="97" r="2.2" fill="#ff7a18"/><circle cx="96" cy="11" r="2.2" fill="#2dd4bf"/></svg>'+
   '<span class="shade"></span>'+
   '<span class="mission-nameblock"><span class="mission-name">'+letters+"</span>"+
   '<span class="mission-sub" style="display:block">Mission Far from Home</span></span></span>'+
   '<span class="mission-body" style="display:block">'+
   '<span class="route"><span>Home</span><span class="line"><span class="plane-badge">'+icon("plane")+"</span></span><span>Deutschland</span></span>"+
   '<span class="mission-stats" style="display:grid">'+
   '<span class="mission-stage" style="animation-delay:1.1s"><span>Current day</span><b>Day <span data-count="'+cur+'">0</span>/'+totalDays()+'</b></span>'+
   '<span class="mission-stage" style="animation-delay:1.22s"><span>Completed</span><b><span data-count="'+done+'">0</span> days</b></span>'+
   '<span class="mission-stage" style="animation-delay:1.34s"><span>Open errors</span><b data-count="'+S.errors.length+'">0</b></span></span>'+
   '<span class="progress mission-stage" style="display:block;animation-delay:1.3s"><i style="width:'+pct+'%"></i></span>'+
   '<span class="board-row mission-stage" style="display:flex;animation-delay:1.45s">'+
   '<span class="bl">'+(isDateLocked(resumeDay)?"Day "+resumeDay+" · "+unlockLabel(resumeDay)
     :"Next lecture — Day "+resumeDay)+"</span>"+
   '<span class="board">'+(isDateLocked(resumeDay)?"View":"Board")+' '+icon("arrow")+"</span></span>"+
   "</span></button></div>";
}
function homeHeader(){
  return '<header id="topbar"><div class="topbar-pill">'+
   '<span class="topbar-tile">'+icon("exam")+"</span>"+
   '<span class="topbar-title">Mission <em>Far from Home</em></span>'+
   '<span class="topbar-streak">🔥 '+streak()+"/"+totalDays()+"</span>"+
   '<button type="button" class="topbar-dash" data-go="dashboard" aria-label="Dashboard">'+icon("dashboard")+"</button>"+
   "</div></header>";
}
function homeView(){
  var done=completedCount(),cur=currentDay(),pct=Math.round(done/totalDays()*100);
  var resumeDay=cur; /* home CTA = next incomplete day (Resume nav still uses saved position) */
  var circ=2*Math.PI*52;
  var words=["Präteritum","Relativsätze","Konjunktiv II","Passiv","Genitiv","Meinung äußern",
    "Hören","Schreiben","Sprechen","Lesen","Wortschatz","Grammatik","Deutschland","Ausbildung"];
  var track=words.concat(words).map(function(w){
    return "<span>"+w+" <b>●</b></span>";}).join("");
  var examCards=C.EXAM_MODULES.map(function(m,i){
    var ic={Lesen:"lectures",Hören:"headphones",Schreiben:"pen",Sprechen:"mic"}[m.name]||"exam";
    return '<section class="glass list-card feature-card jelly rv rv-tilt" style="animation-delay:'+(i*80)+'ms">'+
     '<span class="icon-tile">'+icon(ic)+"</span><h3>"+esc(m.name)+"</h3>"+
     '<p><strong style="color:var(--teal)">'+esc(m.time)+"</strong> · "+esc(m.detail)+"</p>"+
     "<p>"+esc(m.note)+"</p></section>";}).join("");
  var how=[["lectures","Deep theory pehle","Har lecture standalone topic introduction se shuru — kya hai, kyun hai, kab use hota hai. Phir din ka slice, system aur WHY."],
    ["shield","Confusion Gate","Theory ke baad seedha sawal: koi confusion baaki hai? Clear ho to arena, warna pehle Any Doubt."],
    ["target","16-question arena","MCQ, fill-in, sentence builder, conversion — har ghalti error list mein, taake drill targeted ho."]];
  /* Explore grid — exact Space section, level-aware (A2 65 / B1 80) */
  var saved=S.resume||{},resumeLabel,resumeGo,resumeDayAttr="";
  var viewLabels={home:"Home",roadmap:"Roadmap",lectures:"Lectures",exam:"Exam Preparation",
    vocab:"Vocabulary Vault",docs:"Documents",dashboard:"Dashboard",assistant:"AI Assistant",
    profile:"Profile",onboarding:"Schedule setup"};
  if(saved.view==="lecture"&&saved.day){resumeLabel="Day "+saved.day+" \u2014 "+C.ROADMAP[saved.day-1];resumeGo="resume";}
  else if(saved.view&&saved.view!=="home"&&saved.view!=="resume"&&viewLabels[saved.view]){
    resumeLabel=viewLabels[saved.view];resumeGo="resume";}
  else{resumeLabel="Day "+resumeDay+" \u2014 "+C.ROADMAP[resumeDay-1];
    resumeGo="lecture";resumeDayAttr=' data-day="'+resumeDay+'"';}
  var explore=[
    ["lectures","lectures","Lectures \u2014 All "+totalDays(),"Poori lecture library","Open",""],
    ["roadmap","map",totalDays()+"-Day Roadmap","Day 1 se Day "+totalDays()+" tak","Open",""],
    ["exam","target","Exam Preparation","H\u00f6ren player \u00b7 Schreiben checker \u00b7 4 modules","Open",""],
    ["vocab","vocab","Vocabulary Vault","Flashcards + spaced repetition + audio","Open",""],
    ["docs","file","Documents","Roadmap, cheat sheets, phrase bank","Open",""],
    ["dashboard","dashboard","Dashboard","Progress, errors, gap map","Open",""],
    ["assistant","bot","AI Assistant","Continuous chat + Ask Muse","Open",""],
    [resumeGo,"history","Start where you left",resumeLabel,"Resume",resumeDayAttr]];
  var next=[];for(var d=cur;d<Math.min(totalDays(),cur+3)+1;d++)next.push(d);
  app.innerHTML='<div class="view-enter">'+homeHeader()+
   '<section class="hero"><div class="rv rv-left">'+
   '<span class="briefing-pill">✨ Goethe-Zertifikat "+S.level+" · "+totalDays()+" days · '+dayDate(1)+" → "+dayDate(totalDays())+"</span>"+
   "<h1>Mission<span class='l2'>Far from Home</span></h1>"+
   '<p class="hero-tag">kein Fluff, nur Fortschritt —</p>'+
   '<p class="lede">'+totalDays()+' din, ek system: deep theory, Confusion Gate, 16-question arena. '+
   (isDateLocked(cur)?'Tumhara next lecture <strong style="color:var(--teal)">Day '+cur+' — '+esc(C.ROADMAP[cur-1])+
     "</strong> tumhare schedule par <strong>"+dayDate(cur)+"</strong> ko unlock hoga."
     :'Aaj <strong style="color:var(--teal)">Day '+cur+' — '+esc(C.ROADMAP[cur-1])+
     "</strong> hai — roz ek qadam Deutschland ki taraf.")+"</p>"+
   '<div class="hero-ctas"><button class="btn btn-cta" data-go="lecture" data-day="'+resumeDay+'">'+
     icon("resume")+(isDateLocked(resumeDay)?"Day "+resumeDay+" · "+unlockLabel(resumeDay)
       :"Continue Day "+resumeDay)+"</button>"+
   '<button class="btn btn-ghost" data-go="roadmap">The '+totalDays()+'-day journey '+icon("arrow")+"</button></div>"+
   '<div class="stat-pills">'+
   '<span class="stat-pill">'+icon("target")+"<b>"+arenaAttempts().length+"</b> exercise attempts</span>"+
   '<span class="stat-pill">'+icon("check")+"<b>"+accuracy()+"%</b> accuracy</span>"+
   '<span class="stat-pill">'+icon("vocab")+"<b>"+vocabKnownCount()+"/"+vocabTotalCount()+"</b> vocab known</span>"+
   '<span class="stat-pill">'+icon("flame")+"<b>"+streak()+"</b> din streak</span></div>"+
   "</div>"+missionCard()+"</section>"+
   (S.dbError?'<div class="notice warn">Progress sync mein chhoti si rukawat hai — pareshan na ho, tumhara kaam safe hai. '+
     '<button class="btn btn-ghost" id="syncRetry" style="min-height:44px">Dobara try karo</button></div>':"")+
   '<section class="glass glass-strong continue-card jelly rv rv-rise">'+
   '<div class="ring-wrap"><svg width="144" height="144" viewBox="0 0 144 144">'+
   '<circle class="ring-bg" cx="72" cy="72" r="52"/>'+
   '<circle class="ring-fg" cx="72" cy="72" r="52" stroke-dasharray="'+circ+'" stroke-dashoffset="'+(circ*(1-done/totalDays()))+'"/></svg>'+
   '<div class="ring-centre"><b data-count="'+pct+'" data-suffix="%">0%</b><span>'+done+'/"+totalDays()+" days</span></div></div>'+
   '<div class="continue-main"><div class="eyebrow">'+
   (isDateLocked(resumeDay)?"Scheduled next lecture":"Next incomplete day")+'</div>'+
   '<h2 style="margin:4px 0">Day '+resumeDay+" — "+esc(C.ROADMAP[resumeDay-1])+"</h2>"+
   '<p style="color:var(--dim);margin:0 0 16px">'+dayDate(resumeDay)+" · "+esc(phaseOf(resumeDay).name)+
   (isDateLocked(resumeDay)?". Ye lecture tumhare schedule par isi date ko unlock hoga — chaho to lecture page se early unlock kar sakte ho."
     :". Theory open hai, gate clear karo, arena khelo.")+"</p>"+
   '<div style="display:flex;gap:10px;flex-wrap:wrap">'+
   '<button class="btn btn-solid" data-go="lecture" data-day="'+resumeDay+'">'+
   (isDateLocked(resumeDay)?"Unlock details":"Open lecture")+' '+icon("arrow")+"</button>"+
   (S.level==="B1"?'<button class="btn btn-ghost" data-go="lecture" data-day="1">Day 1 Diagnostic</button>'
     :'<button class="btn btn-ghost" data-go="roadmap">Roadmap dekho</button>')+
   '</div></div></section>'+
   '<div class="marquee rv rv-clip" aria-hidden="true"><div class="marquee-track">'+track+"</div></div>"+
   sectionTitle("Goethe "+S.level+" Exam","Chaar modules, har ek 60/100 alag. Koi compensation nahi — system isi hisaab se bana hai.")+
   '<div class="grid cols4">'+examCards+"</div>"+
   sectionTitle("How Every Lecture Works","Teen steps, har din, bina shortcut ke.")+
   '<div class="grid cols3">'+how.map(function(h,i){
     return '<section class="glass list-card feature-card jelly rv rv-cascade" style="animation-delay:'+(i*80)+'ms">'+
      '<span class="icon-tile">'+icon(h[0])+"</span><h3>"+h[1]+"</h3><p>"+h[2]+"</p></section>";}).join("")+"</div>"+
   sectionTitle("Explore","Poora system ek nazar mein \u2014 jahan se chaho shuru karo.")+
   '<div class="grid explore-grid">'+
   explore.map(function(x,i){
     return '<button type="button" class="glass list-card explore-card jelly rv rv-swing" style="animation-delay:'+Math.min(460,i*65)+'ms" data-go="'+x[0]+'"'+x[5]+'>'+
      '<span class="icon-tile">'+icon(x[1])+'</span><span class="explore-t">'+esc(x[2])+
      '</span><span class="explore-s">'+esc(x[3])+'</span><span class="explore-open">'+x[4]+' '+icon("arrow")+"</span></button>";}).join("")+
   "</div>"+
   sectionTitle("Next Lectures","Aane wale din — tayyar raho.")+
   '<div class="grid cols4">'+next.map(function(d,i){
     var p=S.progress[d],isDone=p&&p.status==="completed";
     return '<button type="button" class="glass list-card next-card jelly rv rv-row" style="animation-delay:'+Math.min(520,i*65)+'ms" data-go="lecture" data-day="'+d+'">'+
      '<span style="display:flex;align-items:center;gap:10px"><span class="icon-tile sm">'+icon("calendar")+'</span>'+
      '<span class="nc-s">'+dayDate(d)+'</span></span>'+
      '<span class="nc-day">Day '+d+" · "+esc(phaseOf(d).name)+(isDone?" · done ✓":"")+'</span>'+
      '<span class="nc-t" style="display:block">'+esc(C.ROADMAP[d-1])+"</span>"+
      '<span class="explore-open">'+(isDateLocked(d)?unlockLabel(d):"Lecture kholo")+' '+icon("arrow")+"</span></button>";}).join("")+"</div>"+
   sectionTitle("Four Phases","Bridge se exam tak — har phase ka apna kaam.")+
   '<div class="grid cols4">'+C.PHASES.map(function(p,i){
     var pd=0;for(var d=p.from;d<=p.to;d++)if(S.progress[d]&&S.progress[d].status==="completed")pd++;
     return '<section class="glass list-card feature-card phase-card jelly rv rv-scale" style="animation-delay:'+(i*80)+'ms">'+
      '<span class="ghost-num">'+p.id+"</span>"+
      '<span style="display:flex;align-items:center;justify-content:space-between"><span class="icon-tile">'+icon("roadmap")+'</span>'+
      '<strong style="color:var(--teal)">'+pd+"/"+(p.to-p.from+1)+'</strong></span>'+
      '<div class="eyebrow" style="margin-top:12px">Phase '+p.id+" · "+p.range+"</div><h3>"+esc(p.name)+"</h3>"+
      "<p>"+esc(p.tagline)+'</p><div class="progress" style="margin:14px 0 8px"><i style="width:'+
      Math.round(pd/(p.to-p.from+1)*100)+'%"></i></div>'+
      '<strong style="color:var(--teal)">'+pd+" / "+(p.to-p.from+1)+" done</strong></section>";}).join("")+"</div>"+
   sectionTitle("Mission Control","Streak, errors aur vocab — sab nazar mein.")+
   '<div class="grid cols3">'+
   '<section class="glass list-card feature-card jelly rv rv-rise"><span class="icon-tile">'+icon("flame")+
     "</span><h3>"+streak()+' din streak</h3><p>Roz ka ek qadam. Chain mat todo.</p></section>'+
   '<section class="glass list-card feature-card jelly rv rv-rise" style="animation-delay:80ms"><span class="icon-tile">'+icon("list")+
     "</span><h3>"+S.errors.length+' open errors</h3><p>Har ghalti drill ke liye save hai — Dashboard se dekho.</p></section>'+
   '<section class="glass list-card feature-card jelly rv rv-rise" style="animation-delay:160ms"><span class="icon-tile">'+icon("vocab")+
     "</span><h3>"+vocabKnownCount()+"/"+vocabTotalCount()+
     ' vocab known</h3><p>Spaced repetition schedule khud banta hai.</p></section></div>'+
   '<footer class="glass home-footer rv rv-fade"><h2 style="margin:0">Mission <em>Far from Home</em></h2>'+
   '<div class="hf-t">Jeden Tag ein Schritt.</div>'+
   "<p>Gujranwala → Deutschland · Goethe-Zertifikat "+S.level+" · "+totalDays()+" Tage</p>"+
   '<p style="display:flex;gap:9px;flex-wrap:wrap;justify-content:center;margin-top:16px">'+
   [["roadmap","Roadmap"],["lectures","Lectures"],["exam","Exam"],["vocab","Vocab"],["docs","Documents"]].map(function(x){
     return '<button type="button" class="chip" data-go="'+x[0]+'">'+x[1]+"</button>";}).join("")+"</p></footer>"+
   "</div>";
  var sr=document.getElementById("syncRetry");
  if(sr)sr.onclick=async function(){sr.disabled=true;sr.textContent="Try ho raha hai…";
    await loadUserData();render();};
  bindGo(app);afterRender();updateHeader();
}

/* ---------- lectures ---------- */
var lecPhase=0;
function lecCard(day,i){
  var p=S.progress[day],isDone=p&&p.status==="completed",locked=isDateLocked(day);
  return '<button type="button" class="glass list-card lec-card jelly rv rv-row'+(isDone?" done":locked?" locked":"")+
   '" style="animation-delay:'+Math.min(520,(i%12)*65)+'ms" data-go="lecture" data-day="'+day+'">'+
   '<span class="lc-top"><span class="icon-tile sm">'+icon(isDone?"check":locked?"shield":"lectures")+"</span>"+
   '<span class="lc-date">'+dayDate(day)+"</span></span>"+
   '<span class="lc-eyebrow">Day '+day+" · Lecture</span>"+
   '<span class="lc-t">'+esc(C.ROADMAP[day-1])+"</span>"+
   '<span class="lc-status'+(isDone?" done":locked?" locked":"")+'">'+
   (isDone?icon("check")+"Completed"+(resultOf(day)?" · "+fmtMarks(resultOf(day).marks)+"/"+resultOf(day).total+" marks":"")
      :locked?icon("shield")+unlockLabel(day)
      :((S.level==="B1"&&day===1)?"Start diagnostic":C.AUTHORED[day]?"Open full lecture":"Locked · tayyar ho raha hai"))+"</span></button>";
}
function lecturesView(){
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Library · saare open</div>'+
   "<h1>Lectures — All "+totalDays()+"</h1>"+
   '<p class="lede">Har lecture tumhare apne schedule ki date par unlock hota hai. Past-due lectures catch-up ke liye open rehte hain; future lecture chaho to us ke page se early unlock kar sakte ho.</p>'+
   '<div class="search-pill">'+icon("search")+
   '<input id="lecSearch" type="text" placeholder="Lecture search karo… (maslan Passiv)" aria-label="Search lectures" /></div>'+
   '<div class="phase-chips" id="phaseChips">'+
   '<button type="button" class="chip" data-phase="0" data-active="'+(lecPhase===0)+'">All '+totalDays()+'</button>'+
   C.PHASES.map(function(p){return '<button type="button" class="chip" data-phase="'+p.id+
     '" data-active="'+(lecPhase===p.id)+'">Phase '+p.id+" · "+p.range+"</button>";}).join("")+
   '</div><div id="lecList"></div></div>';
  var list=document.getElementById("lecList");
  function draw(q){
    var html="",any=false;
    C.PHASES.forEach(function(p){
      if(lecPhase&&lecPhase!==p.id)return;
      var cards="",i=0;
      for(var d=p.from;d<=p.to;d++){
        if(q&&C.ROADMAP[d-1].toLowerCase().indexOf(q)<0)continue;
        cards+=lecCard(d,i++);}
      if(cards){any=true;
        html+=sectionTitle("Phase "+p.id+" — "+p.name,p.range+" · "+p.tagline)+
          '<div class="grid cols4">'+cards+"</div>";}});
    list.innerHTML=any?html:'<p style="color:var(--dim);margin-top:28px">Koi lecture match nahi hua.</p>';
    bindGo(list);initReveals(list);bindJelly(list);
  }
  draw("");
  document.getElementById("lecSearch").addEventListener("input",function(e){
    draw(e.target.value.trim().toLowerCase());});
  app.querySelectorAll("[data-phase]").forEach(function(b){
    b.onclick=function(){lecPhase=+b.dataset.phase;lecturesView();};});
  afterRender();
}

/* ---------- roadmap ---------- */
function roadmapView(){
  var cur=currentDay();
  app.innerHTML='<div class="view-enter roadmap-wrap"><div class="eyebrow">'+totalDays()+' Days · '+
   dayDate(1)+" → "+dayDate(totalDays())+"</div><h1>Roadmap</h1>"+
   '<p class="lede">'+C.PHASES.map(function(p){return "Phase "+p.id+" "+esc(p.name);}).join(", ")+
   '. Har module 60/100 alag chahiye.</p>'+
   (S.schedule&&S.schedule.paceWarning?'<p class="cue-box"><strong>Pace warning:</strong> '+
     esc(S.schedule.paceWarning)+'</p>':"")+
   (overdueDays()?'<p class="cue-box"><strong>Catch-up:</strong> '+overdueDays()+
     ' lecture(s) apni date se peeche hain — wo open hain, schedule khud shift nahi hua. '+
     'Chaho to <button type="button" class="btn btn-ghost" data-go="profile" style="min-height:40px">Profile se reschedule karo</button></p>':"")+
   '<div class="phase-chips">'+C.PHASES.map(function(p){
     return '<a class="chip" href="#phase-'+p.id+'" style="text-decoration:none">Phase '+p.id+" · "+p.range+"</a>";}).join("")+"</div>"+
   C.PHASES.map(function(p){
     var items="";
     for(var d=p.from;d<=p.to;d++){
       var pr=S.progress[d],isDone=pr&&pr.status==="completed";
       items+='<div class="tl-item rv rv-row'+(isDone?" done":isDateLocked(d)?" locked":(d===cur||isTodayDay(d))?" current":"")+
        '" style="animation-delay:'+Math.min(520,((d-p.from)%12)*65)+'ms">'+
        '<span class="tl-node">'+(isDone?icon("check"):d)+"</span>"+
        '<button type="button" class="glass list-card lec-card jelly" data-sheet="'+d+'">'+
        '<span class="lc-eyebrow">Day '+d+" · "+dayDate(d)+"</span>"+
        '<span class="lc-t">'+esc(C.ROADMAP[d-1])+"</span>"+
        '<span class="lc-status'+(isDone?" done":isDateLocked(d)?" locked":"")+'">'+
        (isDone?"Completed":isDateLocked(d)?unlockLabel(d):isTodayDay(d)?"Aaj ka din":d===cur?"Current — next lecture":"Tap for details")+"</span></button></div>";}
     var pd=0;for(var dd=p.from;dd<=p.to;dd++)if(S.progress[dd]&&S.progress[dd].status==="completed")pd++;
     return '<section class="phase-block" id="phase-'+p.id+'"><span class="phase-ghost">'+p.id+"</span>"+
      sectionTitle("Phase "+p.id+" — "+p.name,p.range+" · "+p.tagline+" · "+pd+"/"+(p.to-p.from+1)+" done")+
      '<div class="progress" style="height:8px"><i style="width:'+Math.round(pd/(p.to-p.from+1)*100)+'%"></i></div>'+
      '<div class="timeline">'+items+'</div><div id="sheet-'+p.id+'"></div></section>';}).join("")+"</div>";
  app.querySelectorAll("[data-sheet]").forEach(function(b){
    b.onclick=function(){openSheet(+b.dataset.sheet);};});
  bindGo(app);afterRender();
}
function openSheet(day){
  var parent=C.PARENTS[day],p=S.progress[day],isDone=p&&p.status==="completed",
      locked=isDateLocked(day);
  document.querySelectorAll("[id^=sheet-]").forEach(function(x){x.innerHTML="";});
  var root=document.getElementById("sheet-"+phaseOf(day).id);if(!root)return;
  root.innerHTML='<section class="glass glass-strong sheet-in" style="margin-top:18px" aria-label="Day '+day+' details">'+
   '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px">'+
   '<div><div class="eyebrow">Day '+day+" · "+dayDate(day)+" · "+esc(phaseOf(day).name)+"</div>"+
   "<h2 style='margin:4px 0'>"+esc(C.ROADMAP[day-1])+"</h2></div>"+
   '<button type="button" class="speak" id="sheetClose" aria-label="Close">'+icon("x")+"</button></div>"+
   "<p><strong>"+esc(parent.name)+":</strong> "+esc(parent.intro)+"</p>"+
   (locked?"":'<p class="cue-box"><strong>Cue:</strong> '+esc(parent.cue)+"</p>")+
   '<p style="color:var(--dim)">'+(isDone?"✓ Completed"+(resultOf(day)?" · "+fmtMarks(resultOf(day).marks)+"/"+resultOf(day).total+" marks":"")
     :locked?"🔒 "+unlockLabel(day)+" — tumhare apne "+S.level+" schedule ke hisaab se. Theory, vocab aur arena us date par khulenge."
     :(C.AUTHORED[day]?"Full deep theory + 10 vocab + 16-question arena live hai."
       :"Full lecture tayyar ho raha hai — arena abhi locked hai."))+"</p>"+
   '<p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">'+
   '<button class="btn btn-solid" id="sheetOpen">'+(locked?"Unlock details":"Open lecture")+' '+icon("arrow")+"</button>"+
   (locked&&(C.AUTHORED[day]||(S.level==="B1"&&day===1))
     ?'<button class="btn btn-ghost" data-early-unlock="'+day+'">Unlock early — study ahead</button>':"")+
   '<button class="btn btn-ghost" id="sheetCancel">Band karo</button></p></section>';
  function close(){root.innerHTML="";}
  document.getElementById("sheetClose").onclick=close;
  document.getElementById("sheetCancel").onclick=close;
  document.getElementById("sheetOpen").onclick=function(){go("lecture",day);};
  root.scrollIntoView({behavior:REDUCED?"auto":"smooth",block:"nearest"});
  bindJelly(root);bindEarlyUnlock(root);
}


/* ---------- marks card / completed state ---------- */
var TYPE_LABELS={mcq:"MCQ",fill:"Fill-in",builder:"Sentence builder",double:"Conversion"};
/* ---------- See Translation (no marks penalty) ----------
   Every authored question carries an `en` English translation in
   content.js. The gloss below is only a fallback for future questions
   authored without `en`: it explains common words, never the answer. */
var EN_GLOSS={ich:"I",du:"you",er:"he",sie:"she/they",wir:"we",ihr:"you all",
 heute:"today",gestern:"yesterday",morgen:"tomorrow",und:"and",aber:"but",
 weil:"because",denn:"for/because",nicht:"not",ist:"is",sind:"are",war:"was",
 zu:"to",in:"in",mit:"with",für:"for",von:"from/about",auf:"on",nach:"to/after",
 hause:"home",deutsch:"German",lernen:"to learn",arbeiten:"to work",
 sprechen:"to speak",gehen:"to go",kommen:"to come",sehen:"to see",
 machen:"to do/make",haben:"to have",sein:"to be",müssen:"to have to",
 können:"can",wollen:"to want to",sollen:"should",möchten:"would like to",
 frau:"woman",mann:"man",kind:"child",kinder:"children",buch:"book",
 stadt:"city",haus:"house",freund:"friend",lehrer:"teacher",schule:"school",
 tag:"day",abend:"evening",morgen2:"morning",hier:"here",dort:"there",
 sehr:"very",gut:"good/well",schön:"beautiful/nice",neu:"new",alt:"old",
 groß:"big",klein:"small",krank:"ill",müde:"tired",wichtig:"important"};
function questionTranslation(q){
  if(q&&q.en)return q.en;
  var p=String((q&&q.prompt)||"");
  var quoted=p.match(/[“"]([^”"]+)[”"]/);
  if(q&&q.kind==="builder"&&quoted)return "Build the sentence: “"+quoted[1]+"”";
  var words=p.toLowerCase().replace(/[.,!?;:()“”"]/g," ").split(/\s+/),seen={},help=[];
  words.forEach(function(w){var g=EN_GLOSS[w];
    if(g&&!seen[w]){seen[w]=1;help.push(w+" = "+g);}});
  return help.length?("Word help: "+help.join(" · ")+
    ". (Full translation is being added for this question.)")
    :"Translation is being added for this question — Any Doubt se pooch lo.";
}
function translationHTML(q){
  return '<p class="trans-row"><button type="button" class="trans-btn" '+
   'aria-expanded="false" aria-controls="transPanel">See Translation</button></p>'+
   '<p class="trans-panel" id="transPanel" hidden lang="en">'+
   esc(questionTranslation(q))+"</p>";
}
function bindTranslation(box){
  var btn=box.querySelector(".trans-btn"),panel=box.querySelector(".trans-panel");
  if(!btn||!panel)return;
  btn.onclick=function(){
    var show=panel.hidden;
    panel.hidden=!show;
    btn.setAttribute("aria-expanded",show?"true":"false");
    btn.textContent=show?"Hide Translation":"See Translation";
  };
}
function marksCardHTML(day,r,heading){
  if(!r)return "";
  var pct=r.total?Math.round(r.marks/r.total*100):0;
  var pass=pct>=60;
  var typeTiles=Object.keys(TYPE_LABELS).filter(function(k){
    return r.perType&&r.perType[k];}).map(function(k){
    var t=r.perType[k];
    return '<section class="glass list-card"><div class="eyebrow">'+TYPE_LABELS[k]+
      '</div><h3>'+fmtMarks(t.marks)+" / "+t.total+" marks</h3></section>";}).join("");
  return '<section class="glass glass-strong marks-card" style="text-align:center">'+
   '<div class="result-trophy">'+icon("trophy")+"</div>"+
   '<div class="eyebrow" style="margin-top:16px">'+esc(heading||"Exercise complete")+"</div>"+
   "<h2>Marks: "+fmtMarks(r.marks)+" / "+r.total+" · "+pct+"%</h2>"+
   '<p><span class="chip" data-active="'+pass+'">'+
     (pass?"✓ Goethe 60% pass line cross":"Goethe 60% pass line se neeche — errors drill karo")+"</span></p>"+
   '<div class="marks-grid">'+
   [["Solved",r.solved+" / "+r.total],["First try (1 mark)",r.firstTry],
    ["Second try (0.5 mark)",r.secondTry],["Not solved",r.unsolved]].map(function(x){
     return '<section class="glass list-card"><div class="eyebrow">'+x[0]+
       "</div><h3>"+x[1]+"</h3></section>";}).join("")+"</div>"+
   (typeTiles?'<div class="marks-grid" style="margin-top:12px">'+typeTiles+"</div>":"")+
   '<p style="color:var(--dim)">Marking: first try = 1 · hint ke baad second try = 0.5 · na solve ho = 0. '+
   "Progress tumhare account mein save hai — ghalat jawab error list mein hain.</p></section>";
}
function doneCardHTML(day){
  var r=resultOf(day);
  return '<section class="glass gate glass-strong rv rv-scale" id="doneBox">'+
   '<div class="eyebrow">Exercise</div><h3>You have already done this exercise</h3>'+
   '<p style="color:var(--dim)">Ye exercise complete ho chuki hai, is liye dobara nahi khulegi — '+
   "tumhara pehla result hi final hai. Theory aur vocabulary upar revise kar sakte ho.</p></section>"+
   (r?'<section style="margin-top:20px">'+marksCardHTML(day,r,"Tumhara saved result")+"</section>":"");
}

/* ---------- lecture ---------- */
var arena=null,gateState={};
function lectureView(day){
  S.day=day;saveResume("lecture",day);
  document.body.classList.remove("arena-active"); /* theory: mobile footer visible */
  var parent=C.PARENTS[day],auth=C.AUTHORED[day],p=S.progress[day];
  var html='<div class="view-enter theory-wrap"><div class="eyebrow">Day '+day+" · "+
   dayDate(day)+" · "+esc(phaseOf(day).name)+"</div>"+
   "<h1>"+esc(C.ROADMAP[day-1])+"</h1>"+
   (p&&p.status==="completed"?'<p><span class="chip" data-active="true">'+icon("check")+
     "Completed"+(resultOf(day)?" · "+fmtMarks(resultOf(day).marks)+"/"+resultOf(day).total+" marks":"")+"</span></p>":"");
  if(isDateLocked(day)){
    /* Future lecture in THIS learner's schedule: title + unlock date +
       parent-topic preview only. No theory/vocab/arena/PDF until its date
       (or an explicit early unlock by the learner). */
    var canEarly=!!(auth||(S.level==="B1"&&day===1));
    html+='<section class="glass gate rv rv-rise locked-lecture"><div class="eyebrow">Scheduled lecture</div>'+
     '<h3>🔒 '+unlockLabel(day)+'</h3>'+
     '<p style="color:var(--dim)">Ye lecture tumhare apne '+S.level+' schedule mein <strong>'+
     dayDate(day)+'</strong> ko unlock hoga. Us date par deep theory, exactly 10 vocabulary words aur '+
     '16-question arena khul jayenge. Tumhari progress aur streak tumhare schedule ke hisaab se hi update hoti hai.</p>'+
     (canEarly?'<p style="display:flex;gap:10px;flex-wrap:wrap">'+
       '<button class="btn btn-cta" data-early-unlock="'+day+'">Unlock early — study ahead</button>'+
       '<button class="btn btn-ghost" data-go="lecture" data-day="'+currentDay()+'">Current day par wapas</button>'+
       '<button class="btn btn-ghost" data-go="profile">Schedule / reschedule</button></p>'
       :'<p style="color:var(--dim)">Is din ki full lecture abhi tayyar bhi ho rahi hai — date aane par ready lecture yahin khulega.</p>'+
       '<p style="display:flex;gap:10px;flex-wrap:wrap">'+
       '<button class="btn btn-solid" data-go="lecture" data-day="'+currentDay()+'">Current day par wapas</button>'+
       '<button class="btn btn-ghost" data-go="profile">Schedule / reschedule</button></p>')+
     '</section>'+
     '<section class="glass theory-section rv rv-rise" style="margin-top:20px"><header class="theory-head">'+
     '<span class="theory-num">0</span><span>'+
     '<span class="theory-layer">Preview — topic introduction</span><h3>'+esc(parent.name)+' hai kya?</h3></span></header>'+
     '<div class="theory-body"><p>'+esc(parent.intro)+'</p></div></section>';
    app.innerHTML=html+"</div>";bindGo(app);bindEarlyUnlock(app);afterRender();return;
  }
  html+=sectionTitle("Deep Theory","Pehle parent topic, phir aaj ka slice — standalone, koi assumption nahi.")+
   (auth?'<p style="margin:-6px 0 16px"><button class="btn btn-ghost" id="theoryPdfTop">'+icon("download")+"Theory PDF</button></p>":"")+
   '<section class="glass theory-section rv rv-rise"><header class="theory-head">'+
   '<span class="theory-num">0</span><span>'+
   '<span class="theory-layer">Topic introduction — standalone</span><h3>'+esc(parent.name)+" hai kya?</h3></span></header>"+
   '<div class="theory-body"><p>'+esc(parent.intro)+'</p><p class="cue-box"><strong>Cue:</strong> '+
   esc(parent.cue)+"</p></div></section>";
  if(S.level==="B1"&&day===1){
    if(p&&p.status==="completed"){
      app.innerHTML=html+doneCardHTML(1)+"</div>";bindGo(app);afterRender();return;
    }
    html+='<section class="glass gate glass-strong rv rv-rise"><h3>Diagnostic — timed A2 check</h3>'+
     '<p style="color:var(--dim)">Har pillar se sawal. Jawab do, gap list khud banegi — errors tumhari error list mein save honge.</p>'+
     '<div id="diagBox"></div></section>';
    app.innerHTML=html+"</div>";bindGo(app);diagArena();afterRender();return;
  }
  if(auth){
    html+='<div class="glass surface-rule rv rv-left"><span class="eyebrow">Surface rule</span>'+
     '<span class="sr-v">'+esc(auth.surface)+"</span></div>"+
     auth.theory.replace(/theory-num">(\d+)</g,function(m,n){return 'theory-num">'+(+n+1)+"<";})+
     '<section class="glass theory-section rv rv-rise"><header class="theory-head">'+
     '<span class="theory-num">★</span><span>'+
     '<span class="theory-layer">Exactly 10 words</span><h3>Vocabulary — Day '+day+"</h3></span></header>"+
     '<div class="vocab-grid" style="margin-top:14px">'+
     auth.vocab.map(function(w,i){return '<div class="vocab-item"><span class="vn">'+(i+1)+
       '</span><span style="flex:1"><span class="w de">'+esc(w[0])+'</span><br><small class="de">'+esc(w[2]||"")+"</small></span>"+speakBtn(w[0])+
       '<span class="m">'+esc(w[1])+"</span></div>";}).join("")+
     '</div><p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">'+
     '<button class="btn btn-ghost" data-go="vocab">Flashcards mein revise karo</button>'+
     '<button class="btn btn-ghost" id="theoryPdf">'+icon("download")+"Theory PDF download</button></p></section>"+
     ((p&&p.status==="completed")?doneCardHTML(day)
       :'<section class="glass gate glass-strong rv rv-scale" id="gateBox"></section>'+
        '<section id="arenaBox" style="margin-top:20px"></section>');
  }else{
    /* Day 9+ locked placeholder: no arena, no completion button */
    html+='<section class="glass gate rv rv-rise locked-lecture"><div class="eyebrow">Locked</div>'+
     '<h3>Full lecture tayyar ho raha hai</h3>'+
     '<p style="color:var(--dim)">Day '+day+' ki mukammal deep theory, exactly 10 vocabulary words aur 16-question arena abhi tayyar ho rahi hai. Ready hote hi ye lecture yahin khulega — tab tak apne current day par focus rakho.</p>'+
     '<p><button class="btn btn-solid" data-go="lecture" data-day="'+currentDay()+'">Current day par wapas</button></p></section>';
  }
  app.innerHTML=html+"</div>";bindGo(app);
  ["theoryPdf","theoryPdfTop"].forEach(function(id){var pdf=document.getElementById(id);
    if(pdf)pdf.onclick=function(){printTheory(day);};});
  if(auth&&!(p&&p.status==="completed"))renderGate(day);
  afterRender();
}
function printTheory(day){
  if(isDateLocked(day)){toast(unlockLabel(day)+" — theory us date par khulegi.");return;}
  var auth=C.AUTHORED[day],parent=C.PARENTS[day];
  var w=window.open("","_blank");if(!w){toast("Popup allow karo PDF ke liye.");return;}
  w.document.write("<!doctype html><html><head><meta charset='utf-8'><title>Day "+day+" Theory</title>"+
   "<style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;padding:0 24px;line-height:1.7;color:#111}"+
   "h1{font-size:28px}.de{font-weight:700}mark{background:#ffe3cd}.glass{border:1px solid #ccc;border-radius:14px;padding:18px;margin:16px 0}"+
   ".vocab-item{display:flex;gap:10px;border-bottom:1px solid #eee;padding:6px 0}.m{margin-left:auto;color:#555}"+
   ".speak,.speak-pair{display:none}.eyebrow{letter-spacing:.15em;font-size:11px;text-transform:uppercase;color:#c2570a}</style></head><body>"+
   "<p class='eyebrow'>"+levelTitle()+" · Day "+day+"</p><h1>"+esc(C.ROADMAP[day-1])+"</h1>"+
   "<h2>"+esc(parent.name)+" hai kya?</h2><p>"+esc(parent.intro)+"</p><p><strong>Cue:</strong> "+esc(parent.cue)+"</p>"+
   auth.theory+"<h2>Vocabulary — exactly 10</h2>"+
   auth.vocab.map(function(v,i){return "<div class='vocab-item'><span>"+(i+1)+".</span><span class='de'>"+esc(v[0])+"</span><span class='m'>"+esc(v[1])+"</span></div>";}).join("")+
   "</body></html>");
  w.document.close();w.focus();setTimeout(function(){w.print();},350);
}
function renderGate(day){
  if(isDateLocked(day))return;
  var box=document.getElementById("gateBox");if(!box)return;
  var saved=savedArena(day);
  var hasSaved=saved&&((saved.answers&&saved.answers.length)||saved.tries);
  if(gateState[day]!=="clear"&&hasSaved){
    var total=C.AUTHORED[day].arena.length;
    box.innerHTML='<div class="eyebrow">Exercise · Resume</div>'+
     '<h3>Wahin se continue karo jahan chhoda tha</h3>'+
     '<p style="color:var(--dim)">Question '+Math.min(total,(saved.idx||0)+1)+' of '+total+
     ' · Marks '+fmtMarks(saved.marks||0)+' / '+total+' locked hain. Pehle jawab dobara nahi khulenge.</p>'+
     '<p class="gate-btns"><button class="btn btn-cta" id="gateResume">Resume exercise</button>'+
     '<button class="btn btn-ghost" id="gateDoubt">'+icon("assistant")+'I have a confusion</button></p>';
    document.getElementById("gateResume").onclick=function(){gateState[day]="clear";renderGate(day);};
    document.getElementById("gateDoubt").onclick=function(){toggleDoubt(true);};
    return;}
  if(gateState[day]==="clear"){
    box.innerHTML='<div class="eyebrow">Confusion Gate</div><h3>Clear ✓ — arena open hai</h3>'+
     '<p style="color:var(--dim)">'+(hasSaved?"Resume ho gaya — pehle marks locked hain.":"16 questions. Har ghalti error list mein jayegi.")+'</p>';
    startArena(day);return;}
  box.innerHTML='<div class="eyebrow">Confusion Gate</div><h3>Koi confusion baaki hai?</h3>'+
   '<p>Theory parh li? Agar kuch atka hai to pehle Any Doubt se pooch lo — exercise us ke baad hi faida degi.</p>'+
   '<p class="gate-btns">'+
   '<button class="btn btn-cta" id="gateClear">All clear — arena unlock karo</button>'+
   '<button class="btn btn-ghost" id="gateDoubt">'+icon("assistant")+'I have a confusion</button></p>'+
   '<div class="locked-arena">'+icon("shield")+'<span>Exercise arena gate clear karne par khulega — 16 questions, 4 types.</span></div>';
  document.getElementById("gateClear").onclick=function(){gateState[day]="clear";renderGate(day);};
  document.getElementById("gateDoubt").onclick=function(){toggleDoubt(true);};
}
function normAns(s){return String(s).trim().toLowerCase().replace(/\s+/g," ").replace(/[.!?]+$/,"");}
function startArena(day){
  if(isDateLocked(day)){toast(unlockLabel(day));return;}
  var perType={};
  C.AUTHORED[day].arena.forEach(function(q){
    perType[q.kind]=perType[q.kind]||{marks:0,total:0};perType[q.kind].total++;});
  arena={day:day,idx:0,marks:0,solved:0,firstTry:0,secondTry:0,unsolved:0,
    perType:perType,tries:0,wrongGiven:null,answers:[],answered:false,picked:[],timer:null,
    resumed:false,resumeIdx:-1,keepTries:false};
  var saved=savedArena(day);
  if(saved&&((saved.answers&&saved.answers.length)||saved.tries)){
    arena.idx=Math.min(C.AUTHORED[day].arena.length,saved.idx||0);
    arena.marks=saved.marks||0;arena.solved=saved.solved||0;
    arena.firstTry=saved.firstTry||0;arena.secondTry=saved.secondTry||0;
    arena.unsolved=saved.unsolved||0;arena.answers=saved.answers||[];
    arena.tries=saved.tries||0;arena.wrongGiven=saved.wrongGiven||null;
    arena.keepTries=arena.tries>0;
    if(saved.perType)Object.keys(perType).forEach(function(k){
      if(saved.perType[k])perType[k].marks=saved.perType[k].marks||0;});
    arena.resumed=true;arena.resumeIdx=arena.idx;
  }
  document.body.classList.add("arena-active"); /* mobile footer invisible in arena */
  drawQuestion();
}
function drawQuestion(){
  var box=document.getElementById("arenaBox");if(!box||!arena)return;
  if(arena.timer){clearTimeout(arena.timer);arena.timer=null;}
  var qs=C.AUTHORED[arena.day].arena;
  if(arena.idx>=qs.length){
    document.body.classList.remove("arena-active"); /* result: footer wapas */
    var detail={marks:arena.marks,total:qs.length,solved:arena.solved,
      firstTry:arena.firstTry,secondTry:arena.secondTry,unsolved:arena.unsolved,
      perType:arena.perType};
    completeDay(arena.day,arena.marks,qs.length,detail);markActivity();
    box.innerHTML=marksCardHTML(arena.day,detail,"Arena complete — tumhare marks")+
     '<p style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:18px">'+
     '<button class="btn btn-solid" data-go="lecture" data-day="'+Math.min(totalDays(),arena.day+1)+'">Next day '+icon("arrow")+"</button>"+
     '<button class="btn btn-ghost" data-go="vocab">Vocab revise</button>'+
     '<button class="btn btn-ghost" data-go="dashboard">Error list</button></p>';
    bindGo(box);bindJelly(box);return;
  }
  var q=qs[arena.idx];arena.answered=false;
  if(arena.keepTries){arena.keepTries=false;} /* resumed mid-question: hint + 0.5 try preserved */
  else{arena.tries=0;arena.wrongGiven=null;}
  arena.picked=[];
  var body="";
  if(q.kind==="mcq")body='<div class="opt-grid">'+q.options.map(function(o){
    return '<button type="button" class="opt" data-opt="'+esc(o)+'">'+esc(o)+"</button>";}).join("")+"</div>";
  else if(q.kind==="builder")body='<p id="built" class="builder-built de"></p>'+
    '<div class="word-chips">'+q.words.map(function(w){
      return '<button type="button" class="chip" data-word="'+esc(w)+'">'+esc(w)+"</button>";}).join("")+"</div>"+
    '<p class="arena-actions"><button class="btn btn-solid" id="checkBtn">Check</button>'+
    '<button class="btn btn-ghost arena-reset" id="resetBtn">'+icon("rotate")+"Reset</button></p>";
  else body='<textarea id="fillIn" class="ans-box" rows="4" autocomplete="off" '+
    'placeholder="Write your ans here" aria-label="Your answer"></textarea>'+
    '<p class="arena-actions"><button class="btn btn-solid" id="checkBtn">Check</button></p>';
  /* minimal-luxury exercise UI: quiet eyebrow, slim progress, focal question */
  box.innerHTML='<section class="glass arena-card">'+
   '<div class="arena-top"><span class="arena-eyebrow">'+
   (arena.resumed&&arena.idx===arena.resumeIdx?"Resumed · ":"")+
   "Question "+(arena.idx+1)+" of "+qs.length+" · "+esc(TYPE_LABELS[q.kind]||q.kind)+"</span>"+
   '<span class="chip arena-marks" id="marksChip">Marks '+fmtMarks(arena.marks)+" / "+qs.length+"</span></div>"+
   '<div class="progress arena-progress"><i style="width:'+Math.round(arena.idx/qs.length*100)+'%"></i></div>'+
   '<div class="arena-concept">'+esc(q.concept)+"</div>"+
   '<p class="arena-q">'+esc(q.prompt)+"</p>"+translationHTML(q)+body+
   '<p id="hintLine"'+(arena.tries?"":" hidden")+'><small class="dim">Hint: '+esc(q.hint)+'</small></p>'+
   '<div id="fb">'+(arena.tries?'<div class="feedback bad"><strong>✗ Ek aur try — ab sahi hua to 0.5 marks.</strong><p>Hint: '+esc(q.hint)+"</p></div>":"")+"</div></section>";
  bindTranslation(box); /* resets hidden on every new question; no marks effect */
  if(arena.tries&&arena.wrongGiven!=null){
    box.querySelectorAll("[data-opt]").forEach(function(b){
      if(b.dataset.opt===String(arena.wrongGiven)){b.classList.add("wrong");b.disabled=true;}});}
  box.querySelectorAll("[data-opt]").forEach(function(b){b.onclick=function(){b.classList.add("sel");answerArena(b.dataset.opt,b);};});
  box.querySelectorAll("[data-word]").forEach(function(b){b.onclick=function(){
    if(arena.answered)return;arena.picked.push(b.dataset.word);b.disabled=true;b.style.opacity=.35;
    document.getElementById("built").textContent=arena.picked.join(" ");};});
  var rb=document.getElementById("resetBtn");
  if(rb)rb.onclick=function(){
    arena.picked=[];document.getElementById("built").textContent="";
    box.querySelectorAll("[data-word]").forEach(function(b){b.disabled=false;b.style.opacity="";});};
  var cb=document.getElementById("checkBtn");
  if(cb)cb.onclick=function(){
    var given=q.kind==="builder"?arena.picked.join(" "):document.getElementById("fillIn").value;
    if(!String(given).trim()){toast("Pehle jawab likho / banao.");return;}
    answerArena(given,null);};
  var fi=document.getElementById("fillIn");
  if(fi){fi.focus();fi.addEventListener("keydown",function(e){
    if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();cb.click();}});}
}
function answerArena(given,btn){
  if(!arena||arena.answered)return;
  var q=C.AUTHORED[arena.day].arena[arena.idx];
  var correct=normAns(given)===normAns(q.answer);
  arena.tries++;
  var fb=document.getElementById("fb");
  if(!correct&&arena.tries===1){
    arena.wrongGiven=given;
    persistArena(arena.day,arenaSnapshot()); /* hint state saved immediately */
    /* first wrong: hint + second try worth 0.5, answer not revealed */
    var hint=document.getElementById("hintLine");if(hint)hint.hidden=false;
    if(btn){btn.classList.add("wrong");btn.disabled=true;}
    fb.innerHTML='<div class="feedback bad"><strong>✗ Ghalat — ek aur try!</strong>'+
     "<p>Hint: "+esc(q.hint)+"</p>"+
     "<p>Ab sahi hua to <strong>0.5 marks</strong> milenge.</p></div>";
    var fi=document.getElementById("fillIn");
    if(fi){fi.focus();fi.select();}
    return;
  }
  arena.answered=true;
  var marks=correct?(arena.tries===1?1:0.5):0;
  arena.marks+=marks;
  if(correct){arena.solved++;if(arena.tries===1)arena.firstTry++;else arena.secondTry++;}
  else arena.unsolved++;
  arena.perType[q.kind].marks+=marks;
  arena.answers.push({id:q.id,marks:marks,correct:correct,given:String(given),tries:arena.tries});
  var snap=arenaSnapshot();snap.idx=arena.idx+1;snap.tries=0;snap.wrongGiven=null;
  persistArena(arena.day,snap); /* answered question locked + saved immediately */
  recordAttempt(arena.day,q,correct,given,marks);
  var chip=document.getElementById("marksChip");
  if(chip)chip.textContent="Marks "+fmtMarks(arena.marks)+" / "+C.AUTHORED[arena.day].arena.length;
  var box=document.getElementById("arenaBox");
  box.querySelectorAll(".opt,.chip").forEach(function(b){b.disabled=true;});
  var fi2=document.getElementById("fillIn");if(fi2)fi2.disabled=true;
  if(btn)btn.classList.add(correct?"right":"wrong");
  var last=arena.idx+1>=C.AUTHORED[arena.day].arena.length;
  var secs=correct?1.6:2.8;
  fb.innerHTML='<div class="feedback '+(correct?"ok":"bad")+'"><strong>'+
    (correct?("✓ Sahi! +"+fmtMarks(marks)+" mark"+(marks===1?"":"s"))
      :"✗ Ghalat — sahi jawab: "+esc(q.answer))+"</strong><p>"+esc(q.explanation)+"</p>"+
    '<p style="display:flex;gap:10px;align-items:center"><strong>Sahi form suno:</strong>'+speakBtn(q.answer)+"</p>"+
    '<button class="btn btn-solid" id="nextBtn">'+(last?"Result dekho":"Next question")+"</button>"+
    '<div class="autonext"><i style="animation-duration:'+secs+'s"></i></div></div>';
  function next(){if(arena.timer){clearTimeout(arena.timer);arena.timer=null;}
    arena.idx++;drawQuestion();
    var b=document.getElementById("arenaBox");
    if(b)b.scrollIntoView({behavior:REDUCED?"auto":"smooth",block:"start"});}
  bindGo(box);
  document.getElementById("nextBtn").onclick=next;
  if(!REDUCED)arena.timer=setTimeout(next,secs*1000);
}
function diagArena(){
  var box=document.getElementById("diagBox"),idx=0,score=0,t0=Date.now(),pillars={},answers=[];
  var saved=savedArena(1);
  if(saved&&saved.answers&&saved.answers.length){
    idx=Math.min(C.DIAGNOSTIC.length,saved.idx||0);score=saved.marks||0;
    pillars=saved.pillars||{};answers=saved.answers||[];}
  var token=0;
  document.body.classList.add("arena-active"); /* mobile footer invisible in exercise */
  function draw(){
    if(idx>=C.DIAGNOSTIC.length){
      document.body.classList.remove("arena-active");
      completeDay(1,score,C.DIAGNOSTIC.length,{marks:score,total:C.DIAGNOSTIC.length,
        solved:score,firstTry:score,secondTry:0,unsolved:C.DIAGNOSTIC.length-score,perType:{}});
      var secs=Math.round((Date.now()-t0)/1000);
      box.innerHTML='<div class="result-trophy">'+icon("trophy")+"</div>"+
       "<h3 style='text-align:center'>Diagnostic score: "+score+" / "+C.DIAGNOSTIC.length+" · "+secs+"s</h3>"+
       '<p style="display:flex;gap:9px;flex-wrap:wrap;justify-content:center">'+
       Object.keys(pillars).map(function(p){var ok=pillars[p].ok===pillars[p].n;
         return '<span class="chip" data-active="'+ok+'">'+esc(p)+" — "+(ok?"Strong":"Shaky")+"</span>";}).join("")+"</p>"+
       '<p style="color:var(--dim);text-align:center">Ghalat pillars tumhari error list mein save ho gaye hain — yehi tumhari A2-gap list hai.</p>'+
       '<p style="text-align:center"><button class="btn btn-solid" data-go="lecture" data-day="2">Day 2 shuru karo '+icon("arrow")+"</button></p>";
      bindGo(box);return;}
    var q=C.DIAGNOSTIC[idx];
    box.innerHTML='<div class="arena-top"><span class="arena-eyebrow">'+
     (answers.length&&idx===answers.length?"Resumed · ":"")+
     "Question "+(idx+1)+" of "+C.DIAGNOSTIC.length+" · "+esc(q.pillar)+"</span>"+
     '<span class="chip arena-marks" id="diagMarks">Marks '+score+" / "+C.DIAGNOSTIC.length+"</span></div>"+
     '<div class="progress arena-progress"><i style="width:'+Math.round(idx/C.DIAGNOSTIC.length*100)+'%"></i></div>'+
     '<p class="arena-q">'+esc(q.prompt)+"</p>"+translationHTML(q)+
     '<div class="opt-grid">'+q.options.map(function(o){
       return '<button type="button" class="opt" data-opt="'+esc(o)+'">'+esc(o)+"</button>";}).join("")+"</div>"+
     '<div id="diagFb"></div>';
    bindTranslation(box);
    box.querySelectorAll("[data-opt]").forEach(function(b){b.onclick=function(){
      var correct=b.dataset.opt===q.answer;if(correct)score++;
      pillars[q.pillar]=pillars[q.pillar]||{ok:0,n:0};pillars[q.pillar].n++;
      if(correct)pillars[q.pillar].ok++;
      answers.push({id:"diag"+idx,marks:correct?1:0,correct:correct,given:b.dataset.opt});
      persistArena(1,{day:1,idx:idx+1,marks:score,answers:answers,pillars:pillars,tries:0});
      recordAttempt(1,{id:"diag"+idx,concept:q.pillar,prompt:q.prompt,answer:q.answer,explanation:q.why},correct,b.dataset.opt,correct?1:0);
      box.querySelectorAll(".opt").forEach(function(x){x.disabled=true;});
      b.classList.add(correct?"right":"wrong");
      var chip=document.getElementById("diagMarks");
      if(chip)chip.textContent="Marks "+score+" / "+C.DIAGNOSTIC.length;
      document.getElementById("diagFb").innerHTML='<div class="feedback '+(correct?"ok":"bad")+'"><strong>'+
        (correct?"✓ Sahi!":"✗ Sahi jawab: "+esc(q.answer))+"</strong><p>"+esc(q.why)+'</p>'+
        '<button class="btn btn-solid" id="diagNext">Next</button></div>';
      var my=++token;
      document.getElementById("diagNext").onclick=function(){token++;idx++;draw();};
      if(!REDUCED)setTimeout(function(){if(token===my&&document.getElementById("diagNext")){idx++;draw();}},2600);
    };});
  }
  draw();
}

/* ---------- exam prep ---------- */
function examView(){
  var icons={Lesen:"lectures",Hören:"headphones",Schreiben:"pen",Sprechen:"mic"};
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Goethe-Zertifikat '+S.level+' · official format</div>'+
   "<h1>Exam Prep</h1>"+
   '<p class="lede">Har module 60/100 alag chahiye, koi compensation nahi. Modules alag alag retake ho sakte hain.</p>'+
   '<div class="grid cols4" style="margin-top:20px">'+
   C.EXAM_MODULES.map(function(m,i){
     var det=(C.MODULE_DETAILS[m.name]||[]).map(function(x){return "<li>"+esc(x)+"</li>";}).join("");
     return '<section class="glass list-card feature-card jelly rv rv-tilt" style="animation-delay:'+(i*80)+'ms">'+
      '<span class="icon-tile">'+icon(icons[m.name]||"exam")+"</span><h3>"+esc(m.name)+"</h3>"+
      '<p><strong style="color:var(--teal)">'+esc(m.time)+"</strong> · "+esc(m.detail)+"</p>"+
      "<p>"+esc(m.note)+"</p><ul style='padding-left:20px;color:var(--dim)'>"+det+"</ul></section>";}).join("")+
   "</div>"+
   sectionTitle("Hören Player","Goethe Teile 2–3 sirf EK dafa play hote hain — yahan bhi wahi rule.")+
   '<section class="glass rv rv-rise"><span class="icon-tile">'+icon("headphones")+"</span>"+
   '<div class="phase-chips" id="hoerSets"></div><h3 id="hoerTitle">Teil 2 style — ek hi play</h3>'+
   '<p style="color:var(--dim)">Audio suno, phir jawab chuno. Transcript jawab ke baad khulega.</p>'+
   '<p style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">'+
   '<button class="btn btn-solid" id="hoerPlay">'+icon("resume")+"Audio chalao</button>"+
   '<span class="chip" id="hoerCount">Plays: 0 / 1</span></p>'+
   '<p style="font-weight:600;font-size:19px">Wann fährt der Zug nach Berlin?</p><div class="opt-grid" id="hoerOpts">'+
   ["Um 9:15 Uhr","Um 9:50 Uhr","Um 10:15 Uhr"].map(function(o){
     return '<button type="button" class="opt" data-hoer="'+o+'">'+o+"</button>";}).join("")+
   '</div><div id="hoerFb"></div></section>'+
   sectionTitle("Schreiben Trainer","Teen tasks, official word counts — likho, count dekho, rubric se check karo.")+
   C.WRITING_TASKS.map(function(t,i){
     return '<section class="glass rv rv-rise" style="margin-bottom:12px;animation-delay:'+(i*80)+'ms">'+
      '<div class="eyebrow">'+esc(t.label)+" · ~"+t.words+" words · "+t.minutes+" min</div>"+
      "<p>"+esc(t.prompt)+"</p>"+
      '<textarea class="schreibText" data-target="'+t.words+'" rows="6" placeholder="Liebe Anna, …" aria-label="'+esc(t.label)+'"></textarea>'+
      '<p style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">'+
      '<button class="btn btn-ghost schreibTimer" data-min="'+t.minutes+'">'+icon("clock")+'Timer '+t.minutes+' min</button>'+
      '<span class="chip timerOut">--:--</span>'+
      '<button class="btn btn-ghost schreibSave">Draft save karo</button>'+
      '<button class="btn btn-solid schreibCheck">Checker chalao</button>'+
      '<span class="chip wordCount">0 / ~'+t.words+' words</span></p><div class="schreibFb"></div></section>';}).join("")+
   sectionTitle("Sprechen — 5 Folien","Teil 2 presentation ka fixed skeleton. Har Folie ka apna kaam hai.")+
   '<section class="glass rv rv-rise"><ol class="folien">'+
   C.SPRECHEN_FOLIEN.map(function(f){return "<li><span><strong>"+esc(f[0])+"</strong><br>"+
     '<span style="color:var(--dim)">'+esc(f[1])+"</span></span></li>";}).join("")+"</ol></section>"+
   sectionTitle("Meinung Phrase Bank","Forum opinion aur Sprechen ke liye ready-made B1 phrases.")+
   '<section class="glass rv rv-rise"><div class="phrase-grid">'+
   C.OPINION_PHRASES.map(function(p){return '<div class="phrase-item"><span style="display:flex;gap:10px;align-items:center;justify-content:space-between"><span class="de">'+esc(p[0])+
     "</span>"+speakBtn(p[0])+'</span><div class="pm">'+esc(p[1])+"</div></div>";}).join("")+
   "</div></section></div>";
  var HOER=[
   {t:"Set 1 · Teil 2 style — ek hi play",q:"Wann fährt der Zug nach Berlin?",
    audio:"Achtung, eine Durchsage. Der Zug nach Berlin fährt heute nicht um neun Uhr fünfzehn, sondern um neun Uhr fünfzig von Gleis vier ab.",
    opts:["Um 9:15 Uhr","Um 9:50 Uhr","Um 10:15 Uhr"],ans:"Um 9:50 Uhr",
    tr:"Der Zug nach Berlin fährt heute nicht um 9:15, sondern um 9:50 von Gleis 4 ab.",
    trap:"Pehle purani time, phir sondern ke baad asal time."},
   {t:"Set 2 · Teil 1 style — do plays",q:"Wo treffen sich Anna und Ben?",
    audio:"Hallo Ben, hier ist Anna. Wir treffen uns nicht im Café, sondern vor der Bibliothek. Um vier Uhr, okay?",
    opts:["Im Café","Vor der Bibliothek","Am Bahnhof"],ans:"Vor der Bibliothek",
    tr:"Wir treffen uns nicht im Café, sondern vor der Bibliothek. Um vier Uhr.",
    trap:"nicht … sondern — doosri jagah asal hai."},
   {t:"Set 3 · Teil 3 style — ek hi play",q:"Warum kommt Sara zu spät?",
    audio:"Entschuldigung, mein Bus hatte Verspätung. Deshalb komme ich zehn Minuten zu spät zum Unterricht.",
    opts:["Sie war krank","Der Bus hatte Verspätung","Sie hat verschlafen"],ans:"Der Bus hatte Verspätung",
    tr:"Mein Bus hatte Verspätung. Deshalb komme ich zehn Minuten zu spät.",
    trap:"deshalb ke pehle wajah, baad mein nateeja."},
   {t:"Set 4 · Teil 4 style — do plays",q:"Was empfiehlt die Sprecherin?",
    audio:"Meiner Meinung nach sollte man jeden Tag ein bisschen Deutsch hören, auch wenn man nur zehn Minuten Zeit hat.",
    opts:["Nur am Wochenende lernen","Jeden Tag ein bisschen hören","Nur Grammatik lernen"],ans:"Jeden Tag ein bisschen hören",
    tr:"Man sollte jeden Tag ein bisschen Deutsch hören, auch wenn man nur zehn Minuten Zeit hat.",
    trap:"sollte = recommendation; auch wenn = concession."}];
  var hoerIdx=0,plays=0;
  var setsEl=document.getElementById("hoerSets");
  function drawHoer(){
    var s=HOER[hoerIdx];plays=0;
    document.getElementById("hoerTitle").textContent=s.t;
    document.getElementById("hoerCount").textContent="Plays: 0 / "+(hoerIdx%2?2:1);
    var qEl=document.querySelector("#hoerOpts").previousElementSibling;
    if(qEl)qEl.textContent=s.q;
    document.getElementById("hoerOpts").innerHTML=s.opts.map(function(o){
      return '<button type="button" class="opt" data-hoer="'+esc(o)+'">'+esc(o)+"</button>";}).join("");
    document.getElementById("hoerFb").innerHTML="";
    setsEl.innerHTML=HOER.map(function(x,i){
      return '<button type="button" class="chip" data-set="'+i+'" data-active="'+(i===hoerIdx)+'">Set '+(i+1)+"</button>";}).join("");
    setsEl.querySelectorAll("[data-set]").forEach(function(b){
      b.onclick=function(){hoerIdx=+b.dataset.set;drawHoer();};});
    app.querySelectorAll("[data-hoer]").forEach(function(b){b.onclick=function(){
      var ok=b.dataset.hoer===s.ans;
      app.querySelectorAll("[data-hoer]").forEach(function(x){x.disabled=true;});
      b.classList.add(ok?"right":"wrong");
      document.getElementById("hoerFb").innerHTML='<div class="feedback '+(ok?"ok":"bad")+'"><strong>'+
        (ok?"✓ Sahi!":"✗ Sahi jawab: "+esc(s.ans))+'</strong><p>Transcript: „'+esc(s.tr)+'“</p><p>Trap: '+esc(s.trap)+"</p>"+
        '<p style="display:flex;gap:10px;align-items:center"><strong>Transcript suno:</strong>'+speakBtn(s.tr)+"</p></div>";
      bindGo(document.getElementById("hoerFb"));};});
  }
  document.getElementById("hoerPlay").onclick=function(){
    var limit=hoerIdx%2?2:1;
    if(plays>=limit){toast("Goethe rule: is set ki play limit khatam.");return;}
    plays++;document.getElementById("hoerCount").textContent="Plays: "+plays+" / "+limit;
    speak(HOER[hoerIdx].audio,false);};
  drawHoer();
  app.querySelectorAll(".schreibText").forEach(function(st){
    var sec=st.closest("section"),wc=sec.querySelector(".wordCount"),target=+st.dataset.target;
    st.addEventListener("input",function(){
      var n=st.value.trim()?st.value.trim().split(/\s+/).length:0;
      wc.textContent=n+" / ~"+target+" words";
      wc.style.color=(n>=target*.8&&n<=target*1.25)?"var(--teal)":"var(--orange)";});
    var saved=localStorage.getItem("b1-draft-"+st.dataset.target+"-"+sec.querySelector(".eyebrow").textContent);
    if(saved){st.value=saved;st.dispatchEvent(new Event("input"));}
    sec.querySelector(".schreibSave").onclick=function(){
      localStorage.setItem("b1-draft-"+st.dataset.target+"-"+sec.querySelector(".eyebrow").textContent,st.value);
      toast("Draft is device par save ho gaya.");};
    var tInt=null;
    sec.querySelector(".schreibTimer").onclick=function(){
      var out=sec.querySelector(".timerOut"),left=+this.dataset.min*60;
      clearInterval(tInt);
      function tick(){var m=Math.floor(left/60),s=left%60;
        out.textContent=m+":"+String(s).padStart(2,"0");
        out.style.color=left<60?"var(--orange)":"var(--teal)";
        if(left<=0){clearInterval(tInt);toast("Waqt khatam — ab checker chalao.");}left--;}
      tick();tInt=setInterval(tick,1000);};
    sec.querySelector(".schreibCheck").onclick=function(){
      var t=st.value,n=t.trim()?t.trim().split(/\s+/).length:0;
      var checks=[["Anrede (Liebe/Lieber/Sehr geehrte …)",/liebe|lieber|sehr geehrte/i.test(t)],
        ["Saare points cover karne ki koshish (length)",n>=target*.6],
        ["Connectors (weil/denn/deshalb/und/aber)",/(weil|denn|deshalb|aber|und)/i.test(t)],
        ["Schluss (Viele Grüße / Mit freundlichen Grüßen / Bis bald)",/(grüße|gruesse|bis bald|tschüss)/i.test(t)],
        ["Word count ~"+target+" ("+Math.round(target*.8)+"–"+Math.round(target*1.25)+")",n>=target*.8&&n<=target*1.25]];
      sec.querySelector(".schreibFb").innerHTML='<div class="feedback">'+
        checks.map(function(c){return "<p style='margin:6px 0'>"+(c[1]?"✓":"✗")+" "+c[0]+"</p>";}).join("")+
        '<p style="color:var(--dim)">Gehri checking ke liye ye text Assistant mein paste karke poochho — live AI jawab dega.</p></div>';};
  });
  afterRender();
}

/* ---------- vocab ---------- */
var flash={queue:[],idx:0,flipped:false,reviewed:0};
function vocabPool(){
  var pool=[];
  Object.keys(C.AUTHORED).forEach(function(day){
    if(!S.progress[day]||S.progress[day].status!=="completed")return;
    C.AUTHORED[day].vocab.forEach(function(w){pool.push({day:+day,word:w[0],meaning:w[1],example:w[2]});});});
  return pool;
}
function vocabView(){
  var pool=vocabPool(),today=todayStr();
  var due=pool.filter(function(w){var m=S.vocab[w.day+"|"+w.word];return !m||m.due_at<=today;});
  flash={queue:due.length?due:pool,idx:0,flipped:false,reviewed:0};
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Vocab Vault · spaced repetition</div>'+
   "<h1>Vocabulary <em>Vault</em></h1>"+
   '<p class="lede">'+pool.length+" words completed lectures se (10 per lecture) · <strong style='color:var(--teal)'>"+due.length+
   " aaj due</strong> hain. Card flip karo, phir batao yaad tha ya nahi — schedule khud banta hai.</p>"+
   '<div class="progress" style="height:10px;margin:16px 0 8px"><i style="width:'+
     Math.round(pool.filter(function(w){var m=S.vocab[w.day+"|"+w.word];return m&&m.known;}).length/Math.max(1,pool.length)*100)+'%"></i></div>'+
   '<p style="display:flex;gap:9px;flex-wrap:wrap"><span class="chip" data-active="true">Review queue · '+due.length+' due</span>'+
   Object.keys(C.AUTHORED).filter(function(d){
     return S.progress[d]&&S.progress[d].status==="completed";}).map(function(d){
     return '<span class="chip">Day '+d+" · "+C.AUTHORED[d].vocab.length+" words</span>";}).join("")+"</p>"+
   (pool.length?"":'<section class="glass" style="margin-bottom:16px">'+
     emptyState("vocab","Abhi koi vocab set unlock nahi","Pehle ek lecture complete karo — us ke 10 words yahan flashcards mein ayenge.","lectures","Lectures kholo")+"</section>")+
   '<div id="flashBox"></div>'+
   sectionTitle("All "+pool.length+" Words","Har word ke saath normal + slow audio.")+
   '<div class="vocab-grid">'+
   pool.map(function(w){var m=S.vocab[w.day+"|"+w.word];
     return '<div class="vocab-item"><span class="w de">'+esc(w.word)+"</span>"+speakBtn(w.word)+
     '<span class="m">'+esc(w.meaning)+(m?" · box "+m.box:"")+"</span></div>";}).join("")+
   "</div></div>";
  drawFlash();bindGo(app);afterRender();
}
function drawFlash(){
  var box=document.getElementById("flashBox");if(!box)return;
  if(flash.idx>=flash.queue.length){
    box.innerHTML='<section class="glass glass-strong" style="text-align:center">'+
     '<div class="result-trophy">'+icon("trophy")+"</div>"+
     '<h3 style="margin-top:16px">Session complete ✓</h3>'+
     '<p style="color:var(--dim)">'+flash.reviewed+' words review hue. Kal due words phir ayenge.</p>'+
     '<button class="btn btn-solid" data-go="vocab">Dobara</button></section>';
    bindGo(box);return;}
  var w=flash.queue[flash.idx];
  box.innerHTML='<div class="flash-scene"><div class="flash'+(flash.flipped?" flipped":"")+
   '" id="flashCard" role="button" tabindex="0" aria-label="Flashcard, tap to flip">'+
   '<section class="glass glass-strong flash-face flash-front">'+
   '<div class="eyebrow">Day '+w.day+" · "+(flash.idx+1)+" / "+flash.queue.length+"</div>"+
   '<div class="word">'+esc(w.word)+"</div>"+
   '<p style="display:flex;gap:10px;align-items:center">'+speakBtn(w.word)+
   '<span class="chip" data-active="'+!!(S.vocab[w.day+"|"+w.word]&&S.vocab[w.day+"|"+w.word].known)+'">'+
   (S.vocab[w.day+"|"+w.word]&&S.vocab[w.day+"|"+w.word].known?"Known":"Still learning")+"</span></p>"+
   '<p style="color:var(--dim)">Tap karke flip karo</p></section>'+
   '<section class="glass glass-strong flash-face flash-back">'+
   '<div class="eyebrow">Meaning</div><div class="mean">'+esc(w.meaning)+"</div>"+
   '<p class="ex de">'+esc(w.example)+"</p>"+speakBtn(w.example)+"</section></div></div>"+
   '<p style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px">'+
   '<button class="btn btn-ghost" id="flashSpeak">'+icon("volume")+"Suno</button>"+
   '<button class="btn btn-ghost" id="flashSlow">'+icon("turtle")+"Slow</button>"+
   (flash.flipped?'<button class="btn btn-cta" id="flashDont">Still learning</button>'+
     '<button class="btn btn-solid" id="flashKnow">'+icon("check")+"I know this</button>":"")+"</p>";
  bindGo(box);
  var card=document.getElementById("flashCard");
  card.onclick=function(){flash.flipped=!flash.flipped;drawFlash();};
  card.onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();card.onclick();}};
  document.getElementById("flashSpeak").onclick=function(){speak(w.word,false);};
  document.getElementById("flashSlow").onclick=function(){speak(w.word,true);};
  var k=document.getElementById("flashKnow"),dn=document.getElementById("flashDont");
  if(k)k.onclick=async function(){await markVocab(w.day,w.word,true);flash.reviewed++;flash.idx++;flash.flipped=false;drawFlash();};
  if(dn)dn.onclick=async function(){await markVocab(w.day,w.word,false);flash.reviewed++;flash.idx++;flash.flipped=false;drawFlash();};
  bindJelly(box);
}

/* ---------- docs ---------- */
function docsView(){
  var rows=[["file",S.level+" Master Roadmap",totalDays()+" days, 4 phases — har din ka lecture naam ke saath.","roadmap"],
    ["calendar","Daily Timetable","Day 1 = "+dayDate(1)+" → Day "+totalDays()+" = "+dayDate(totalDays())+", tumhare apne schedule ke hisaab se.","roadmap"],
    ["download","Lecture Theory PDFs","Har authored lecture se theory PDF download — lecture page par button hai.","lectures"],
    ["exam","Goethe "+S.level+" Format","Lesen 65m · Hören ~40m · Schreiben 60m · Sprechen ~15m, har module 60/100.","exam"],
    ["pen","Revision Notes","Apni handwritten revision notes ka saaf version — errors Dashboard par.","dashboard"],
    ["vocab","Vocab Sets","Completed lectures ke exactly-10 word sets, flashcards ke saath.","vocab"]];
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Documents</div><h1>Docs</h1>'+
   '<p class="lede">Roadmap, timetable aur exam documents — sab ek jagah.</p>'+
   '<div class="grid cols3" style="margin-top:20px">'+
   rows.map(function(r,i){return '<button type="button" class="glass list-card doc-card jelly rv rv-cascade" style="animation-delay:'+(i*80)+'ms" data-go="'+r[3]+'">'+
     '<span class="icon-tile">'+icon(r[0])+'</span><span class="explore-t">'+r[1]+
     '</span><span class="explore-s">'+r[2]+'</span><span class="explore-open">Open '+icon("arrow")+"</span></button>";}).join("")+
   '</div><section class="glass rv rv-rise" style="margin-top:20px"><h3>Roadmap text copy / download</h3>'+
   '<p style="color:var(--dim)">'+totalDays()+' lectures ki list plain text mein — print ya share ke liye.</p>'+
   '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-solid" id="docCopy">'+icon("copy")+'Copy karo</button>'+
   '<button class="btn btn-ghost" id="docDl">'+icon("download")+'Download .txt</button></p><div id="docMsg"></div></section></div>';
  function roadmapText(){return C.ROADMAP.map(function(t,i){return "Day "+(i+1)+" — "+t+" ("+dayDate(i+1)+")";}).join("\n");}
  var dc=document.getElementById("docCopy"),dd=document.getElementById("docDl");
  if(dc)dc.onclick=async function(){try{await navigator.clipboard.writeText(roadmapText());
    document.getElementById("docMsg").innerHTML='<div class="notice">Copy ho gaya.</div>';}
    catch(e){toast("Copy nahi hua — dobara try karo.");}};
  if(dd)dd.onclick=function(){var a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([roadmapText()],{type:"text/plain"}));
    a.download=S.level.toLowerCase()+"-mastermind-roadmap.txt";a.click();};
  bindGo(app);afterRender();
}

/* ---------- dashboard ---------- */
function dashboardView(){
  var done=completedCount(),cur=currentDay();
  var known=vocabKnownCount(),vocabTotal=vocabTotalCount();
  var cal="";for(var d=1;d<=totalDays();d++){
    var isDone=S.progress[d]&&S.progress[d].status==="completed",locked=isDateLocked(d);
    cal+='<i class="'+(isDone?"done":locked?"locked":isTodayDay(d)?"today":"")+'" title="Day '+d+" — "+esc(C.ROADMAP[d-1])+
      (locked?" · "+unlockLabel(d):"")+'">'+(isDone?icon("check"):d)+"</i>";}
  var concepts={};
  S.errors.forEach(function(e){concepts[e.concept]=(concepts[e.concept]||0)+1;});
  var gaps=Object.keys(concepts).sort(function(a,b){return concepts[b]-concepts[a];}).slice(0,8);
  var maxGap=gaps.length?concepts[gaps[0]]:1;
  var stats=[["check",done,"/"+totalDays(),"Days completed"],["flame",streak(),"","Day streak"],
    ["target",arenaAttempts().length,"","Exercise attempts"],
    ["zap",accuracy(),"%","Accuracy"],
    ["vocab",known,"/"+vocabTotal,"Vocab known"],
    ["list",S.errors.length,"","Open errors"]];
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Tumhari progress</div><h1>Dashboard</h1>'+
   '<p style="color:var(--dim);margin:0 0 14px">Ye dashboard sirf tumhari apni '+S.level+' progress hai — dusre user ya dusre level ki progress is mein shamil nahi. Counting: '+
   (S.level==="B1"?'Days completed mein Day 1 diagnostic bhi shamil hai; ':'')+
   'Exercise attempts aur Accuracy sirf asal lecture arenas se hain (diagnostic aur retries count nahi); '+
   'Vocab known sirf completed lectures ke 10-word sets se hai.</p>'+
   '<div class="stat-grid">'+stats.map(function(s,i){
     return '<section class="glass list-card stat-card jelly rv rv-cascade" style="animation-delay:'+(i*80)+'ms">'+
      '<span class="icon-tile sm">'+icon(s[0])+'</span><div class="sc-v" style="margin-top:10px" data-count="'+s[1]+'" data-suffix="'+s[2]+'">0'+s[2]+
      '</div><div class="sc-l">'+s[3]+"</div></section>";}).join("")+"</div>"+
   sectionTitle(totalDays()+"-Day Calendar","Teal tick = done. Orange ring = aaj ka din. Dhundla = schedule date par unlock hoga.")+
   '<section class="glass rv rv-rise"><div class="cal">'+cal+"</div>"+
   '<p style="display:flex;gap:16px;flex-wrap:wrap;color:var(--dim);font-size:13.5px;margin:14px 0 0">'+
   '<span><i class="legend-dot" style="background:var(--teal)"></i>Done</span>'+
   '<span><i class="legend-dot" style="border:2px solid var(--orange)"></i>Aaj</span>'+
   '<span><i class="legend-dot" style="background:rgba(255,255,255,.12)"></i>Baaki / locked</span></p></section>'+
   sectionTitle(S.level+" Gap Map","Jis concept mein zyada errors, wahi sab se pehle drill.")+
   '<section class="glass rv rv-rise">'+
   (gaps.length?gaps.map(function(g){
     return '<div class="gap-row"><strong style="min-width:min(220px,45%)">'+esc(g)+
      '</strong><span class="progress"><i style="width:'+Math.round(concepts[g]/maxGap*100)+
      '%;background:var(--orange)"></i></span><strong style="color:var(--orange)">'+concepts[g]+"</strong></div>";}).join("")
    :emptyState("target","Abhi koi gap nahi","Arena khelo — jis concept mein errors ayenge, map yahan khud banega.","lectures","Lecture shuru karo"))+"</section>"+
   sectionTitle("Phase Progress","Har phase kitna complete hai.")+
   '<section class="glass rv rv-rise">'+C.PHASES.map(function(p){
     var pd=0;for(var d=p.from;d<=p.to;d++)if(S.progress[d]&&S.progress[d].status==="completed")pd++;
     return '<div class="gap-row"><strong style="min-width:min(220px,45%)">Phase '+p.id+" — "+esc(p.name)+
      '</strong><span class="progress"><i style="width:'+Math.round(pd/(p.to-p.from+1)*100)+
      '%"></i></span><strong style="color:var(--teal)">'+pd+"/"+(p.to-p.from+1)+"</strong></div>";}).join("")+"</section>"+
   sectionTitle("Error List","Har ghalti yahan — corrected sentence + wajah ke saath.")+
   '<section class="glass rv rv-rise">'+
   (S.errors.length?S.errors.slice(0,20).map(function(e){
     return '<div class="error-item"><strong style="color:var(--orange)">'+esc(e.concept)+
     '</strong> <small class="dim">Day '+(e.day||"—")+"</small><br>"+esc(e.prompt||"")+
     '<br><span style="color:var(--dim)">Tumhara: '+esc(e.wrong_answer||"")+
     '</span> → <span class="de">'+esc(e.correct_answer||"")+"</span>"+
     (e.explanation?"<br><small class='dim'>"+esc(e.explanation)+"</small>":"")+
     '<p style="display:flex;gap:10px;align-items:center;margin:8px 0 0"><strong>Sahi form suno:</strong>'+speakBtn(e.correct_answer||"")+
     (e.id?'<button class="btn btn-ghost" data-resolve="'+e.id+'" style="min-height:44px">Resolved mark karo</button>':"")+"</p></div>";}).join("")
    :emptyState("check","Abhi koi error nahi","Arena khelo — ghaltiyan corrected form ke saath yahan jama hongi taake targeted drill ho sake.","lectures","Lecture shuru karo"))+
   '</section><section class="glass rv rv-rise" style="margin-top:20px;border-color:rgba(255,122,24,.55)">'+
   '<h3>Progress reset</h3><p style="color:var(--dim)">Saari progress, errors aur vocab marks delete ho jayenge. Ye wapas nahi ayega.</p>'+
   '<button class="btn btn-cta" id="resetBtn">Reset karo</button><span id="resetConfirm"></span></section></div>';
  bindGo(app);
  app.querySelectorAll("[data-resolve]").forEach(function(b){b.onclick=async function(){
    b.disabled=true;
    if(sb&&S.user)await dbRetry(function(){return sb.from("error_list").update({resolved:true}).eq("id",b.dataset.resolve).eq("user_id",S.user.id);});
    S.errors=S.errors.filter(function(e){return String(e.id)!==b.dataset.resolve;});
    toast("Error resolved — shabash!");dashboardView();};});
  var rb=document.getElementById("resetBtn");
  if(rb)rb.onclick=function(){
    document.getElementById("resetConfirm").innerHTML=
     ' <button class="btn btn-ghost" id="resetYes">Pakka, sab delete karo</button>';
    document.getElementById("resetYes").onclick=async function(){
      this.disabled=true;this.textContent="Delete ho raha hai…";
      if(sb&&S.user){var uid=S.user.id;
        /* delete ONLY this user + this level; other level stays untouched */
        for(var t of ["day_progress","attempts","error_list","vocab_marks","activity_days","resume_state","arena_progress"]){
          var dr=await sb.from(t).delete().eq("user_id",uid).eq("level",S.level);
          if(dr&&dr.error&&window.console)console.warn("reset "+t,dr.error.message);}}
      for(var dd=1;dd<=totalDays();dd++){try{localStorage.removeItem(arenaKey(dd));
        localStorage.removeItem(resultKey(dd));}catch(e){}}
      S.arenaProgress={};gateState={};
      S.raw.progress=S.raw.progress.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.attempts=S.raw.attempts.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.errors=S.raw.errors.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.vocab=S.raw.vocab.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.arena=S.raw.arena.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.activity=S.raw.activity.filter(function(r){return rowLevel(r)!==S.level;});
      S.raw.resume=S.raw.resume.filter(function(r){return rowLevel(r)!==S.level;});
      if(S.schedule){S.schedule.earlyUnlocks=[];S.schedules[S.level]=S.schedule;
        await saveProfileLevel();}
      S.progress={};S.attempts=[];S.errors=[];S.vocab={};S.activity={};
      toast("Progress reset ho gayi — nayi shuruaat.");dashboardView();};};
  afterRender();
}

/* ---------- assistant / Any Doubt ---------- */
/* Live AI for EVERY logged-in user (no Muse needed): the app calls the
   Supabase Edge Function "assistant", which holds the Gemini key in
   Supabase secrets server-side and verifies the user's JWT. The key is
   never in this frontend. Built-in ELI5 below is fallback only. */
var askThread=[];
var askCache={}; /* exact-repeat answers (live successes only) */
var askBusy=false;
function askBoxHTML(idPrefix){
  return '<p style="margin:0 0 12px"><span class="chip ask-context" data-active="true">'+icon("assistant")+
   (S.day&&S.view==="lecture"?"Day "+S.day+" — "+esc(C.ROADMAP[S.day-1]):"General Goethe "+S.level+"")+"</span></p>"+
   '<div class="ask-thread" id="'+idPrefix+'Thread">'+
   (askThread.length?askThread.map(function(m){
     return '<div class="bubble '+m.role+'">'+esc(m.text)+"</div>";}).join("")
    :'<div class="bubble assistant">Assalam-o-Alaikum! Main tumhara '+S.level+' tutor hoon. Koi bhi confusion — grammar, vocab, exam format — yahan poochho. Jawab ELI5 style mein milega: short, precise, ek example ke saath.</div>')+
   "</div>"+
   '<p style="margin:0 0 4px"><small class="dim">Live AI assistant har logged-in learner ke liye hai — Muse ki zaroorat nahi. Jawab ELI5: short, precise, ek example. Detail chahiye to likho "detail mein batao".</small></p>'+
   '<div class="suggest-row">'+
   (S.level==="A2"
     ?["weil aur denn mein farq?","Perfekt mein haben ya sein?","Modal verbs samjhao","WO vs WOHIN samjhao"]
     :["weil aur denn mein farq?","Relativsatz Akkusativ samjhao","Präteritum kab use karoon?","WO vs WOHIN samjhao"])
     .map(function(s){return '<button type="button" class="chip suggest" data-q="'+esc(s)+'">'+esc(s)+"</button>";}).join("")+
   "</div>"+
   '<label class="f" for="'+idPrefix+'Text">Tumhara sawal</label>'+
   '<div class="ask-row"><textarea id="'+idPrefix+'Text" rows="3" placeholder="Maslan: weil aur denn mein farq samjhao…"></textarea></div>'+
   '<p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">'+
   '<button class="btn btn-solid" id="'+idPrefix+'Send">'+icon("send")+"Send</button>"+
   '<button class="btn btn-ghost" id="'+idPrefix+'Copy">'+icon("copy")+"Ask Muse (optional)</button></p>"+
   '<div id="'+idPrefix+'Msg"></div>';
}
/* Built-in ELI5 fallback (only when the live Edge Function call fails):
   short (2-4 lines) + one example. No API key in the frontend, ever. */
function eli5Answer(q){
  var t=" "+String(q).toLowerCase()+" ";
  function has(){for(var i=0;i<arguments.length;i++)if(t.indexOf(arguments[i])>=0)return true;return false;}
  if(has("relativ")&&has("akkusativ"," den "))
    return "ELI5: Clause mein noun object ho to Akkusativ — sirf masculine badalta hai: der → den.\nExample: Der Mann, den ich kenne, ist Lehrer.\nCue: andar dusra subject (ich/wir) dikha to object socho.";
  if(has("relativ")&&has("dativ"," dem"," denen"))
    return "ELI5: helfen/danken/antworten ke saath Dativ: dem (m/n), der (f), denen (plural).\nExample: Der Freund, dem ich helfe, ist krank.\nPlural denen khaas hai — den nahi.";
  if(has("relativ")&&has("präposition","praeposition","mit dem","für die","fuer die"))
    return "ELI5: Preposition pronoun se pehle aati hai, case bhi usi ka: mit + Dativ, für + Akkusativ.\nExample: der Freund, mit dem ich lerne · die Frau, für die ich arbeite.\nWO → in der, WOHIN → in die.";
  if(has("relativ","nominativ"))
    return "ELI5: Clause mein noun khud subject ho to der/die/das/die, verb end par.\nExample: Die Frau, die Deutsch lernt, ist meine Nachbarin.\nCue: gender bahar se, case andar ke role se.";
  if(has("dessen","deren"))
    return "ELI5: dessen/deren = whose (possession) — ye Day 9 ka topic hai, abhi sirf pehchanna hai.\nExample: der Mann, dessen Auto neu ist.\nAbhi Nominativ/Akkusativ/Dativ pakka karo, ye khud asaan lagega.";
  if(has("gemischt","brachte","dachte","wusste","kannte"))
    return "ELI5: Gemischte verbs mein vowel bhi badalta hai, -te bhi lagta hai.\nExample: bringen → brachte, denken → dachte, wissen → wusste.\nList: brachte · dachte · kannte · nannte · rannte · sandte · wandte · wusste · brannte.";
  if(has("modal","musste","konnte","müssen","muessen"))
    return "ELI5: Modal past mein umlaut girta hai, -te lagta hai: musste, konnte, wollte, durfte.\nExample: Gestern musste ich arbeiten, weil ich Geld brauchte.\nweil clause mein conjugated modal sab se end mein.";
  if(has("präteritum","praeteritum","perfekt"))
    return "ELI5: Boli = Perfekt (ich habe gemacht), kahani/report = Präteritum (ich machte).\nExample: Gestern habe ich gearbeitet. Aber: Ich war müde und musste schlafen.\nwar/hatte/modals boli mein bhi Präteritum rehte hain.";
  if(has("weil","denn"))
    return "ELI5: weil = verb end par, denn = verb position 2 par. Dono ka matlab because hai.\nExample: Ich lerne Deutsch, weil ich in Deutschland arbeiten möchte.\nIch lerne Deutsch, denn ich möchte in Deutschland arbeiten.";
  if(has("wohin"," wo ","dativ oder akkusativ"))
    return "ELI5: WO (kahan hai) → Dativ, WOHIN (kahan ja raha hai) → Akkusativ.\nExample: Ich bin in der Schule. Ich gehe in die Schule.\nMovement nahi, location vs direction dekho.";
  if(has("als ","wenn","wann"))
    return "ELI5: als = past mein ek dafa, wenn = jab bhi / agar, wann = sawal mein kab.\nExample: Als ich Kind war, spielte ich draußen. Wenn es regnet, bleibe ich zu Hause.";
  if(has("schreiben","teil 2","forum","meinung"))
    return "ELI5: Schreiben Teil 2 (forum opinion, ~80 words): Meinung, do wajahen (weil/deshalb), example, Schluss.\nExample: Meiner Meinung nach ist Sport wichtig, weil er gesund ist.\nHar module 60/100 alag chahiye — points cover karna sab se important hai.";
  if(has("hören","hoeren","listening"))
    return "ELI5: Hören Teile 2–3 sirf EK dafa play hote hain — pehle sawal parho, phir suno.\nTrap: pehle purani info, phir sondern ke baad asal jawab.\nExample: nicht um 9:15, sondern um 9:50.";
  if(has("sprechen","präsentation","praesentation"))
    return "ELI5: Sprechen Teil 2 ki 5 Folien fixed hain: Thema, eigene Erfahrung, Situation im Heimatland, Vor-/Nachteile, Meinung.\nHar Folie par 2–3 sentences kaafi hain — skeleton yaad ho to ghabrahat khatam.";
  if(has("lesen","reading"))
    return "ELI5: Lesen 65 min, 5 Teile, 30 sawal. Pehle sawal, phir text mein jawab ki jagah dhoondo — poora text line-by-line nahi.\nPräteritum forms pehchanna reading speed hai: ging, sah, brachte.";
  if(has("passiv"))
    return "ELI5: Passiv mein kaam important hai, karne wala nahi: werden + Partizip II.\nExample: Das Haus wird gebaut. Das Haus wurde gebaut.\nYe Phase 2 ka topic hai — abhi sirf pehchan rakho.";
  if(has("konjunktiv","würde","wuerde","hätte","haette"))
    return "ELI5: Konjunktiv II = imaginary/polite: würde + Infinitiv, hätte, wäre, könnte.\nExample: Ich würde gern in Deutschland arbeiten.\nDhyaan: musste past hai, müsste would-have-to hai.";
  if(has("genitiv"))
    return "ELI5: Genitiv = kis ka: des Mannes, der Frau, des Kindes, der Kinder.\nExample: Das Auto meines Vaters ist neu.\nYe Phase 2 mein detail se aayega.";
  if(has("exam","goethe","format","pass"))
    return "ELI5: Goethe "+S.level+" ke 4 modules hain — Lesen 65m, Hören ~40m, Schreiben 60m, Sprechen ~15m.\nHar module mein 60/100 alag chahiye, koi compensation nahi. Modules alag retake ho sakte hain.";
  if(has("vokabel","vocab","wort","word"))
    return "ELI5: Har lecture ke exactly 10 words hain — Vocab Vault mein flashcards + audio ke saath revise karo.\nWord ko sentence mein yaad karo, akela nahi: der Schlüssel, den ich suche.";
  var ctx=(S.day&&S.view==="lecture"&&C.AUTHORED[S.day])?
    "\nAaj ka surface rule: "+C.AUTHORED[S.day].surface:"";
  return "ELI5: Is sawal ka short built-in jawab mere paas abhi nahi hai."+ctx+
    "\nSawal thoda specific karke dobara poochho — maslan apna sentence likh do, correction + wajah milegi.";
}
/* Live assistant call: Supabase Edge Function "assistant" (JWT-verified,
   Gemini key in Supabase secrets). Returns {reply,source:"gemini"} on
   success; on ANY failure returns the built-in ELI5 answer + a note, so
   the learner always gets an answer. Exact repeats are cached (live
   successes only — a fallback is never cached as if it were live). */
async function askAssistant(q,history){
  var inLecture=!!(S.day&&S.view==="lecture");
  var cacheKey=S.level+"|"+(inLecture?S.day:"general")+"|"+q.trim().toLowerCase();
  if(askCache[cacheKey])return {reply:askCache[cacheKey],source:"gemini",cached:true};
  if(sb&&S.user&&sb.functions&&sb.functions.invoke){
    try{
      var invoke=sb.functions.invoke("assistant",{body:{
        question:q,level:S.level,
        day:inLecture?S.day:null,
        title:inLecture?(C.ROADMAP[S.day-1]||""):"",
        history:(history||[]).slice(-4)}});
      var timeout=new Promise(function(_,reject){
        setTimeout(function(){reject(new Error("assistant_timeout"));},25000);});
      var r=await Promise.race([invoke,timeout]);
      if(r&&!r.error&&r.data&&typeof r.data.reply==="string"&&r.data.reply.trim()){
        askCache[cacheKey]=r.data.reply;
        return {reply:r.data.reply,source:r.data.source||"gemini"};
      }
      if(window.console)console.warn("assistant live call failed:",
        r&&r.error?(r.error.message||r.error):"empty reply");
    }catch(e){
      if(window.console)console.warn("assistant live call failed:",e&&e.message);
    }
  }
  return {reply:eli5Answer(q)+
    "\n\nNote: Live AI abhi unavailable hai — built-in ELI5 jawab diya hai. Thodi der baad dobara try karo.",
    source:"fallback"};
}
function renderAskThread(){
  if(S.view==="assistant")assistantView();else toggleDoubt(true,true);
}
function bindAskBox(idPrefix){
  var text=document.getElementById(idPrefix+"Text");
  if(!text)return;
  app.querySelectorAll(".suggest").forEach(function(b){
    b.onclick=function(){text.value=b.dataset.q;text.focus();};});
  var panel=document.getElementById("doubtPanel");
  if(panel)panel.querySelectorAll(".suggest").forEach(function(b){
    b.onclick=function(){text.value=b.dataset.q;text.focus();};});
  function context(){return S.day&&S.view==="lecture"?
    " (Context: Day "+S.day+" — "+C.ROADMAP[S.day-1]+")":" (Context: General Goethe "+S.level+")";}
  document.getElementById(idPrefix+"Send").onclick=async function(){
    var q=text.value.trim();if(!q){toast("Pehle sawal likho.");return;}
    if(askBusy)return;
    askBusy=true;
    var history=askThread.slice(-4);
    askThread.push({role:"user",text:q});
    askThread.push({role:"assistant",text:"Soch raha hoon…"});
    renderAskThread();
    try{
      var res=await askAssistant(q,history);
      askThread[askThread.length-1]={role:"assistant",text:res.reply};
    }catch(e){
      askThread[askThread.length-1]={role:"assistant",text:eli5Answer(q)+
        "\n\nNote: Live AI abhi unavailable hai — built-in ELI5 jawab diya hai."};
    }
    askBusy=false;
    renderAskThread();
  };
  document.getElementById(idPrefix+"Copy").onclick=async function(){
    var q=text.value.trim();if(!q){toast("Pehle sawal likho.");return;}
    try{await navigator.clipboard.writeText(q+context());
      document.getElementById(idPrefix+"Msg").innerHTML=
        '<div class="notice">Copy ho gaya — MFFH chat mein paste kar do.</div>';
    }catch(e){document.getElementById(idPrefix+"Msg").innerHTML=
      '<div class="notice warn">Copy nahi hua — text manually select karke copy karo.</div>';}
  };
}
function assistantView(){
  var cues=[["weil → verb end par","Ich lerne Deutsch, weil ich in Deutschland arbeiten möchte."],
    ["denn → verb position 2","Ich lerne Deutsch, denn ich möchte in Deutschland arbeiten."],
    ["WO → Dativ · WOHIN → Akkusativ","Ich bin in der Schule. Ich gehe in die Schule."],
    ["mit / nach / von / zu → Dativ","Ich fahre mit dem Bus nach Berlin."]];
  app.innerHTML='<div class="view-enter"><div class="eyebrow">AI Tutor</div><h1>Assistant</h1>'+
   '<div class="ask-grid"><section class="glass glass-strong rv rv-rise">'+askBoxHTML("ask")+"</section>"+
   '<div><section class="glass rv rv-right"><span class="icon-tile">'+icon("zap")+"</span>"+
   '<h3>Retrieval cues</h3>'+cues.map(function(c){
     return '<p style="margin:12px 0"><strong style="color:var(--teal)">'+esc(c[0])+'</strong><br>'+
      '<span class="de">'+esc(c[1])+"</span> "+speakBtn(c[1])+"</p>";}).join("")+"</section>"+
   '<section class="glass rv rv-right" style="margin-top:12px;animation-delay:80ms"><span class="icon-tile">'+icon("shield")+"</span>"+
   '<h3>Kaise poochhoon?</h3><p style="color:var(--dim)">Ek waqt mein ek confusion. Apna sentence likh do — correction + wajah + ek retest milega. Lecture se Any Doubt dabao to lesson context khud jud jata hai.</p></section></div></div></div>';
  bindAskBox("ask");bindGo(app);afterRender();
}
function toggleDoubt(open,keep){
  var panel=document.getElementById("doubtPanel");
  if(!open&&!keep){panel.hidden=true;panel.innerHTML="";return;}
  panel.hidden=false;
  panel.innerHTML='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'+
   '<div><div class="eyebrow">Any Doubt</div><h3 style="margin:2px 0">Confusion yahin khatam</h3>'+
   (S.day?'<small class="dim">Day '+S.day+" — "+esc(C.ROADMAP[S.day-1])+"</small>":"")+"</div>"+
   '<button type="button" class="speak" id="doubtClose" aria-label="Close">'+icon("x")+"</button></div>"+
   askBoxHTML("doubt");
  document.getElementById("doubtClose").onclick=function(){toggleDoubt(false);};
  bindAskBox("doubt");
  var pill=document.getElementById("anyDoubt");
  if(pill&&pill.style.left){
    var r=pill.getBoundingClientRect();
    panel.style.left=Math.max(12,Math.min(r.left,innerWidth-panel.offsetWidth-12))+"px";
    panel.style.right="auto";
    panel.style.top=Math.max(12,r.top-panel.offsetHeight-12)+"px";
    panel.style.bottom="auto";
  }else{panel.style.left="";panel.style.right="";panel.style.top="";panel.style.bottom="";}
}

/* ---------- onboarding: level + personal schedule ---------- */
var OB=null;
function startOnboarding(level,edit){
  var cur=(level&&S.schedules[level])||{};
  OB={step:level?1:0,edit:!!edit,level:level||null,
    startDate:cur.startDate||todayStr(),targetDate:cur.targetDate||"",
    durationWeeks:cur.durationWeeks||"",dailyMinutes:cur.dailyMinutes||60,
    daysPerWeek:cur.daysPerWeek||6,restDays:cur.restDays||[0],goal:cur.goal||"exam",
    earlyUnlocks:cur.earlyUnlocks||[]};
  S.view="onboarding";render();
}
function obShell(title,sub,body){
  app.innerHTML='<div class="view-enter" style="max-width:760px;margin:0 auto">'+
   '<div class="eyebrow">Setup · step '+(OB.step+1)+' of 7</div><h1>'+title+'</h1>'+
   '<p class="lede">'+sub+'</p><div class="ob-progress" role="progressbar" aria-valuemin="1" aria-valuemax="7" aria-valuenow="'+
   (OB.step+1)+'" aria-label="Setup step '+(OB.step+1)+' of 7">'+
   [0,1,2,3,4,5,6].map(function(i){return '<i class="'+(i<=OB.step?"on":"")+'"></i>';}).join("")+
   "</div>"+body+'</div>';
  bindGo(app);afterRender();
}
function obNext(){OB.step++;onboardingView();}
function obBack(){if(OB.step>0)OB.step--;onboardingView();}
function onboardingView(){
  if(!OB)startOnboarding(null,false);
  if(OB.step===0){
    var levels=[["A1","Beginner foundations",true],["A2","65-day Master Roadmap",false],
      ["B1","80-day Master Roadmap",false],["B2","Advanced fluency",true]];
    obShell("Choose your level","Apna current level select karo. A2 aur B1 live hain — baaki jald aa rahe hain.",
     '<div class="grid cols2">'+levels.map(function(l){
       return '<button type="button" class="glass list-card feature-card jelly ob-level" data-level="'+l[0]+'" '+
        (l[2]?' aria-disabled="true" style="opacity:.7"':'')+'>'+
        '<span class="icon-tile lg">'+icon("exam")+'</span><h2>'+l[0]+'</h2><p>'+l[1]+'</p>'+
        (l[2]?'<span class="chip">Coming Soon</span>':'<span class="chip" data-active="true">Live — start karo</span>')+
        '</button>';}).join("")+'</div>');
    app.querySelectorAll(".ob-level").forEach(function(b){
      b.onclick=function(){
        if(b.dataset.level==="A1"||b.dataset.level==="B2"){
          toast(b.dataset.level+" coming soon hai \u2014 filhaal A2 ya B1 choose karo");return;}
        OB.level=b.dataset.level;obNext();};});
    return;
  }
  if(OB.step===1){
    obShell("Kab start karna hai?","Aaj se, ya apni date choose karo — schedule isi se banega.",
     '<section class="glass glass-strong"><label class="f" for="obStart">Start date</label>'+
     '<input id="obStart" type="date" value="'+OB.startDate+'" style="width:100%;min-height:56px;font-size:18px">'+
     '<p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">'+
     '<button class="btn btn-ghost" id="obToday">Aaj se start</button>'+
     '<button class="btn btn-cta" id="obGo">Next '+icon("arrow")+'</button></p></section>');
    document.getElementById("obToday").onclick=function(){OB.startDate=todayStr();obNext();};
    document.getElementById("obGo").onclick=function(){
      OB.startDate=document.getElementById("obStart").value||todayStr();obNext();};
    return;
  }
  if(OB.step===2){
    obShell("Target / exam date?","Agar exam date hai to wo do, warna duration choose karo. Skip bhi kar sakte ho.",
     '<section class="glass glass-strong"><label class="f" for="obTarget">Target date (optional)</label>'+
     '<input id="obTarget" type="date" value="'+OB.targetDate+'" style="width:100%;min-height:56px;font-size:18px">'+
     '<p style="color:var(--dim)">Ya duration:</p><p style="display:flex;gap:10px;flex-wrap:wrap">'+
     [8,10,12,16].map(function(w){return '<button type="button" class="chip ob-weeks" data-w="'+w+'">'+w+' weeks</button>';}).join("")+
     '</p><p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">'+
     '<button class="btn btn-ghost" id="obBack">Back</button>'+
     '<button class="btn btn-ghost" id="obSkip">Skip</button>'+
     '<button class="btn btn-cta" id="obGo">Next '+icon("arrow")+'</button></p></section>');
    app.querySelectorAll(".ob-weeks").forEach(function(b){b.onclick=function(){
      OB.durationWeeks=+b.dataset.w;
      var d=parseISO(OB.startDate);d.setDate(d.getDate()+OB.durationWeeks*7-1);
      OB.targetDate=isoDate(d);obNext();};});
    document.getElementById("obBack").onclick=obBack;
    document.getElementById("obSkip").onclick=function(){OB.targetDate="";obNext();};
    document.getElementById("obGo").onclick=function(){
      OB.targetDate=document.getElementById("obTarget").value||"";obNext();};
    return;
  }
  if(OB.step===3){
    obShell("Roz kitna time de sakte ho?","Honest jawab do — schedule realistic hoga to streak bhi bachegi.",
     '<div class="grid cols2">'+[[30,"30 min","Light roz"],["60","1 hour","Steady pace"],
      [90,"1.5 hours","Strong pace"],[120,"2+ hours","Exam mode"]].map(function(o){
       return '<button type="button" class="glass list-card feature-card jelly ob-daily" data-m="'+o[0]+'">'+
        '<h2>'+o[1]+'</h2><p>'+o[2]+'</p></button>';}).join("")+'</div>'+
     '<p style="margin-top:18px"><button class="btn btn-ghost" id="obBack">Back</button></p>');
    app.querySelectorAll(".ob-daily").forEach(function(b){b.onclick=function(){
      OB.dailyMinutes=+b.dataset.m;obNext();};});
    document.getElementById("obBack").onclick=obBack;return;
  }
  if(OB.step===4){
    obShell("Haftay mein kitne din?","Rest days schedule mein khud adjust ho jayenge.",
     '<div class="grid cols3">'+[7,6,5,4,3].map(function(n){
       return '<button type="button" class="glass list-card feature-card jelly ob-days" data-n="'+n+'">'+
        '<h2>'+n+' din</h2><p>'+(7-n)+' rest day'+(7-n===1?"":"s")+' / week</p></button>';}).join("")+'</div>'+
     '<p style="margin-top:18px"><button class="btn btn-ghost" id="obBack">Back</button></p>');
    app.querySelectorAll(".ob-days").forEach(function(b){b.onclick=function(){
      OB.daysPerWeek=+b.dataset.n;
      if(OB.daysPerWeek>=7){OB.restDays=[];OB.step=6;onboardingView();}
      else obNext();};});
    document.getElementById("obBack").onclick=obBack;return;
  }
  if(OB.step===5){
    var names=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    obShell("Rest day konsa rakhein?","Ek main rest day choose karo — baaki rest schedule khud set karega.",
     '<div class="grid cols3">'+names.map(function(n,i){
       return '<button type="button" class="glass list-card feature-card jelly ob-rest" data-d="'+i+'">'+
        '<h3>'+n+'</h3></button>';}).join("")+'</div>'+
     '<p style="margin-top:18px"><button class="btn btn-ghost" id="obBack">Back</button></p>');
    app.querySelectorAll(".ob-rest").forEach(function(b){b.onclick=function(){
      OB.restDays=[+b.dataset.d];obNext();};});
    document.getElementById("obBack").onclick=obBack;return;
  }
  if(OB.step===6){
    var goals=[["exam","Goethe exam","Certificate ke liye"],["ausbildung","Ausbildung","Germany training path"],
      ["work","Work","Job / career"],["travel","Travel","Roz-marra German"]];
    obShell("Goal kya hai?","Last sawal — phir tumhara personal schedule tayyar hai.",
     '<div class="grid cols2">'+goals.map(function(g){
       return '<button type="button" class="glass list-card feature-card jelly ob-goal" data-g="'+g[0]+'">'+
        '<h2>'+g[1]+'</h2><p>'+g[2]+'</p></button>';}).join("")+'</div>'+
     '<p style="margin-top:18px"><button class="btn btn-ghost" id="obBack">Back</button></p>');
    app.querySelectorAll(".ob-goal").forEach(function(b){b.onclick=function(){
      OB.goal=b.dataset.g;OB.step=7;onboardingView();};});
    document.getElementById("obBack").onclick=obBack;return;
  }
  /* summary */
  var sched=genSchedule(OB.level,OB);
  var todayIdx=sched.dates.indexOf(todayStr());
  obShell("Tumhara schedule tayyar hai",
    OB.level+" · "+sched.totalDays+" lectures · "+OB.daysPerWeek+" din/week · "+OB.dailyMinutes+" min roz",
    '<section class="glass glass-strong"><h2>'+dayDateFromISO(sched.dates[0])+" → "+dayDateFromISO(sched.finishDate)+'</h2>'+
    '<p style="color:var(--dim)">Har lecture apni schedule date par unlock hoga — Day 1 <strong>'+
    dayDateFromISO(sched.dates[0])+'</strong> ko. Past-due lectures catch-up ke liye open rahenge.</p>'+
    (OB.targetDate?'<p style="color:var(--dim)">Target: '+dayDateFromISO(OB.targetDate)+'</p>':"")+
    (sched.paceWarning?'<p class="cue-box"><strong>Pace warning:</strong> '+esc(sched.paceWarning)+'</p>'
      :'<p style="color:var(--teal)">Pace theek hai — isi rhythm se finish ho jayega.</p>')+
    '<div style="max-height:320px;overflow:auto;margin:16px 0">'+sched.dates.slice(0,14).map(function(dt,i){
      return '<div class="gap-row"><strong>Day '+(i+1)+'</strong><span>'+dayDateFromISO(dt)+
       (dt===todayStr()?' <span class="chip" data-active="true">Aaj</span>':"")+'</span></div>';}).join("")+
    '<p style="color:var(--dim)">… poora timetable Roadmap mein dates ke saath milega.</p></div>'+
    '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-ghost" id="obBack">Back</button>'+
    '<button class="btn btn-cta" id="obSave">Schedule save karo — start!</button></p></section>');
  document.getElementById("obBack").onclick=function(){OB.step=6;onboardingView();};
  document.getElementById("obSave").onclick=async function(){
    this.disabled=true;this.textContent="Save ho raha hai…";
    var prev=S.schedules[OB.level];
    if(prev&&Array.isArray(prev.earlyUnlocks))
      sched.earlyUnlocks=Array.from(new Set([].concat(sched.earlyUnlocks||[],prev.earlyUnlocks)));
    S.schedules[OB.level]=sched;applyLevel(OB.level);
    S.needsOnboarding=false;updateDocumentTitle();updateIntroIdentity();
    await saveProfileLevel();await markActivity();
    toast(OB.level+" schedule save ho gaya — Day 1 "+
      (sched.dates[0]<=todayStr()?"ready hai!":dayDateFromISO(sched.dates[0])+" ko unlock hoga."));
    OB=null;go("home");};
}
function dayDateFromISO(x){return parseISO(x).toLocaleDateString("en-GB",
  {weekday:"short",day:"numeric",month:"short",year:"numeric"});}

function profileView(){
  app.innerHTML='<div class="view-enter"><div class="eyebrow">Account</div><h1>Profile</h1>'+
   '<section class="glass glass-strong rv rv-rise" style="max-width:640px">'+
   '<span class="icon-tile lg">'+icon("profile")+"</span>"+
   '<p><strong style="font-size:22px">'+esc(displayName())+"</strong><br>"+
   '<span style="color:var(--dim)">'+esc(S.user?S.user.email:"")+"</span></p>"+
   '<p style="color:var(--dim)">Progress: '+completedCount()+'/"+totalDays()+" days · Streak: '+streak()+
   ' din · Errors open: '+S.errors.length+"</p>"+
   '<div class="profile-group"><h3>Level</h3><p style="display:flex;gap:10px;flex-wrap:wrap">'+
   ["A1","A2","B1","B2"].map(function(l){
     var soon=(l==="A1"||l==="B2");
     return '<button type="button" class="chip lvl-switch" data-lvl="'+l+'" data-active="'+(S.level===l)+'"'+
      (soon?' aria-disabled="true" style="opacity:.7"':"")+'>'+l+(soon?" · Coming Soon":"")+'</button>';}).join("")+'</p>'+
   '</div><div class="profile-group"><h3>Schedule — '+S.level+'</h3><p style="color:var(--dim)">'+(S.schedule?
     dayDate(1)+" → "+dayDate(totalDays())+" · "+S.schedule.daysPerWeek+" din/week · "+
     S.schedule.dailyMinutes+" min roz · goal: "+esc(S.schedule.goal||"exam"):"Schedule set nahi hai.")+'</p>'+
   '<p style="color:var(--dim)">Har lecture tumhari schedule date par unlock hota hai. '+
   (overdueDays()?overdueDays()+' lecture(s) past-due hain — wo catch-up ke liye open hain, schedule khud shift nahi hua; chaho to neeche se reschedule karo. '
     :'Past-due lectures catch-up ke liye open rehte hain; schedule khud shift nahi hota. ')+
   ((S.schedule&&S.schedule.earlyUnlocks&&S.schedule.earlyUnlocks.length)
     ?'Early unlocked: Day '+S.schedule.earlyUnlocks.slice().sort(function(a,b){return a-b;}).join(", Day ")+'.':"")+'</p>'+
   '</div><div class="profile-group profile-actions"><p style="display:flex;gap:10px;flex-wrap:wrap">'+
   '<button class="btn btn-ghost" id="schedEdit">Schedule edit / reschedule karo</button>'+
   '<button class="btn btn-solid" data-go="dashboard">Dashboard</button>'+
   '<button class="btn btn-cta" id="logoutBtn">'+icon("logout")+"Log out</button></p></div></section></div>";
  document.getElementById("logoutBtn").onclick=logout;
  document.getElementById("schedEdit").onclick=function(){startOnboarding(S.level,true);};
  app.querySelectorAll(".lvl-switch").forEach(function(b){
    b.onclick=async function(){
      var lvl=b.dataset.lvl;
      if(lvl==="A1"||lvl==="B2"){
        toast(lvl+" coming soon hai \u2014 filhaal A2 ya B1 choose karo");return;}
      if(lvl===S.level)return;
      if(!S.schedules[lvl]){startOnboarding(lvl,false);return;}
      applyLevel(lvl);await saveProfileLevel();await markActivity();
      toast(lvl+" par switch ho gaye — progress alag save hai.");go("home");};});
  bindGo(app);afterRender();
}

/* ---------- chrome: dock / panel / bottom nav / Any Doubt ---------- */
var panelPinned=false;
function setPanel(open){
  var panel=document.getElementById("sidepanel");
  panel.classList.toggle("open",open);
  document.body.classList.toggle("panel-open",open);
}
var chromeSig="";
function renderChrome(){
  var sig=[S.user?S.user.id:"",S.level,S.view,S.day,streak(),completedCount(),
    totalDays()].join("|");
  if(S.user&&sig===chromeSig&&document.getElementById("dock").innerHTML)return;
  chromeSig=sig;
  var dock=document.getElementById("dock"),bottom=document.getElementById("bottomnav"),
      doubt=document.getElementById("anyDoubt"),panel=document.getElementById("sidepanel"),
      ham=document.getElementById("hamburger");
  ham.innerHTML=icon("menu");
  document.body.classList.toggle("logged-out",!S.user);
  if(!S.user){dock.innerHTML="";bottom.innerHTML="";doubt.hidden=true;
    dock.hidden=true;bottom.hidden=true;panel.hidden=true;
    panel.innerHTML="";setPanel(false);ham.hidden=true;
    document.getElementById("doubtPanel").hidden=true;return;}
  ham.hidden=false;dock.hidden=false;bottom.hidden=false;panel.hidden=false;
  panel.innerHTML='<div class="panel-head"><span class="panel-tile">'+icon("exam")+"</span>"+
    '<span><span class="panel-title">Mission <em>Far from Home</em></span><br>'+
    '<span class="panel-sub">Goethe '+S.level+' · '+totalDays()+' Tage</span></span></div>'+
    PANEL.map(function(it){
      return '<button type="button" class="panel-btn'+(it[0]==="resume"?" panel-resume":"")+
       '" data-nav="'+it[0]+'" data-active="'+(S.view===it[0])+'">'+
       '<span class="icon-tile">'+icon(it[0])+"</span><span>"+it[1]+"</span></button>";}).join("")+
    '<button type="button" class="panel-btn" id="panelLogout">'+
      '<span class="icon-tile">'+icon("logout")+"</span><span>Log out</span></button>"+
    '<div class="panel-foot">🔥 '+streak()+" din streak · "+completedCount()+"/"+totalDays()+" done"+
    '<div class="progress"><i style="width:'+Math.round(completedCount()/totalDays()*100)+'%"></i></div>'+
    dayDate(1)+" → "+dayDate(totalDays())+"<br><em>Jeden Tag ein Schritt.</em></div>";
  panel.querySelectorAll("[data-nav]").forEach(function(b){
    b.onclick=function(){panelPinned=false;setPanel(false);go(b.dataset.nav);};});
  document.getElementById("panelLogout").onclick=function(){
    panelPinned=false;setPanel(false);logout();};
  function btns(items){return items.map(function(it){
    var act=S.view===it[0]||(S.view==="lecture"&&(S.day===1?it[0]==="resume":it[0]==="lectures"));
    return '<button type="button" class="navbtn" data-nav="'+it[0]+'" data-active="'+
      act+'">'+icon(it[0])+"<span>"+it[1]+"</span></button>";}).join("");}
  dock.innerHTML=btns(DOCK);bottom.innerHTML=btns(BOTTOM);
  [dock,bottom].forEach(function(nav){nav.querySelectorAll("[data-nav]").forEach(function(b){
    b.onclick=function(){go(b.dataset.nav);};});});
  doubt.innerHTML=icon("message")+"Any Doubt";
  doubt.hidden=false; /* Any Doubt always visible, har view mein, typing ke dauraan bhi */
  initAnyDoubt();
}
/* Draggable Any Doubt pill: tap = open/close, drag = move anywhere.
   Position saved in localStorage; clamped to the viewport. */
var doubtDragInit=false;
function clampDoubtPos(left,top,el){
  var w=el.offsetWidth||150,h=el.offsetHeight||48;
  return {left:Math.max(8,Math.min(left,innerWidth-w-8)),
          top:Math.max(8,Math.min(top,innerHeight-h-8))};}
function applyDoubtPos(){
  var b=document.getElementById("anyDoubt");if(!b)return;
  try{var pos=JSON.parse(localStorage.getItem("b1-anydoubt-pos")||"null");
    if(pos&&typeof pos.left==="number"){
      var c=clampDoubtPos(pos.left,pos.top,b);
      b.style.left=c.left+"px";b.style.top=c.top+"px";
      b.style.right="auto";b.style.bottom="auto";}}catch(e){}}
function initAnyDoubt(){
  if(doubtDragInit){applyDoubtPos();return;}
  doubtDragInit=true;
  var b=document.getElementById("anyDoubt");if(!b)return;
  applyDoubtPos();
  var start=null,moved=false;
  b.addEventListener("pointerdown",function(e){
    var r=b.getBoundingClientRect();
    start={x:e.clientX,y:e.clientY,left:r.left,top:r.top};moved=false;
    try{b.setPointerCapture(e.pointerId);}catch(err){}});
  b.addEventListener("pointermove",function(e){
    if(!start)return;
    var dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.abs(dx)+Math.abs(dy)>7)moved=true;
    if(moved){var c=clampDoubtPos(start.left+dx,start.top+dy,b);
      b.style.left=c.left+"px";b.style.top=c.top+"px";
      b.style.right="auto";b.style.bottom="auto";}});
  function endDrag(){
    if(start&&moved){
      var r=b.getBoundingClientRect();
      try{localStorage.setItem("b1-anydoubt-pos",
        JSON.stringify({left:Math.round(r.left),top:Math.round(r.top)}));}catch(e){}
      b.dataset.dragged="1";
      setTimeout(function(){delete b.dataset.dragged;},80);}
    start=null;moved=false;}
  b.addEventListener("pointerup",endDrag);
  b.addEventListener("pointercancel",function(){start=null;moved=false;});
  addEventListener("resize",applyDoubtPos);
}
function updateHeader(){
  var top=document.getElementById("topbar");
  if(!top)return;
  top.classList.toggle("hidden",!(S.user&&S.view==="home"&&scrollY<=48));
}
addEventListener("scroll",updateHeader,{passive:true});
document.getElementById("anyDoubt").onclick=function(){
  if(this.dataset.dragged)return; /* drag ke baad click suppress */
  var panel=document.getElementById("doubtPanel");
  if(panel.hidden)toggleDoubt(true);else toggleDoubt(false);
};
(function(){
  var panel=document.getElementById("sidepanel"),ham=document.getElementById("hamburger");
  ham.addEventListener("click",function(ev){
    ev.stopPropagation();
    panelPinned=!panel.classList.contains("open");
    setPanel(panelPinned);});
  if(FINE){
    ham.addEventListener("mouseenter",function(){setPanel(true);});
    panel.addEventListener("mouseleave",function(){if(!panelPinned)setPanel(false);});
  }
  document.addEventListener("click",function(ev){
    if(panel.classList.contains("open")&&!panel.contains(ev.target)&&
       ev.target!==ham&&!ham.contains(ev.target)){
      panelPinned=false;setPanel(false);}});
  document.addEventListener("keydown",function(ev){
    if(ev.key==="Escape"){panelPinned=false;setPanel(false);toggleDoubt(false);
      document.getElementById("sheetRoot").innerHTML="";}});
})();

/* ---------- router (device back, no Back button) ---------- */
function bindGo(root){
  (root||app).querySelectorAll("[data-go]").forEach(function(b){
    b.onclick=function(){go(b.dataset.go,b.dataset.day?+b.dataset.day:null);};});
  (root||app).querySelectorAll("[data-speak]").forEach(function(b){
    b.onclick=function(ev){ev.stopPropagation();speak(b.dataset.speak,false);};});
  (root||app).querySelectorAll("[data-speak-slow]").forEach(function(b){
    b.onclick=function(ev){ev.stopPropagation();speak(b.dataset.speakSlow,true);};});
}
function go(view,day,push){
  if(arena&&arena.timer){clearTimeout(arena.timer);arena.timer=null;}
  if(view==="diagnostic"){go("lecture",1,push);return;}
  if(view==="resume"){var r=S.resume||{};
    if(r.view==="lecture"&&r.day){go("lecture",r.day,push);return;}
    go(r.view&&r.view!=="resume"?r.view:"home",null,push);return;}
  S.view=view;if(day)S.day=day;
  /* Home must not overwrite the saved position: Resume ("Start where you
     left") points at the last meaningful place (lecture/exam/...), and
     visiting Home to tap that card would otherwise erase it. */
  if(view!=="lecture"){document.body.classList.remove("arena-active");
    if(view!=="home")saveResume(view,null);}
  if(push!==false){
    try{history.pushState({view:view,day:S.day},"","#"+view+(view==="lecture"&&S.day?"/"+S.day:""));}catch(e){}
  }
  render();scrollTo({top:0,behavior:"instant"});
}
addEventListener("popstate",function(e){
  if(!S.user)return;
  var st=e.state;
  if(st&&st.view){go(st.view,st.day,false);return;}
  var m=location.hash.match(/^#(\w+)(?:\/(\d+))?/);
  if(m)go(m[1],m[2]?+m[2]:null,false);else go("home",null,false);
});
function render(){
  renderChrome();
  if(!S.user){authView();updateHeader();return;}
  if(!S.loaded){
    app.innerHTML='<div class="view-enter" aria-busy="true" aria-label="Tumhari progress load ho rahi hai">'+
     '<div class="skel skel-eyebrow"></div><div class="skel skel-title"></div>'+
     '<div class="skel skel-line" style="width:62%"></div>'+
     '<div class="grid cols2" style="margin-top:24px"><div class="skel skel-card"></div>'+
     '<div class="skel skel-card"></div></div><div class="skel skel-card" style="margin-top:12px"></div></div>';
    return;}
  if(S.needsOnboarding&&S.view!=="onboarding"){startOnboarding(null,false);return;}
  ({home:homeView,roadmap:roadmapView,lectures:lecturesView,exam:examView,onboarding:onboardingView,
    vocab:vocabView,docs:docsView,dashboard:dashboardView,assistant:assistantView,
    profile:profileView}[S.view]||function(){lectureView(S.day||currentDay());})();
  renderChrome();updateHeader();
}

/* ---------- boot: session persistence ---------- */
async function boot(){
  render();
  if(!sb){toast("Connection issue hai — internet check karke refresh karo.");return;}
  var r=await sb.auth.getSession();
  S.user=r.data.session?r.data.session.user:null;
  if(S.user){await loadUserData();
    var m=location.hash.match(/^#(\w+)(?:\/(\d+))?/);
    if(m&&m[1]!=="home"){S.view=m[1];if(m[2])S.day=+m[2];}
    else if(S.resume&&S.resume.view==="lecture"&&S.resume.day){S.view="lecture";S.day=S.resume.day;}
    else if(S.resume&&S.resume.view)S.view=S.resume.view;
    try{history.replaceState({view:S.view,day:S.day},"",
      "#"+S.view+(S.view==="lecture"&&S.day?"/"+S.day:""));}catch(e){}
  }
  render();
  sb.auth.onAuthStateChange(async function(event,session){
    var newUser=session?session.user:null;
    if(event==="SIGNED_IN"&&newUser&&(!S.user||S.user.id!==newUser.id)){
      S.user=newUser;S.loaded=false;render();await loadUserData();S.view="home";render();
    }else if(event==="SIGNED_OUT"){S.user=null;clearUserState();S.loaded=false;render();}
    else if(newUser){S.user=newUser;}
  });
}
window.__mastermind={S:S,genSchedule:genSchedule,applyLevel:applyLevel,totalDays:totalDays,
  introIdentity:introIdentity,updateIntroIdentity:updateIntroIdentity,
  updateDocumentTitle:updateDocumentTitle,authView:authView,missionCard:missionCard,
  isDateLocked:isDateLocked,unlockEarly:unlockEarly,scheduledISO:scheduledISO,
  overdueDays:overdueDays,streak:streak,lectureView:lectureView,go:go,
  askAssistant:askAssistant,eli5Answer:eli5Answer};
boot();
})();
