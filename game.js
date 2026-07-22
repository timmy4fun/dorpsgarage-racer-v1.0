const c=document.getElementById('game'),x=c.getContext('2d'),$=i=>document.getElementById(i);let W,H,d=Math.min(devicePixelRatio||1,2),run=0,pause=0,last=0,score=0,coins=0,lives=3,best=+localStorage.dgBest||0,targetLane=1,laneBusy=0,safeLane=1,obs=[],pick=[],parts=[],spawn=0,coinT=0,powT=0,off=0,power='',powLeft=0,inv=0,rain=0,sound=localStorage.dgSound!=='off',ac;const p={x:0,y:0,w:62,h:108};function rs(){W=innerWidth;H=innerHeight;c.width=W*d;c.height=H*d;c.style.width=W+'px';c.style.height=H+'px';x.setTransform(d,0,0,d,0,0);p.y=H-150;if(run)p.x=lane(targetLane,p.w)}onresize=rs;rs();const road=()=>{let w=Math.min(W*.78,520);return{x:(W-w)/2,w}};let engineSoundEnabled=localStorage.dgEngineSound!=='off';
let engineOsc1=null,engineOsc2=null,engineOsc3=null,engineGain=null,engineFilter=null;
let engineCycle=0,engineLaneKick=0,engineLast=0,engineGear=1,engineShiftDip=0;

