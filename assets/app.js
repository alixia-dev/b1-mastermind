/* B1 Mastermind standalone app — Supabase auth + per-user data.
   Publishable key is a public client key; RLS protects every row. */
(function(){
"use strict";
var SUPABASE_URL="https://goiedamkziqcjavwrjom.supabase.co";
var SUPABASE_KEY="sb_publishable_9foO6SslPP3NBo7tz__Psg_KQMem9JJ";
var C=window.B1_CONTENT;
var sb=null;
try{ sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY); }catch(e){ sb=null; }

var S={user:null,profile:null,progress:{},attempts:[],errors:[],vocab:{},activity:{},
  resume:{view:"home",day:null},view:"home",day:null,loaded:false,dbError:null};
var app=document.getElementById("app");
var START=new Date(2026,11,11);

function esc(x){return String(x==null?"":x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function dayDate(day){var d=new Date(START);d.setDate(d.getDate()+(day-1));
  return d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"});}
function phaseOf(day){for(var i=0;i<C.PHASES.length;i++){if(day>=C.PHASES[i].from&&day<=C.PHASES[i].to)return C.PHASES[i];}return C.PHASES[0];}
function todayStr(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function toast(msg){var t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove("show");},3400);}
function speak(text,slow){try{var u=new SpeechSynthesisUtterance(text);u.lang="de-DE";u.rate=slow?0.62:0.92;
  var vs=speechSynthesis.getVoices().filter(function(v){return v.lang&&v.lang.indexOf("de")===0;});
  if(vs.length)u.voice=vs[0];speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){toast("Audio is device par available nahi.");}}
function speakBtn(word){return '<button type="button" class="speak" data-speak="'+esc(word)+'" aria-label="Listen: '+esc(word)+'">🔊</button>';}

var ICONS={home:'<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>',
 roadmap:'<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 19h7a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8"/>',
 lectures:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
 resume:'<path d="M6 4l14 8-14 8z"/>',
 exam:'<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
 vocab:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>',
 dashboard:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
 assistant:'<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/>',
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>'};
function icon(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[n]||"")+"</svg>";}
var DOCK=[["home","Home"],["roadmap","Roadmap"],["lectures","Lectures"],["resume","Resume"],
  ["exam","Exam"],["vocab","Vocab"],["dashboard","Dashboard"],["assistant","Assistant"],["profile","Profile"]];
var BOTTOM=[["home","Home"],["roadmap","Roadmap"],["lectures","Lectures"],["vocab","Vocab"],["assistant","Assistant"]];

/* ---------- background: magnetic dots + cursor glow ---------- */
(function(){
  var cv=document.getElementById("dots"),ctx=cv.getContext&&cv.getContext("2d"),glow=document.getElementById("glow");
  if(!ctx)return;
  var W,H,dots=[],mx=-999,my=-999,fine=window.matchMedia("(pointer:fine)").matches;
  function build(){W=cv.width=innerWidth;H=cv.height=innerHeight;dots=[];
    for(var x=26;x<W;x+=52)for(var y=26;y<H;y+=52)
      dots.push({x:x,y:y,ox:x,oy:y,vx:0,vy:0,c:Math.random()<.12?"45,212,191":(Math.random()<.08?"255,122,24":"255,255,255"),
        a:Math.random()<.12?.11:(Math.random()<.08?.09:.06)});}
  build();addEventListener("resize",build);
  if(fine)addEventListener("pointermove",function(e){mx=e.clientX;my=e.clientY;
    glow.style.left=mx+"px";glow.style.top=my+"px";});
  (function loop(){ctx.clearRect(0,0,W,H);
    for(var i=0;i<dots.length;i++){var d=dots[i];
      if(fine){var dx=mx-d.x,dy=my-d.y,dist=Math.hypot(dx,dy);
        if(dist<130&&dist>1){d.vx+=dx/dist*.55;d.vy+=dy/dist*.55;}
        d.vx+=(d.ox-d.x)*.045;d.vy+=(d.oy-d.y)*.045;d.vx*=.82;d.vy*=.82;d.x+=d.vx;d.y+=d.vy;}
      ctx.beginPath();ctx.arc(d.x,d.y,1.6,0,7);ctx.fillStyle="rgba("+d.c+","+d.a+")";ctx.fill();}
    requestAnimationFrame(loop);})();
})();

/* ---------- intro (session only, tap to skip) ---------- */
(function(){
  var el=document.getElementById("intro");
  if(sessionStorage.getItem("b1-intro")){el.remove();return;}
  el.innerHTML='<div class="glass intro-card"><div class="eyebrow">Mission Far from Home</div>'+
    '<div class="big">B1 MASTERMIND</div><p class="route" style="color:var(--dim);font-weight:700">Gujranwala → Deutschland</p>'+
    '<p><small class="dim">80 days · Goethe-Zertifikat B1 · tap to enter</small></p></div>';
  var done=false;
  function close(){if(done)return;done=true;sessionStorage.setItem("b1-intro","1");
    el.classList.add("gone");setTimeout(function(){el.remove();},650);}
  el.addEventListener("click",close);setTimeout(close,3400);
})();

/* ---------- data layer ---------- */
function dbFail(e){S.dbError=(e&&e.message)||"Database error";
  toast("Data sync issue: "+S.dbError+" (schema SQL run hua hai?)");}
async function loadUserData(){
  S.progress={};S.attempts=[];S.errors=[];S.vocab={};S.activity={};S.dbError=null;
  if(!sb||!S.user)return;
  try{
    var uid=S.user.id;
    var r=await Promise.all([
      sb.from("profiles").select("*").eq("id",uid).maybeSingle(),
      sb.from("day_progress").select("*").eq("user_id",uid),
      sb.from("attempts").select("*").eq("user_id",uid).order("created_at",{ascending:false}).limit(500),
      sb.from("error_list").select("*").eq("user_id",uid).eq("resolved",false).order("created_at",{ascending:false}).limit(100),
      sb.from("vocab_marks").select("*").eq("user_id",uid),
      sb.from("activity_days").select("*").eq("user_id",uid),
      sb.from("resume_state").select("*").eq("user_id",uid).maybeSingle()
    ]);
    for(var i=0;i<r.length;i++)if(r[i].error)throw r[i].error;
    S.profile=r[0].data;
    r[1].data.forEach(function(p){S.progress[p.day]=p;});
    S.attempts=r[2].data;S.errors=r[3].data;
    r[4].data.forEach(function(v){S.vocab[v.day+"|"+v.word]=v;});
    r[5].data.forEach(function(a){S.activity[a.activity_date]=true;});
    if(r[6].data)S.resume=r[6].data;
    await markActivity();
  }catch(e){dbFail(e);}
  S.loaded=true;
}
async function markActivity(){
  var t=todayStr();if(S.activity[t]||!sb||!S.user)return;S.activity[t]=true;
  var r=await sb.from("activity_days").upsert({user_id:S.user.id,activity_date:t});
  if(r.error)dbFail(r.error);
}
async function saveResume(view,day){
  S.resume={view:view,day:day||null};
  if(!sb||!S.user)return;
  var r=await sb.from("resume_state").upsert({user_id:S.user.id,view:view,day:day||null,
    scroll_y:Math.round(scrollY),updated_at:new Date().toISOString()});
  if(r.error)dbFail(r.error);
}
async function recordAttempt(day,ex,correct,given){
  S.attempts.unshift({day:day,exercise_id:ex.id,concept:ex.concept,correct:correct,answer:given});
  if(!sb||!S.user)return;
  var r=await sb.from("attempts").insert({user_id:S.user.id,day:day,exercise_id:ex.id,
    concept:ex.concept,correct:correct,answer:String(given).slice(0,300)});
  if(r.error)dbFail(r.error);
  if(!correct){
    var er={user_id:S.user.id,day:day,concept:ex.concept,prompt:ex.prompt,
      wrong_answer:String(given).slice(0,300),correct_answer:ex.answer,explanation:ex.explanation};
    S.errors.unshift(er);
    var r2=await sb.from("error_list").insert(er);if(r2.error)dbFail(r2.error);
  }
}
async function completeDay(day,score,total){
  S.progress[day]={day:day,status:"completed",arena_score:score,arena_total:total};
  if(!sb||!S.user)return;
  var r=await sb.from("day_progress").upsert({user_id:S.user.id,day:day,status:"completed",
    arena_score:score,arena_total:total,completed_at:new Date().toISOString(),
    updated_at:new Date().toISOString()});
  if(r.error)dbFail(r.error);
}
async function markVocab(day,word,known){
  var key=day+"|"+word,cur=S.vocab[key]||{box:1};
  var box=known?Math.min(5,(cur.box||1)+1):1;
  var due=new Date();due.setDate(due.getDate()+(known?[1,2,4,7,14][box-1]:0));
  var row={user_id:S.user?S.user.id:null,day:day,word:word,known:known,box:box,
    due_at:due.toISOString().slice(0,10),updated_at:new Date().toISOString()};
  S.vocab[key]=row;
  if(!sb||!S.user)return;
  var r=await sb.from("vocab_marks").upsert(row);if(r.error)dbFail(r.error);
}
function completedCount(){return Object.keys(S.progress).filter(function(d){return S.progress[d].status==="completed";}).length;}
function currentDay(){for(var d=1;d<=80;d++)if(!S.progress[d]||S.progress[d].status!=="completed")return d;return 80;}
function streak(){var n=0,d=new Date();
  if(!S.activity[todayStr()])d.setDate(d.getDate()-1);
  while(true){var k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    if(S.activity[k]){n++;d.setDate(d.getDate()-1);}else break;}
  return n;}

/* ---------- auth ---------- */
var authMode="login",authNotice="";
function validEmail(e){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);}
function pwScore(p){var s=0;if(p.length>=8)s++;if(p.length>=12)s++;
  if(/[a-z]/.test(p)&&/[A-Z]/.test(p))s++;if(/\d/.test(p))s++;if(/[^A-Za-z0-9]/.test(p))s++;return s;}
function fieldErr(id,msg){var i=document.getElementById(id),e=document.getElementById(id+"-err");
  if(i)i.setAttribute("aria-invalid",msg?"true":"false");
  if(e){e.textContent=msg||"";e.classList.toggle("show",!!msg);}return !msg;}
function authView(){
  var signup=authMode==="signup";
  app.innerHTML='<div class="auth-wrap reveal"><div class="eyebrow">Mission Far from Home</div>'+
   '<h1>B1 Mastermind</h1><p class="lede">80-day Goethe B1 system. Login karo — tumhari progress, streak, errors aur vocab sirf tumhari.</p>'+
   '<div class="glass" style="margin-top:22px">'+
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
   '<button class="btn btn-solid" id="authBtn" type="submit" style="width:100%;justify-content:center;margin-top:22px">'+
     (signup?"Create account":"Log in")+"</button>"+
   '<div class="err" id="form-err" style="text-align:center"></div></form>'+
   (signup?"":'<p style="text-align:center;margin:14px 0 0"><a href="#" id="forgot">Password bhool gaye?</a></p>')+
   "</div><p style='text-align:center'><small class='dim'>Har user ka data Row Level Security se alag aur mehfooz hai.</small></p></div>";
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
    if(!sb){toast("Supabase load nahi hua — internet check karo.");return;}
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
    if(!sb){fieldErr("form","Supabase load nahi hua — internet check karke refresh karo.");return;}
    var btn=document.getElementById("authBtn");btn.disabled=true;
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
        toast("Welcome to B1 Mastermind!");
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
      fieldErr("form",m);btn.disabled=false;
      btn.textContent=signup?"Create account":"Log in";
    }
  };
}
async function logout(){if(sb)await sb.auth.signOut();S.user=null;S.profile=null;S.loaded=false;render();}

/* ---------- views ---------- */
function displayName(){return (S.profile&&S.profile.display_name)||
  (S.user&&S.user.user_metadata&&S.user.user_metadata.display_name)||
  (S.user?S.user.email.split("@")[0]:"Student");}
function homeView(){
  var done=completedCount(),cur=currentDay(),pct=Math.round(done/80*100);
  var acc=S.attempts.length?Math.round(S.attempts.filter(function(a){return a.correct;}).length/S.attempts.length*100):0;
  app.innerHTML='<div class="reveal"><div class="eyebrow">Mission Far from Home</div>'+
   "<h1>Assalam-o-Alaikum, "+esc(displayName())+"</h1>"+
   '<section class="glass mission jelly" aria-label="Mission ID">'+
   '<div class="eyebrow">Mission ID · B1 Mastermind</div>'+
   '<h2 style="color:var(--text);margin:.15em 0">'+esc(displayName().toUpperCase())+"</h2>"+
   '<div class="route"><span>Gujranwala</span><span class="line"></span><span>✈</span><span class="line"></span><span>Deutschland</span></div>'+
   '<div class="stats"><div><b>'+done+"/80</b><span>Days done</span></div>"+
   "<div><b>"+streak()+"</b><span>Day streak</span></div>"+
   "<div><b>"+acc+"%</b><span>Arena accuracy</span></div>"+
   "<div><b>"+S.errors.length+"</b><span>Open errors</span></div></div>"+
   '<div class="progress" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
   '<p style="margin:18px 0 0;display:flex;gap:10px;flex-wrap:wrap">'+
   '<button class="btn btn-solid" data-go="lecture" data-day="'+cur+'">Resume — Day '+cur+": "+esc(C.ROADMAP[cur-1])+"</button>"+
   '<button class="btn btn-ghost" data-go="roadmap">Roadmap dekho</button></p></section>'+
   '<div class="grid cols3" style="margin-top:16px">'+
   C.PHASES.map(function(p){var pd=0;for(var d=p.from;d<=p.to;d++)if(S.progress[d]&&S.progress[d].status==="completed")pd++;
     return '<section class="glass list-card jelly"><div class="eyebrow">Phase '+p.id+" · "+p.range+"</div>"+
     '<h3 style="color:var(--text)">'+esc(p.name)+"</h3><p style='color:var(--dim)'>"+esc(p.tagline)+"</p>"+
     "<p><strong style='color:var(--teal)'>"+pd+" / "+(p.to-p.from+1)+" done</strong></p></section>";}).join("")+
   "</div>"+
   (S.dbError?'<div class="notice warn">Data sync issue: '+esc(S.dbError)+' — Supabase mein schema.sql run karna baaki ho sakta hai.</div>':"")+
   "</div>";
}
function lecRow(day){
  var p=S.progress[day],done=p&&p.status==="completed";
  return '<button type="button" class="glass list-card lec'+(done?" done":"")+'" data-go="lecture" data-day="'+day+'" style="margin:10px 0">'+
   '<span class="num">'+(done?"✓":day)+'</span><span><span class="t">Day '+day+" — "+esc(C.ROADMAP[day-1])+"</span>"+
   '<span class="s" style="display:block">'+dayDate(day)+" · "+esc(phaseOf(day).name)+
   (C.AUTHORED[day]?" · full lecture live":"")+(done&&p.arena_total?" · arena "+p.arena_score+"/"+p.arena_total:"")+
   "</span></span></button>";
}
function roadmapView(){
  app.innerHTML='<div class="reveal"><div class="eyebrow">80 Days · '+dayDate(1)+" → "+dayDate(80)+"</div>"+
   "<h1>Roadmap</h1><p class='lede'>Phase 1 Bridge + Präteritum, Phase 2 Core B1 Grammar, Phase 3 Skills, Phase 4 Exam. Har module 60/100 alag chahiye.</p>"+
   C.PHASES.map(function(p){var rows="";for(var d=p.from;d<=p.to;d++)rows+=lecRow(d);
     return '<h2 style="margin-top:34px">Phase '+p.id+" — "+esc(p.name)+'</h2><p style="color:var(--dim)">'+
       p.range+" · "+esc(p.tagline)+"</p>"+rows;}).join("")+"</div>";
}
function lecturesView(){
  app.innerHTML='<div class="reveal"><div class="eyebrow">Library</div><h1>Lectures</h1>'+
   '<p class="lede">Saare 80 lectures open hain. Full deep theory authored days par live hai, baaki par standalone topic introduction.</p>'+
   '<input id="lecSearch" type="text" placeholder="Lecture search karo… (maslan Passiv)" aria-label="Search lectures" />'+
   '<div id="lecList" style="margin-top:14px"></div></div>';
  var list=document.getElementById("lecList");
  function draw(q){var html="";for(var d=1;d<=80;d++){
      if(q&&C.ROADMAP[d-1].toLowerCase().indexOf(q)<0)continue;html+=lecRow(d);}
    list.innerHTML=html||'<p style="color:var(--dim)">Koi lecture match nahi hua.</p>';bindGo(list);}
  draw("");
  document.getElementById("lecSearch").addEventListener("input",function(e){draw(e.target.value.trim().toLowerCase());});
}