function audioReady(){
 if(!sound)return false;
 ac ||= new(window.AudioContext||window.webkitAudioContext)();
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 return true
}
function tone(f=600,t=.08,type='sine',vol=.05,delay=0){
 if(!audioReady())return;
 let o=ac.createOscillator(),gn=ac.createGain(),now=ac.currentTime+delay;
 o.type=type;o.frequency.setValueAtTime(f,now);
 gn.gain.setValueAtTime(.0001,now);
 gn.gain.exponentialRampToValueAtTime(vol,now+.015);
 gn.gain.exponentialRampToValueAtTime(.0001,now+t);
 o.connect(gn);gn.connect(ac.destination);o.start(now);o.stop(now+t+.03)
}
function noise(t=.12,vol=.035){
 if(!audioReady())return;
 let n=Math.max(1,ac.sampleRate*t),b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
 let s=ac.createBufferSource(),gn=ac.createGain(),f=ac.createBiquadFilter();
 f.type='lowpass';f.frequency.value=900;gn.gain.value=vol;s.buffer=b;s.connect(f);f.connect(gn);gn.connect(ac.destination);s.start()
}
function startEngine(){
 if(!engineSoundEnabled||!audioReady()||engineOsc1)return;

 engineOsc1=ac.createOscillator();
 engineOsc2=ac.createOscillator();
 engineOsc3=ac.createOscillator();
 engineGain=ac.createGain();
 engineFilter=ac.createBiquadFilter();

 engineOsc1.type='sawtooth';
 engineOsc2.type='triangle';
 engineOsc3.type='sine';

 engineOsc1.frequency.value=48;
 engineOsc2.frequency.value=96;
 engineOsc3.frequency.value=24;

 engineFilter.type='lowpass';
 engineFilter.frequency.value=420;
 engineFilter.Q.value=.9;
 engineGain.gain.value=.0001;

 engineOsc1.connect(engineFilter);
 engineOsc2.connect(engineFilter);
 engineOsc3.connect(engineFilter);
 engineFilter.connect(engineGain);
 engineGain.connect(ac.destination);

 engineOsc1.start();
 engineOsc2.start();
 engineOsc3.start();

 engineCycle=0;
 engineGear=1;
 engineShiftDip=0;
 engineLaneKick=0;
 engineLast=performance.now();

 engineGain.gain.exponentialRampToValueAtTime(.024,ac.currentTime+.25)
}
function engineLaneBoost(){
 engineLaneKick=.12
}
function updateEngine(){
 if(!engineOsc1||!ac)return;

 const nowMs=performance.now();
 const dt=Math.min(.08,Math.max(0,(nowMs-engineLast)/1000||0));
 engineLast=nowMs;

 // De motor doorloopt steeds een versnelling:
 // lage toeren -> hoge toeren -> schakelmoment -> terug naar lage toeren.
 const cycleSpeed=.34+Math.min(.34,score/2200);
 const previousCycle=engineCycle;
 engineCycle+=dt*cycleSpeed;

 if(engineCycle>=1){
   engineCycle-=1;
   engineGear++;
   if(engineGear>5)engineGear=1;
   engineShiftDip=.16;
   tone(145+engineGear*22,.055,'square',.018);
 }

 if(engineLaneKick>0)engineLaneKick=Math.max(0,engineLaneKick-dt);
 if(engineShiftDip>0)engineShiftDip=Math.max(0,engineShiftDip-dt);

 // Niet-lineaire klim: rustig onderin, sneller richting hoge toeren.
 const climb=Math.pow(engineCycle,.78);
 const lowRpm=46+engineGear*1.5;
 const highRpm=92+Math.min(38,score/85)+engineGear*3;
 let rpm=lowRpm+(highRpm-lowRpm)*climb;

 // Tijdens schakelen valt het toerental duidelijk terug.
 if(engineShiftDip>0){
   rpm-=24*(engineShiftDip/.16);
 }

 // Kleine extra toeren bij rijstrookwissel.
 rpm+=engineLaneKick>0?10*(engineLaneKick/.12):0;

 const now=ac.currentTime;
 engineOsc1.frequency.setTargetAtTime(rpm,now,.035);
 engineOsc2.frequency.setTargetAtTime(rpm*2.01,now,.045);
 engineOsc3.frequency.setTargetAtTime(Math.max(20,rpm*.49),now,.07);

 // Volume en filter openen mee met het toerental.
 const rpmNorm=Math.max(0,Math.min(1,(rpm-lowRpm)/(highRpm-lowRpm||1)));
 const vol=.016+rpmNorm*.012-(engineShiftDip>0?.004:0);
 engineGain.gain.setTargetAtTime(Math.max(.009,vol),now,.05);
 engineFilter.frequency.setTargetAtTime(340+rpmNorm*720+score/8,now,.06)
}
function stopEngine(fast=false){
 if(!engineOsc1||!ac)return;

 let a=engineOsc1,b=engineOsc2,c=engineOsc3,gn=engineGain,now=ac.currentTime;
 let fade=fast?.12:.42;

 engineOsc1=engineOsc2=engineOsc3=engineGain=engineFilter=null;

 gn.gain.cancelScheduledValues(now);
 gn.gain.setValueAtTime(Math.max(.0001,gn.gain.value),now);
 gn.gain.exponentialRampToValueAtTime(.0001,now+fade);

 a.frequency.exponentialRampToValueAtTime(30,now+fade);
 b.frequency.exponentialRampToValueAtTime(60,now+fade);
 c.frequency.exponentialRampToValueAtTime(15,now+fade);

 a.stop(now+fade+.03);
 b.stop(now+fade+.03);
 c.stop(now+fade+.03)
}
function sfx(name){
 if(!sound)return;
 if(name==='start'){tone(330,.10,'triangle',.045);tone(495,.13,'triangle',.05,.09);tone(660,.16,'triangle',.055,.19)}
 else if(name==='lane'){tone(240,.07,'sine',.025);tone(330,.07,'sine',.018,.035)}
 else if(name==='coin'){tone(880,.08,'sine',.05);tone(1320,.11,'sine',.045,.065)}
 else if(name==='shield'){tone(420,.13,'sine',.045);tone(720,.20,'triangle',.05,.08)}
 else if(name==='power'){tone(300,.12,'triangle',.04);tone(520,.14,'triangle',.045,.08)}
 else if(name==='crash'){noise(.20,.07);tone(105,.24,'sawtooth',.065)}
 else if(name==='pause'){tone(360,.07,'square',.025)}
 else if(name==='resume'){tone(480,.08,'square',.025)}
 else if(name==='highscore'){[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.05,i*.10))}
 else if(name==='gameover'){tone(392,.18,'triangle',.05);tone(330,.20,'triangle',.05,.16);tone(262,.34,'triangle',.055,.34)}
}
function beep(f=600,t=.08){tone(f,t,'sine',.05)}function start(){audioReady();stopEngine();sfx('start');score=coins=0;lives=3;obs=[];pick=[];parts=[];spawn=.5;coinT=1;powT=5;power='';powLeft=inv=0;targetLane=1;safeLane=1;p.x=lane(targetLane,p.w);run=1;pause=0;last=performance.now();['startScreen','gameOverScreen','pauseScreen'].forEach(i=>$(i).classList.add('hidden'));['controls','hud','pauseBtn','engineSoundBtn'].forEach(i=>$(i).classList.remove('hidden'));startEngine();requestAnimationFrame(loop)}function over(){run=0;stopEngine(true);['controls','hud','pauseBtn','engineSoundBtn'].forEach(i=>$(i).classList.add('hidden'));let newBest=(score|0)>best;best=Math.max(best,score|0);localStorage.dgBest=best;$('finalScore').textContent='Score: '+(score|0);$('finalCoins').textContent='Munten: '+coins;$('bestScore').textContent=(newBest?'Nieuwe highscore: ':'Highscore: ')+best;$('gameOverScreen').classList.remove('hidden');sfx(newBest?'highscore':'gameover')}function lane(n,w){let r=road(),lw=r.w/3;return r.x+n*lw+lw/2-w/2}function car(){
let w=52,h=92;
let choices=[safeLane];
if(safeLane>0)choices.push(safeLane-1);
if(safeLane<2)choices.push(safeLane+1);
safeLane=choices[Math.random()*choices.length|0];
let blocked=[0,1,2].filter(n=>n!==safeLane);
if(Math.random()<.34)blocked.splice(Math.random()*blocked.length|0,1);
blocked.forEach(n=>obs.push({x:lane(n,w),y:-120,w,h,s:270+score/3,hue:Math.random()*360}));
}function item(type){let w=34;pick.push({type,x:lane(Math.random()*3|0,w),y:-50,w,h:w,s:245,a:0})}function hit(a,b){return a.x+8<b.x+b.w&&a.x+a.w-8>b.x&&a.y+8<b.y+b.h&&a.y+a.h-8>b.y}function burst(X,Y,col){for(let i=0;i<18;i++)parts.push({x:X,y:Y,vx:(Math.random()-.5)*300,vy:(Math.random()-.5)*300,l:.7,s:3+Math.random()*5,col})}function update(dt){let r=road(),targetX=lane(targetLane,p.w),slide=power==='turbo'?15:12;p.x+=(targetX-p.x)*Math.min(1,slide*dt);if(Math.abs(targetX-p.x)<.15)p.x=targetX;off=(off+330*dt)%72;spawn-=dt;coinT-=dt;powT-=dt;if(spawn<0){car();spawn=Math.max(.62,1.05-score/1400)}if(coinT<0){item('coin');coinT=1+Math.random()}if(powT<0){item(['shield','turbo','slow'][Math.random()*3|0]);powT=7+Math.random()*5}let slow=power==='slow'?.58:1;for(let i=obs.length-1;i>=0;i--){let o=obs[i];o.y+=o.s*dt*slow;if(hit(p,o)){obs.splice(i,1);burst(p.x+p.w/2,p.y+p.h/2,'#ff5a36');if(power!=='shield'&&inv<=0){lives--;inv=1.4;sfx('crash');if(navigator.vibrate)navigator.vibrate(100);if(!lives)return over()}}else if(o.y>H+100){obs.splice(i,1);score+=10}}for(let i=pick.length-1;i>=0;i--){let q=pick[i];q.y+=q.s*dt*slow;q.a+=dt*5;if(hit(p,q)){pick.splice(i,1);if(q.type==='coin'){coins++;score+=25;sfx('coin');burst(q.x,q.y,'#ffd54a')}else{power=q.type;powLeft=q.type==='shield'?7:5;score+=40;sfx(q.type==='shield'?'shield':'power');burst(q.x,q.y,'#74efff')}}else if(q.y>H+60)pick.splice(i,1)}if(power&&(powLeft-=dt)<=0)power='';if(inv>0)inv-=dt;score+=dt*4;updateEngine();$('score').textContent='Score '+(score|0);$('coins').textContent='🪙 '+coins;$('lives').textContent='❤️'.repeat(lives)+'🖤'.repeat(3-lives);$('power').textContent=power?({shield:'Schild',turbo:'Turbo',slow:'Vertraging'}[power])+' '+powLeft.toFixed(1)+'s':'Geen power-up';for(let i=parts.length-1;i>=0;i--){let q=parts[i];q.l-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=300*dt;if(q.l<0)parts.splice(i,1)}rain=Math.sin(score/120)>.45}function rr(a,b,w,h,r,col){x.beginPath();x.roundRect(a,b,w,h,r);x.fillStyle=col;x.fill()}function drawCar(o,me=0){
x.save();

if(me&&inv>0&&(inv*10|0)%2)x.globalAlpha=.42;

// Schaduw
x.shadowColor='rgba(0,0,0,.36)';
x.shadowBlur=12;
x.shadowOffsetY=8;

// Hoofdcarrosserie
rr(o.x,o.y,o.w,o.h,15,me?'#1677ff':`hsl(${o.hue},68%,52%)`);
x.shadowColor='transparent';

// Glans op motorkap
rr(o.x+7,o.y+7,o.w-14,11,5,'rgba(255,255,255,.18)');

// Voorruit met reflectie
rr(o.x+8,o.y+19,o.w-16,27,8,'#bfe8ff');
x.fillStyle='rgba(255,255,255,.42)';
x.fillRect(o.x+12,o.y+22,o.w-24,5);

// Middenpaneel / dak
rr(o.x+8,o.y+49,o.w-16,24,7,'rgba(0,0,0,.10)');
x.fillStyle='rgba(255,255,255,.09)';
x.fillRect(o.x+12,o.y+52,o.w-24,4);

// Achterruit
rr(o.x+9,o.y+o.h-38,o.w-18,20,7,'#25384b');
x.fillStyle='rgba(255,255,255,.16)';
x.fillRect(o.x+13,o.y+o.h-34,o.w-26,4);

// Koplampen
x.fillStyle='#ffe78a';
x.fillRect(o.x+8,o.y+3,12,5);
x.fillRect(o.x+o.w-20,o.y+3,12,5);

// Achterlichten
x.fillStyle='#e53935';
x.fillRect(o.x+8,o.y+o.h-7,11,4);
x.fillRect(o.x+o.w-19,o.y+o.h-7,11,4);

// Gele Nederlandse kentekenplaat
x.fillStyle='#ffd52f';
x.fillRect(o.x+o.w/2-13,o.y+o.h-14,26,8);
x.fillStyle='#111';
x.font='bold 6px system-ui';
x.textAlign='center';
x.textBaseline='middle';
x.fillText(me?'DG-001':'NL',o.x+o.w/2,o.y+o.h-10);

// Zijaccenten voor meer carrosseriestructuur
x.fillStyle='rgba(0,0,0,.13)';
x.fillRect(o.x+5,o.y+46,3,o.h-61);
x.fillRect(o.x+o.w-8,o.y+46,3,o.h-61);

if(me){
  if(power==='shield'){
    x.strokeStyle='#78f4ff';
    x.lineWidth=4;
    x.globalAlpha=.75+.15*Math.sin(performance.now()/130);
    x.beginPath();
    x.ellipse(o.x+o.w/2,o.y+o.h/2,o.w*.78,o.h*.64,0,0,7);
    x.stroke();
  }
}

x.restore();
}
function draw(){x.fillStyle='#71bf68';x.fillRect(0,0,W,H);let r=road();x.fillStyle='#666b70';x.fillRect(r.x,0,r.w,H);x.fillStyle='#fff';for(let l=1;l<3;l++)for(let y=-70+off;y<H;y+=72)x.fillRect(r.x+r.w*l/3-3,y,6,36);pick.forEach(q=>{x.save();x.translate(q.x+17,q.y+17);x.rotate(Math.sin(q.a)*.3);x.fillStyle=q.type==='coin'?'#ffd54a':q.type==='shield'?'#57e5ff':q.type==='turbo'?'#ff8a00':'#b388ff';x.beginPath();x.arc(0,0,15,0,7);x.fill();x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='bold 15px system-ui';x.fillText(q.type==='coin'?'€':q.type[0].toUpperCase(),0,1);x.restore()});obs.forEach(o=>drawCar(o));drawCar(p,1);parts.forEach(q=>{x.globalAlpha=q.l;x.fillStyle=q.col;x.beginPath();x.arc(q.x,q.y,q.s,0,7);x.fill()});x.globalAlpha=1;if(rain){x.strokeStyle='rgba(190,225,255,.6)';for(let i=0;i<45;i++){let a=(i*53+score*7)%W,b=(i*91+score*11)%H;x.beginPath();x.moveTo(a,b);x.lineTo(a-6,b+18);x.stroke()}x.fillStyle='rgba(10,20,40,.14)';x.fillRect(0,0,W,H)}}function loop(t){if(!run||pause)return;let dt=Math.min(.033,(t-last)/1000);last=t;update(dt);draw();if(run&&!pause)requestAnimationFrame(loop)}function changeLane(dir){if(!run||pause||laneBusy)return;let oldLane=targetLane;targetLane=Math.max(0,Math.min(2,targetLane+dir));if(targetLane!==oldLane){sfx('lane');engineLaneBoost();}laneBusy=1;setTimeout(()=>laneBusy=0,110)}$('leftBtn').onpointerdown=e=>{e.preventDefault();changeLane(-1)};$('rightBtn').onpointerdown=e=>{e.preventDefault();changeLane(1)};c.onpointerdown=e=>{if(run&&!pause)changeLane(e.clientX<W/2?-1:1)};document.addEventListener('keydown',e=>{if(e.repeat)return;if(e.key==='ArrowLeft'){e.preventDefault();changeLane(-1)}if(e.key==='ArrowRight'){e.preventDefault();changeLane(1)}if(e.key===' '&&run){e.preventDefault();$('pauseBtn').click()}});
function updateEngineSoundButton(){
 const b=document.getElementById('engineSoundBtn');
 if(!b)return;
 b.textContent=engineSoundEnabled?'🚗🔊':'🚗🔇';
 b.setAttribute('aria-label',engineSoundEnabled?'Motorgeluid uitzetten':'Motorgeluid aanzetten');
}

$('startBtn').onclick=$('restartBtn').onclick=start;$('pauseBtn').onclick=()=>{sfx('pause');stopEngine(false);pause=1;$('pauseScreen').classList.remove('hidden');$('controls').classList.add('hidden')};$('resumeBtn').onclick=()=>{sfx('resume');startEngine();pause=0;$('pauseScreen').classList.add('hidden');$('controls').classList.remove('hidden');last=performance.now();requestAnimationFrame(loop)};
$('engineSoundBtn').onclick=()=>{
 engineSoundEnabled=!engineSoundEnabled;
 localStorage.dgEngineSound=engineSoundEnabled?'on':'off';
 updateEngineSoundButton();
 if(engineSoundEnabled){
   if(sound&&run&&!pause)startEngine();
 }else{
   stopEngine(false);
 }
};
updateEngineSoundButton();

$('soundBtn').onclick=()=>{sound=!sound;localStorage.dgSound=sound?'on':'off';$('soundBtn').textContent='Geluid: '+(sound?'aan':'uit');if(sound){audioReady();sfx('start');if(engineSoundEnabled&&run&&!pause)startEngine()}else stopEngine()};$('soundBtn').textContent='Geluid: '+(sound?'aan':'uit');draw();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