var arena=null,gateState={};
function lectureView(day){
  S.day=day;saveResume("lecture",day);
  var parent=C.PARENTS[day],auth=C.AUTHORED[day],p=S.progress[day];
  var html='<div class="reveal"><div class="eyebrow">Day '+day+" · "+dayDate(day)+" · "+esc(phaseOf(day).name)+"</div>"+
   "<h1>"+esc(C.ROADMAP[day-1])+"</h1>"+
   (p&&p.status==="completed"?'<p><span class="chip" data-active="true">✓ Completed'+(p.arena_total?" · arena "+p.arena_score+"/"+p.arena_total:"")+"</span></p>":"")+
   '<section class="glass theory-section"><header class="theory-head"><span class="theory-num">0</span><span>'+
   '<span class="theory-layer">Topic introduction — standalone</span><h3>'+esc(parent.name)+" hai kya?</h3></span></header>"+
   '<div class="theory-body"><p>'+esc(parent.intro)+'</p><p class="cue-box"><strong>Cue:</strong> '+esc(parent.cue)+"</p></div></section>";
  if(day===1){
    html+='<section class="glass"><h3 style="color:var(--text)">Diagnostic — timed A2 check</h3>'+
     '<p style="color:var(--dim)">Har pillar se sawal. Jawab do, gap list khud banegi — errors tumhari error list mein save honge.</p>'+
     '<div id="diagBox"></div></section>';
    app.innerHTML=html+"</div>";bindGo(app);diagArena();return;
  }
  if(auth){
    html+='<div class="glass" style="display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center">'+
     '<span class="eyebrow">Surface rule</span><span class="font-display" style="font-size:20px;color:var(--text)">'+esc(auth.surface)+"</span></div>"+
     auth.theory+
     '<section class="glass theory-section"><header class="theory-head"><span class="theory-num">★</span><span>'+
     '<span class="theory-layer">Exactly 20 words</span><h3>Vocabulary — Day '+day+"</h3></span></header>"+
     '<div class="vocab-grid" style="margin-top:14px">'+
     auth.vocab.map(function(w,i){return '<div class="vocab-item"><span style="color:var(--dim);font-weight:700">'+(i+1)+
       '</span><span class="w de">'+esc(w[0])+"</span>"+speakBtn(w[0])+'<span class="m">'+esc(w[1])+"</span></div>";}).join("")+
     '</div><p style="margin-top:14px"><button class="btn btn-ghost" data-go="vocab">Flashcards mein revise karo</button></p></section>'+
     '<section class="glass" id="gateBox"></section><section id="arenaBox" style="margin-top:20px"></section>';
  }else{
    html+='<section class="glass"><h3 style="color:var(--text)">Full deep theory is din par khulegi</h3>'+
     '<p style="color:var(--dim)">Upar wali standalone introduction abhi ke liye hai. Is lecture ki mukammal deep theory, exactly 20 vocabulary words aur 16-question arena us ke din par authored hogi — fabricated content nahi dala gaya.</p>'+
     '<p><button class="btn btn-solid" data-go="lecture" data-day="'+currentDay()+'">Current day par wapas</button></p></section>';
  }
  app.innerHTML=html+"</div>";bindGo(app);
  if(auth)renderGate(day);
}
function renderGate(day){
  var box=document.getElementById("gateBox");if(!box)return;
  if(gateState[day]==="clear"){box.innerHTML='<h3 style="color:var(--text)">Confusion Gate — clear ✓</h3><p style="color:var(--dim)">Arena neeche open hai. 16 questions, auto-next.</p>';
    startArena(day);return;}
  box.innerHTML='<h3 style="color:var(--text)">Confusion Gate</h3>'+
   '<p>Theory parh li? <strong>Koi confusion baaki hai?</strong> Agar hai to pehle Any Doubt se pooch lo — exercise us ke baad hi faida degi.</p>'+
   '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-solid" id="gateClear">Sab clear hai — arena shuru karo</button>'+
   '<button class="btn btn-orange" id="gateDoubt">Confusion hai — Any Doubt</button></p>';
  document.getElementById("gateClear").onclick=function(){gateState[day]="clear";renderGate(day);};
  document.getElementById("gateDoubt").onclick=function(){go("assistant");};
}
function normAns(s){return String(s).trim().toLowerCase().replace(/\s+/g," ").replace(/[.!?]+$/,"");}
function startArena(day){
  arena={day:day,idx:0,score:0,answered:false,picked:[]};
  drawQuestion();
}
function drawQuestion(){
  var box=document.getElementById("arenaBox");if(!box||!arena)return;
  var qs=C.AUTHORED[arena.day].arena;
  if(arena.idx>=qs.length){
    completeDay(arena.day,arena.score,qs.length);markActivity();
    box.innerHTML='<section class="glass"><div class="eyebrow">Arena complete</div>'+
     '<h2 style="color:var(--text)">Score: '+arena.score+" / "+qs.length+"</h2>"+
     '<p style="color:var(--dim)">Progress tumhare account mein save ho gayi. Ghalat jawab error list mein hain — Dashboard se dekho.</p>'+
     '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-solid" data-go="lecture" data-day="'+Math.min(80,arena.day+1)+'">Next day</button>'+
     '<button class="btn btn-ghost" data-go="dashboard">Dashboard</button></p></section>';
    bindGo(box);return;
  }
  var q=qs[arena.idx];arena.answered=false;arena.picked=[];
  var body="";
  if(q.kind==="mcq")body=q.options.map(function(o){return '<button type="button" class="opt" data-opt="'+esc(o)+'">'+esc(o)+"</button>";}).join("");
  else if(q.kind==="builder")body='<p id="built" class="de" style="min-height:34px;font-size:19px"></p>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+q.words.map(function(w){return '<button type="button" class="chip" data-word="'+esc(w)+'">'+esc(w)+"</button>";}).join("")+"</div>"+
    '<p style="display:flex;gap:10px"><button class="btn btn-solid" id="checkBtn">Check</button><button class="btn btn-ghost" id="resetBtn">Reset</button></p>';
  else body='<input id="fillIn" type="text" autocomplete="off" placeholder="'+(q.kind==="double"?"form1 + form2":"Apna jawab likho")+'" aria-label="Your answer" />'+
    '<p><button class="btn btn-solid" id="checkBtn">Check</button></p>';
  box.innerHTML='<section class="glass"><div class="eyebrow">Exercise Arena · '+(arena.idx+1)+" / "+qs.length+" · "+esc(q.concept)+"</div>"+
   '<div class="progress"><i style="width:'+Math.round(arena.idx/qs.length*100)+'%"></i></div>'+
   '<p style="font-size:19px;font-weight:600;margin-top:18px">'+esc(q.prompt)+"</p>"+body+
   '<p><small class="dim">Hint: '+esc(q.hint)+'</small></p><div id="fb"></div></section>';
  box.querySelectorAll("[data-opt]").forEach(function(b){b.onclick=function(){answerArena(b.dataset.opt,b);};});
  box.querySelectorAll("[data-word]").forEach(function(b){b.onclick=function(){
    if(arena.answered)return;arena.picked.push(b.dataset.word);b.disabled=true;b.style.opacity=.35;
    document.getElementById("built").textContent=arena.picked.join(" ");};});
  var rb=document.getElementById("resetBtn");
  if(rb)rb.onclick=function(){drawQuestion();};
  var cb=document.getElementById("checkBtn");
  if(cb)cb.onclick=function(){
    var given=q.kind==="builder"?arena.picked.join(" "):document.getElementById("fillIn").value;
    if(!String(given).trim()){toast("Pehle jawab likho / banao.");return;}
    answerArena(given,null);};
  var fi=document.getElementById("fillIn");
  if(fi){fi.focus();fi.addEventListener("keydown",function(e){if(e.key==="Enter")cb.click();});}
}
function answerArena(given,btn){
  if(!arena||arena.answered)return;arena.answered=true;
  var q=C.AUTHORED[arena.day].arena[arena.idx];
  var correct=normAns(given)===normAns(q.answer);
  if(correct)arena.score++;
  recordAttempt(arena.day,q,correct,given);
  if(btn)btn.classList.add(correct?"right":"wrong");
  var fb=document.getElementById("fb");
  fb.innerHTML='<div class="feedback '+(correct?"ok":"bad")+'"><strong>'+
    (correct?"✓ Sahi!":"✗ Ghalat — sahi jawab: "+esc(q.answer))+"</strong><p>"+esc(q.explanation)+"</p>"+
    '<button class="btn btn-solid" id="nextBtn">'+(arena.idx+1>=C.AUTHORED[arena.day].arena.length?"Result dekho":"Next question")+"</button></div>";
  document.getElementById("nextBtn").onclick=function(){arena.idx++;drawQuestion();
    document.getElementById("arenaBox").scrollIntoView({behavior:"smooth",block:"start"});};
}
function diagArena(){
  var box=document.getElementById("diagBox"),idx=0,score=0;
  function draw(){
    if(idx>=C.DIAGNOSTIC.length){
      completeDay(1,score,C.DIAGNOSTIC.length);
      box.innerHTML="<h3 style='color:var(--text)'>Diagnostic score: "+score+" / "+C.DIAGNOSTIC.length+"</h3>"+
       '<p style="color:var(--dim)">Ghalat pillars tumhari error list mein save ho gaye hain — yehi tumhari A2-gap list hai.</p>'+
       '<button class="btn btn-solid" data-go="lecture" data-day="2">Day 2 shuru karo</button>';bindGo(box);return;}
    var q=C.DIAGNOSTIC[idx];
    box.innerHTML='<div class="eyebrow">'+(idx+1)+" / "+C.DIAGNOSTIC.length+" · "+esc(q.pillar)+"</div>"+
     '<p style="font-size:19px;font-weight:600">'+esc(q.prompt)+"</p>"+
     q.options.map(function(o){return '<button type="button" class="opt" data-opt="'+esc(o)+'">'+esc(o)+"</button>";}).join("")+
     '<div id="diagFb"></div>';
    box.querySelectorAll("[data-opt]").forEach(function(b){b.onclick=function(){
      var correct=b.dataset.opt===q.answer;if(correct)score++;
      recordAttempt(1,{id:"diag"+idx,concept:q.pillar,prompt:q.prompt,answer:q.answer,explanation:q.why},correct,b.dataset.opt);
      b.classList.add(correct?"right":"wrong");
      document.getElementById("diagFb").innerHTML='<div class="feedback '+(correct?"ok":"bad")+'"><strong>'+
        (correct?"✓ Sahi!":"✗ Sahi jawab: "+esc(q.answer))+"</strong><p>"+esc(q.why)+'</p>'+
        '<button class="btn btn-solid" id="diagNext">Next</button></div>';
      document.getElementById("diagNext").onclick=function(){idx++;draw();};
    };});
  }
  draw();
}

function examView(){
  app.innerHTML='<div class="reveal"><div class="eyebrow">Goethe-Zertifikat B1 · official format</div><h1>Exam Prep</h1>'+
   '<p class="lede">Har module 60/100 alag chahiye, koi compensation nahi. Modules alag alag retake ho sakte hain.</p>'+
   '<div class="grid cols2" style="margin-top:18px">'+
   C.EXAM_MODULES.map(function(m){var det=(C.MODULE_DETAILS[m.name]||[]).map(function(x){return "<li>"+esc(x)+"</li>";}).join("");
     return '<section class="glass list-card jelly"><div class="eyebrow">'+esc(m.time)+" · "+esc(m.detail)+"</div>"+
     '<h3 style="color:var(--text)">'+esc(m.name)+'</h3><p style="color:var(--dim)">'+esc(m.note)+"</p><ul>"+det+"</ul></section>";}).join("")+
   "</div>"+
   '<section class="glass" style="margin-top:16px"><h3 style="color:var(--text)">Schreiben tasks</h3>'+
   C.WRITING_TASKS.map(function(t){return "<p><strong>"+esc(t.label||t.title||"Task")+"</strong> — "+esc(t.detail||t.prompt||"")+"</p>";}).join("")+
   '<h3 style="color:var(--text)">Sprechen Teil 2 — 5 Folien</h3><ol>'+
   C.SPRECHEN_FOLIEN.map(function(f){return "<li><strong>"+esc(f[0])+"</strong> — "+esc(f[1])+"</li>";}).join("")+"</ol>"+
   '<h3 style="color:var(--text)">Meinung phrase bank</h3><p>'+
   C.OPINION_PHRASES.map(function(p){return '<span class="chip" style="display:inline-block;margin:4px">'+esc(p)+"</span>";}).join("")+
   "</p></section></div>";
}
var flash={queue:[],idx:0,flipped:false,reviewed:0};
function vocabPool(){
  var pool=[];
  Object.keys(C.AUTHORED).forEach(function(day){
    C.AUTHORED[day].vocab.forEach(function(w){pool.push({day:+day,word:w[0],meaning:w[1],example:w[2]});});});
  return pool;
}
function vocabView(){
  var pool=vocabPool(),today=todayStr();
  var due=pool.filter(function(w){var m=S.vocab[w.day+"|"+w.word];return !m||m.due_at<=today;});
  flash={queue:due.length?due:pool,idx:0,flipped:false,reviewed:0};
  app.innerHTML='<div class="reveal"><div class="eyebrow">Vocab Vault · spaced repetition</div><h1>Vocabulary</h1>'+
   '<p class="lede">'+pool.length+" words authored days se · <strong style='color:var(--teal)'>"+due.length+
   " aaj due</strong> hain. Card tap karo, phir batao yaad tha ya nahi — schedule khud banta hai.</p>"+
   '<div id="flashBox"></div>'+
   '<h2 style="margin-top:34px">All words</h2><div class="vocab-grid">'+
   pool.map(function(w){var m=S.vocab[w.day+"|"+w.word];
     return '<div class="vocab-item"><span class="w de">'+esc(w.word)+"</span>"+speakBtn(w.word)+
     '<span class="m">'+esc(w.meaning)+(m?" · box "+m.box:"")+"</span></div>";}).join("")+
   "</div></div>";
  drawFlash();
}
function drawFlash(){
  var box=document.getElementById("flashBox");if(!box)return;
  if(flash.idx>=flash.queue.length){
    box.innerHTML='<section class="glass" style="text-align:center"><h3 style="color:var(--text)">Session complete ✓</h3>'+
     '<p style="color:var(--dim)">'+flash.reviewed+' words review hue. Kal due words phir ayenge.</p>'+
     '<button class="btn btn-solid" data-go="vocab">Dobara</button></section>';bindGo(box);return;}
  var w=flash.queue[flash.idx];
  box.innerHTML='<section class="glass flash jelly" id="flashCard" role="button" tabindex="0" aria-label="Flashcard, tap to flip">'+
   '<div class="eyebrow">Day '+w.day+" · "+(flash.idx+1)+" / "+flash.queue.length+"</div>"+
   '<div class="word">'+esc(w.word)+"</div>"+
   (flash.flipped?'<div class="mean">'+esc(w.meaning)+'</div><p style="color:var(--dim)">'+esc(w.example)+"</p>"
                 :'<p style="color:var(--dim)">Tap karke meaning dekho</p>')+
   "</section>"+
   '<p style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">'+
   '<button class="btn btn-ghost" id="flashSpeak">🔊 Suno</button>'+
   '<button class="btn btn-ghost" id="flashSlow">🐢 Slow</button>'+
   (flash.flipped?'<button class="btn btn-solid" id="flashKnow">✓ Yaad tha</button>'+
     '<button class="btn btn-orange" id="flashDont">✗ Yaad nahi</button>':"")+"</p>";
  var card=document.getElementById("flashCard");
  card.onclick=function(){flash.flipped=!flash.flipped;drawFlash();};
  card.onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();card.onclick();}};
  document.getElementById("flashSpeak").onclick=function(){speak(w.word,false);};
  document.getElementById("flashSlow").onclick=function(){speak(w.word,true);};
  var k=document.getElementById("flashKnow"),dn=document.getElementById("flashDont");
  if(k)k.onclick=async function(){await markVocab(w.day,w.word,true);flash.reviewed++;flash.idx++;flash.flipped=false;drawFlash();};
  if(dn)dn.onclick=async function(){await markVocab(w.day,w.word,false);flash.reviewed++;flash.idx++;flash.flipped=false;drawFlash();};
}
function dashboardView(){
  var done=completedCount(),cur=currentDay();
  var acc=S.attempts.length?Math.round(S.attempts.filter(function(a){return a.correct;}).length/S.attempts.length*100):0;
  var known=Object.keys(S.vocab).filter(function(k){return S.vocab[k].known;}).length;
  var cal="";for(var d=1;d<=80;d++){
    var isDone=S.progress[d]&&S.progress[d].status==="completed";
    cal+='<i class="'+(isDone?"done":d===cur?"today":"")+'" title="Day '+d+" — "+esc(C.ROADMAP[d-1])+'">'+(isDone?"✓":d)+"</i>";}
  app.innerHTML='<div class="reveal"><div class="eyebrow">Tumhari progress</div><h1>Dashboard</h1>'+
   '<div class="grid cols3">'+
   '<section class="glass list-card"><div class="eyebrow">Streak</div><h2 style="color:var(--text)">'+streak()+' din</h2><p style="color:var(--dim)">Roz login + practice streak barhata hai.</p></section>'+
   '<section class="glass list-card"><div class="eyebrow">Progress</div><h2 style="color:var(--text)">'+done+' / 80</h2><div class="progress"><i style="width:'+Math.round(done/80*100)+'%"></i></div></section>'+
   '<section class="glass list-card"><div class="eyebrow">Accuracy · Vocab</div><h2 style="color:var(--text)">'+acc+'% · '+known+'</h2><p style="color:var(--dim)">Arena accuracy · known words</p></section></div>'+
   '<section class="glass" style="margin-top:16px"><h3 style="color:var(--text)">80-day calendar</h3><div class="cal">'+cal+"</div></section>"+
   '<section class="glass" style="margin-top:16px"><h3 style="color:var(--text)">Error list ('+S.errors.length+')</h3>'+
   (S.errors.length?S.errors.slice(0,20).map(function(e){
     return '<p style="border-bottom:1px solid var(--border);padding:10px 0"><strong style="color:var(--orange)">'+esc(e.concept)+
     '</strong> <small class="dim">Day '+(e.day||"—")+"</small><br>"+esc(e.prompt||"")+
     '<br><span style="color:#ffb27a">Tumhara: '+esc(e.wrong_answer||"")+'</span> → <span class="de">'+esc(e.correct_answer||"")+"</span>"+
     (e.explanation?"<br><small class='dim'>"+esc(e.explanation)+"</small>":"")+"</p>";}).join("")
    :'<p style="color:var(--dim)">Abhi koi error nahi — arena khelo, ghaltiyan yahan jama hongi taake drill ho sake.</p>')+
   "</section></div>";
}
function assistantView(){
  app.innerHTML='<div class="reveal"><div class="eyebrow">AI Tutor</div><h1>Assistant</h1>'+
   '<section class="glass"><h3 style="color:var(--text)">Gemini wiring pending hai</h3>'+
   '<p style="color:var(--dim)">Standalone app mein live Gemini assistant server-side function se jurega taake API key mehfooz rahe. '+
   'Tab tak apna sawal yahan likho — <strong>Ask Muse</strong> button sawal + lesson context copy kar dega, MFFH chat mein paste kar do.</p>'+
   '<label class="f" for="askText">Tumhara sawal</label>'+
   '<textarea id="askText" rows="4" placeholder="Maslan: weil aur denn mein farq samjhao…"></textarea>'+
   '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-solid" id="askCopy">Ask Muse — copy karo</button></p>'+
   '<div id="askMsg"></div></section></div>';
  document.getElementById("askCopy").onclick=async function(){
    var q=document.getElementById("askText").value.trim();
    if(!q){toast("Pehle sawal likho.");return;}
    var ctx=S.day?(" (Context: Day "+S.day+" — "+C.ROADMAP[S.day-1]+")"):" (Context: General Goethe B1)";
    try{await navigator.clipboard.writeText(q+ctx);
      document.getElementById("askMsg").innerHTML='<div class="notice">Copy ho gaya — MFFH chat mein paste kar do.</div>';
    }catch(e){document.getElementById("askMsg").innerHTML='<div class="notice warn">Copy nahi hua — text manually select karke copy karo.</div>';}
  };
}
function profileView(){
  app.innerHTML='<div class="reveal"><div class="eyebrow">Account</div><h1>Profile</h1>'+
   '<section class="glass"><p><strong style="font-size:20px">'+esc(displayName())+"</strong><br>"+
   '<span style="color:var(--dim)">'+esc(S.user?S.user.email:"")+"</span></p>"+
   '<p style="color:var(--dim)">Progress: '+completedCount()+'/80 days · Streak: '+streak()+' din · Errors open: '+S.errors.length+"</p>"+
   '<p style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-solid" data-go="dashboard">Dashboard</button>'+
   '<button class="btn btn-orange" id="logoutBtn">Log out</button></p></section></div>';
  document.getElementById("logoutBtn").onclick=logout;
  bindGo(app);
}

/* ---------- router / chrome ---------- */
function renderChrome(){
  var dock=document.getElementById("dock"),bottom=document.getElementById("bottomnav"),
      top=document.getElementById("topbar"),doubt=document.getElementById("anyDoubt");
  if(!S.user){dock.innerHTML="";bottom.innerHTML="";top.innerHTML="";top.classList.add("hidden");doubt.hidden=true;return;}
  function btns(items){return items.map(function(it){
    return '<button type="button" class="navbtn" data-nav="'+it[0]+'" data-active="'+(S.view===it[0])+'">'+
      icon(it[0])+"<span>"+it[1]+"</span></button>";}).join("");}
  dock.innerHTML=btns(DOCK);bottom.innerHTML=btns(BOTTOM);
  [dock,bottom].forEach(function(nav){nav.querySelectorAll("[data-nav]").forEach(function(b){
    b.onclick=function(){go(b.dataset.nav);};});});
  top.innerHTML='<div class="topbar-pill"><span class="dot"></span>B1 Mastermind · Day '+currentDay()+
    ' · 🔥 '+streak()+"</div>";
  doubt.hidden=S.view!=="lecture";
}
function updateHeader(){
  var top=document.getElementById("topbar");
  var show=S.user&&S.view==="home"&&scrollY<140;
  top.classList.toggle("hidden",!show);
}
addEventListener("scroll",updateHeader,{passive:true});
function bindGo(root){
  (root||app).querySelectorAll("[data-go]").forEach(function(b){
    b.onclick=function(){go(b.dataset.go,b.dataset.day?+b.dataset.day:null);};});
  (root||app).querySelectorAll("[data-speak]").forEach(function(b){
    b.onclick=function(ev){ev.stopPropagation();speak(b.dataset.speak,false);};});
}
function go(view,day){
  if(view==="resume"){var r=S.resume||{};
    if(r.view==="lecture"&&r.day){go("lecture",r.day);return;}
    go(r.view&&r.view!=="resume"?r.view:"home");return;}
  S.view=view;if(day)S.day=day;
  if(view!=="lecture")saveResume(view,null);
  render();scrollTo({top:0,behavior:"instant"});
}
function render(){
  renderChrome();updateHeader();
  if(!S.user){authView();return;}
  if(!S.loaded){app.innerHTML='<div class="glass" style="text-align:center;margin-top:8vh"><h2 style="color:var(--text)">Loading…</h2><p style="color:var(--dim)">Tumhari progress load ho rahi hai.</p></div>';return;}
  ({home:homeView,roadmap:roadmapView,lectures:lecturesView,exam:examView,
    vocab:vocabView,dashboard:dashboardView,assistant:assistantView,profile:profileView}[S.view]||
    function(){lectureView(S.day||currentDay());})();
  if(S.view!=="lecture"&&S.view!=="lectures")bindGo(app);
  renderChrome();updateHeader();
}
document.getElementById("anyDoubt").onclick=function(){go("assistant");};

/* ---------- boot: session persistence ---------- */
async function boot(){
  render();
  if(!sb){toast("Supabase CDN load nahi hua — internet check karo.");return;}
  var r=await sb.auth.getSession();
  S.user=r.data.session?r.data.session.user:null;
  if(S.user){await loadUserData();
    if(S.resume&&S.resume.view==="lecture"&&S.resume.day){S.view="lecture";S.day=S.resume.day;}
    else if(S.resume&&S.resume.view)S.view=S.resume.view;}
  render();
  sb.auth.onAuthStateChange(async function(event,session){
    var newUser=session?session.user:null;
    if(event==="SIGNED_IN"&&newUser&&(!S.user||S.user.id!==newUser.id)){
      S.user=newUser;S.loaded=false;render();await loadUserData();S.view="home";render();
    }else if(event==="SIGNED_OUT"){S.user=null;S.loaded=false;render();}
    else if(newUser){S.user=newUser;}
  });
}
boot();
})();
