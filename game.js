(() => {
  'use strict';
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {hud:$('hud'), title:$('title-screen'), pause:$('pause-screen'), result:$('result-screen'), boss:$('boss-hud'), health:$('health-fill'), special:$('special-fill'), level:$('level'), coins:$('coins'), stage:$('stage-name'), stageNo:$('stage-number'), progress:$('progress-fill'), bossFill:$('boss-fill'), bossName:$('boss-name'), toast:$('toast'), resultCoins:$('result-coins'), resultTitle:$('result-title'), resultCopy:$('result-copy'), resultEyebrow:$('result-eyebrow'), continue:$('continue-button')};
  const W=480,H=270, ground=218, stageLength=900, totalStages=4, worldEnd=stageLength*totalStages;
  const stages=[{name:'SUNSET VILLAGE',sky:'#ea8c7d',far:'#8d526b',mid:'#563d63',front:'#362d50',floor:'#554061',accent:'#f7b76a',light:'#ffda92'},{name:'WHISPERING WOODS',sky:'#6e9a91',far:'#3c656e',mid:'#31515e',front:'#243d4d',floor:'#354858',accent:'#9bd28f',light:'#dbf0a4'},{name:'CRYSTAL CAVES',sky:'#574f81',far:'#3c3d70',mid:'#2b315a',front:'#202944',floor:'#303553',accent:'#8adcf0',light:'#c7edff'},{name:'IRONCLAD BASE',sky:'#9b596d',far:'#603d5e',mid:'#3f334f',front:'#29283e',floor:'#39354a',accent:'#ff8e7a',light:'#ffd1a0'}];
  let mode='title',last=0,time=0,shake=0,toastTimer=0,stageIndex=0,coins=0,highScore=0;
  const keys=new Set(), pressed=new Set(), touch=new Set();
  const player={x:90,y:ground,lane:0,vx:0,vy:0,facing:1,hp:100,maxHp:100,special:0,attack:'',attackT:0,attackHit:false,attackCd:0,invuln:0,anim:0,combo:0,comboT:0,flash:0,knock:0};
  const enemies=[],loot=[],particles=[],projectiles=[];
  const bossNames=['THE BRUISER','MOSSBACK','CAVE MAULER','COMMANDER VEX'];
  const boss={active:false,dead:false,x:0,lane:0,hp:0,maxHp:0,kind:'boss',name:'',anim:0,state:'approach',timer:0,attackHit:false,invuln:0};
  const enemySeeds=[];
  for(let s=0;s<4;s++){
    const base=s*stageLength;
    enemySeeds.push({x:base+245,type:'thug'},{x:base+410,type:'ranger'},{x:base+565,type:'brute'},{x:base+670,type:'thug'});
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const rand=(a,b)=>a+Math.random()*(b-a);
  function resetMission(){
    player.x=90;player.y=ground;player.lane=0;player.vx=0;player.vy=0;player.hp=100;player.special=0;player.attack='';player.attackT=0;player.attackCd=0;player.invuln=0;player.anim=0;player.combo=0;player.comboT=0;player.flash=0;player.knock=0;
    coins=0;stageIndex=0;enemies.length=loot.length=particles.length=projectiles.length=0;enemySeeds.forEach((e,i)=>enemies.push({...e,lane:(i%3-1)*7,hp:e.type==='brute'?70:e.type==='ranger'?38:48,maxHp:e.type==='brute'?70:e.type==='ranger'?38:48,anim:Math.random()*8,state:'approach',timer:rand(.1,1),attackHit:false,invuln:0,dead:false}));
    boss.active=false;boss.dead=false;updateHUD();
  }
  function startGame(){resetMission();mode='playing';ui.title.hidden=true;ui.pause.hidden=true;ui.result.hidden=true;ui.hud.hidden=false;ui.boss.hidden=true;toast('ROUND 1 — GO!');}
  function pauseGame(){if(mode==='playing'){mode='paused';ui.pause.hidden=false;}else if(mode==='paused'){mode='playing';ui.pause.hidden=true;}}
  function endResult(win){mode=win?'won':'lost';ui.boss.hidden=true;ui.result.hidden=false;ui.resultEyebrow.textContent=win?'CITY SAVED':'KNOCKED OUT';ui.resultTitle.innerHTML=win?'NICE WORK<span>!</span>':'ONE MORE ROUND<span>?</span>';ui.resultCopy.textContent=win?'The whole city owes you one.':'Heroes get back up. Ready for a rematch?';ui.resultCoins.textContent=String(coins).padStart(3,'0');ui.continue.textContent=win?'PLAY AGAIN  →':'TRY AGAIN  →';}
  function toast(text){ui.toast.textContent=text;ui.toast.classList.add('show');toastTimer=1.65;}
  const stageFor=x=>clamp(Math.floor(x/stageLength),0,3);
  function updateHUD(){
    ui.health.style.width=`${clamp(player.hp/player.maxHp*100,0,100)}%`;ui.special.style.width=`${clamp(player.special,0,100)}%`;ui.coins.textContent=String(coins).padStart(3,'0');
    stageIndex=stageFor(player.x);ui.stage.textContent=stages[stageIndex].name;ui.stageNo.textContent=String(stageIndex+1).padStart(2,'0');ui.level.textContent=String(1+Math.floor(coins/8)).padStart(2,'0');ui.progress.style.width=`${clamp((player.x%stageLength)/stageLength*100,0,100)}%`;
    ui.boss.hidden=!boss.active; if(boss.active){ui.bossName.textContent=boss.name;ui.bossFill.style.width=`${clamp(boss.hp/boss.maxHp*100,0,100)}%`;}
  }
  function attack(kind){
    if(mode!=='playing'||player.attackCd>0||player.attackT>0)return;
    if(kind==='special'){
      if(player.special<100){toast('SPECIAL NOT READY');return;}
      player.special=0;player.attack='special';player.attackT=.58;player.attackCd=.68;player.attackHit=false;
      projectiles.push({x:player.x+player.facing*18,y:player.y-20,lane:player.lane,vx:player.facing*290,life:1.1});
      for(const e of enemies)if(!e.dead&&Math.abs(e.x-player.x)<118&&Math.abs(e.lane-player.lane)<28)damageEnemy(e,34,player.facing);
      if(boss.active&&Math.abs(boss.x-player.x)<150)damageBoss(26);
      burst(player.x,player.y-22,'#73f0df',14);shake=7;return;
    }
    player.attack=kind;player.attackT=kind==='kick'?.34:.28;player.attackCd=kind==='kick'?.4:.31;player.attackHit=false;player.comboT=.8;player.combo=kind==='kick'?0:(player.combo+1)%3;
  }
  function damageEnemy(e,amount,direction){if(e.dead||e.invuln>0)return;e.hp-=amount;e.invuln=.16;e.state='hurt';e.timer=.22;e.x+=direction*5;burst(e.x,e.y-16,e.type==='ranger'?'#ff9b87':'#ffdc8e',5);if(e.hp<=0){e.dead=true;burst(e.x,e.y-14,'#ff6c86',10);const drops=1+Math.floor(Math.random()*2);for(let i=0;i<drops;i++)loot.push({x:e.x+rand(-9,9),y:e.y-9,lane:e.lane,type:'coin',spin:rand(0,6),life:12});if(Math.random()<.18)loot.push({x:e.x+5,y:e.y-10,lane:e.lane,type:'heart',spin:0,life:10});player.special=clamp(player.special+13,0,100);}}
  function damageBoss(amount){if(!boss.active||boss.dead||boss.invuln>0)return;boss.hp-=amount;boss.invuln=.14;boss.state='hurt';boss.timer=.26;burst(boss.x,boss.y-28,'#ffd36a',9);shake=5;if(boss.hp<=0){boss.dead=true;boss.active=false;for(let i=0;i<10;i++)loot.push({x:boss.x+rand(-25,25),y:boss.y-10,lane:boss.lane,type:'coin',spin:rand(0,6),life:10});toast('BOSS DOWN!');player.special=100;if(stageIndex===3){setTimeout(()=>{if(mode==='playing')endResult(true)},900);}else{setTimeout(()=>{if(mode==='playing'){player.x=Math.max(player.x,(stageIndex+1)*stageLength+28);toast('AREA CLEAR — KEEP MOVING!')}},1100);}}}
  function hurtPlayer(amount,sourceX){if(player.invuln>0||mode!=='playing')return;player.hp-=amount;player.invuln=1;player.knock=sourceX<player.x?1:-1;player.vx=player.knock*76;player.flash=.2;shake=6;burst(player.x,player.y-20,'#ff647e',8);if(player.hp<=0){player.hp=0;updateHUD();setTimeout(()=>{if(mode==='playing')endResult(false)},500);}}
  function burst(x,y,color,n){for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-75,75),vy:rand(-100,25),life:rand(.2,.55),max:.55,color,size:Math.random()<.5?2:3});}
  function spawnBoss(s){if(boss.dead||boss.active)return;boss.active=true;boss.dead=false;boss.x=s*stageLength+stageLength-105;boss.lane=0;boss.name=bossNames[s];boss.maxHp=180+s*35;boss.hp=boss.maxHp;boss.anim=0;boss.state='approach';boss.timer=.7;boss.attackHit=false;boss.invuln=0;ui.boss.hidden=false;toast('BOSS INCOMING!');}
  function triggerPlayerAttack(){
    if(player.attackT<=0||player.attackHit||player.attack==='special')return;
    const isKick=player.attack==='kick',range=isKick?42:31,damage=isKick?26:18;
    let target=null,best=Infinity;
    for(const e of enemies){if(e.dead)continue;const dx=(e.x-player.x)*player.facing,dy=Math.abs(e.lane-player.lane);if(dx> -8&&dx<range&&dy<23&&dx<best){target=e;best=dx;}}
    if(target){damageEnemy(target,damage+(player.combo===2?8:0),player.facing);player.attackHit=true;player.special=clamp(player.special+(isKick?10:7),0,100);}
    if(boss.active&&!boss.dead){const dx=(boss.x-player.x)*player.facing;if(dx>-14&&dx<(isKick?57:42)&&Math.abs(boss.lane-player.lane)<28){damageBoss(damage);player.attackHit=true;player.special=clamp(player.special+9,0,100);}}
  }
  function update(dt){
    time+=dt;if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('show');}
    if(mode!=='playing')return;
    const left=keys.has('ArrowLeft')||keys.has('a')||touch.has('left'),right=keys.has('ArrowRight')||keys.has('d')||touch.has('right'),up=keys.has('ArrowUp')||keys.has('w'),down=keys.has('ArrowDown')||keys.has('s');
    let mx=(right?1:0)-(left?1:0),my=(down?1:0)-(up?1:0);
    if(player.knock!==0){player.knock=0;}else{player.vx=mx*112;}
    if(mx)player.facing=mx>0?1:-1;player.lane=clamp(player.lane+my*83*dt,-14,14);
    if(pressed.has(' ')||pressed.has('ArrowUp')||touch.has('jump')){if(player.y>=ground-1&&player.vy===0){player.vy=-205;player.anim=0;}}
    if(pressed.has('z')||pressed.has('j')||touch.has('punch'))attack('punch');if(pressed.has('x')||pressed.has('k')||touch.has('kick'))attack('kick');if(pressed.has('c')||pressed.has('l')||touch.has('special'))attack('special');
    player.x=clamp(player.x+player.vx*dt,20,worldEnd-35);player.y+=player.vy*dt;if(player.y<ground){player.vy+=520*dt;}else{player.y=ground;player.vy=0;}
    player.anim+=dt*(Math.abs(player.vx)>.1?10:3);if(player.attackT>0){player.attackT-=dt;triggerPlayerAttack();if(player.attackT<=0)player.attack='';}if(player.attackCd>0)player.attackCd-=dt;if(player.invuln>0)player.invuln-=dt;if(player.comboT>0)player.comboT-=dt;else player.combo=0;if(player.flash>0)player.flash-=dt;
    const current=stageFor(player.x);if(current>stageIndex){toast(['','NEW AREA — THE WOODS','INTO THE CAVES','THEIR BASE IS AHEAD'][current]);}stageIndex=current;
    if((stageIndex+1)*stageLength-player.x<205&&!boss.dead&&!boss.active)spawnBoss(stageIndex);
    for(const e of enemies){if(e.dead||Math.abs(e.x-player.x)>230)continue;e.anim+=dt*5;if(e.invuln>0)e.invuln-=dt;if(e.state==='hurt'){e.timer-=dt;if(e.timer<=0)e.state='approach';continue;}const dx=player.x-e.x,dy=player.lane-e.lane,dist=Math.abs(dx);if(dist>24){e.x+=Math.sign(dx)*Math.min(Math.abs(dx),e.type==='brute'?35:48)*dt;e.lane+=Math.sign(dy)*Math.min(Math.abs(dy),22)*dt;}else e.x+=Math.sign(dx)*5*dt;
      e.timer-=dt;if(e.timer<=0&&dist<66&&Math.abs(dy)<24){e.state='windup';e.timer=e.type==='brute'?.75:e.type==='ranger'?.55:.48;e.attackHit=false;}else if(e.timer<=0&&dist>=66)e.timer=.2;
      if(e.state==='windup'&&e.timer<=0){e.state='strike';e.timer=e.type==='brute'?.4:.25;if(Math.abs(dx)<(e.type==='brute'?42:34)&&Math.abs(dy)<23)hurtPlayer(e.type==='brute'?17:e.type==='ranger'?10:12,e.x);}
      else if(e.state==='strike'&&e.timer<=0){e.state='approach';e.timer=rand(.35,.8);}
      if(e.type==='ranger'&&dist>95&&dist<190&&e.state==='approach'&&Math.random()<dt*.28){projectiles.push({x:e.x,y:e.y-23,lane:e.lane,vx:Math.sign(dx)*115,life:2,hostile:true});}
    }
    if(boss.active){boss.anim+=dt*4;if(boss.invuln>0)boss.invuln-=dt;let dx=player.x-boss.x,dist=Math.abs(dx),dy=player.lane-boss.lane;if(boss.state==='hurt'){boss.timer-=dt;if(boss.timer<=0)boss.state='approach';}else{if(dist>43){boss.x+=Math.sign(dx)*Math.min(dist-42,36)*dt;boss.lane+=Math.sign(dy)*Math.min(Math.abs(dy),20)*dt;}boss.timer-=dt;if(boss.timer<=0&&dist<92){boss.state='windup';boss.timer=.78;boss.attackHit=false;}else if(boss.timer<=0)boss.timer=.2;if(boss.state==='windup'&&boss.timer<=0){boss.state='strike';boss.timer=.36;if(dist<64&&Math.abs(dy)<28)hurtPlayer(24,boss.x);burst(boss.x,boss.y-10,'#ffb878',7);shake=5;}else if(boss.state==='strike'&&boss.timer<=0){boss.state='approach';boss.timer=.55;}}}
    for(let i=loot.length-1;i>=0;i--){let a=loot[i];a.life-=dt;a.spin+=dt*6;if(Math.abs(a.x-player.x)<17&&Math.abs(a.lane-player.lane)<22&&Math.abs(a.y-player.y)<35){if(a.type==='coin'){coins++;player.special=clamp(player.special+3,0,100);if(coins%5===0)toast('5 COINS — SPECIAL CHARGED!');}else{player.hp=clamp(player.hp+25,0,100);toast('HEALTH +25');}loot.splice(i,1);continue;}if(a.life<=0)loot.splice(i,1);}
    for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i];p.x+=p.vx*dt;p.life-=dt;if(p.hostile&&Math.abs(p.x-player.x)<12&&Math.abs(p.lane-player.lane)<22){hurtPlayer(9,p.x);p.life=0;}if(!p.hostile){for(const e of enemies)if(!e.dead&&Math.abs(p.x-e.x)<18&&Math.abs(p.lane-e.lane)<25){damageEnemy(e,28,player.facing);p.life=0;}if(boss.active&&Math.abs(p.x-boss.x)<25&&Math.abs(p.lane-boss.lane)<28){damageBoss(24);p.life=0;}}if(p.life<=0)projectiles.splice(i,1);}
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=180*dt;p.life-=dt;if(p.life<=0)particles.splice(i,1);}
    updateHUD();pressed.clear();
  }
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));};
  function drawBackground(cam){
    const s=stages[stageFor(cam+W/2)];
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,s.sky);sky.addColorStop(.69,s.far);sky.addColorStop(1,s.floor);ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    // Tiny stars, birds, or drifting cave motes.
    for(let i=0;i<34;i++){let x=((i*83-cam*.16)%540+540)%540-25,y=(i*47%123)+16;if(stageFor(cam+x)===2)rect(x,y,1,1,'#b9dff0aa');else if(stageFor(cam+x)===3&&i%4===0)rect(x,y,2,2,'#ffbb8b66');}
    const sunY=stageFor(cam+W/2)===0?62:45;ctx.fillStyle=s.light+'77';ctx.beginPath();ctx.arc(365,sunY,27,0,Math.PI*2);ctx.fill();ctx.fillStyle=s.light;ctx.beginPath();ctx.arc(365,sunY,19,0,Math.PI*2);ctx.fill();
    // Broken distant roofline / canyon / cave teeth.
    for(let i=-1;i<8;i++){const wx=Math.floor(cam*.3/95)*95+i*95,screen=wx-cam*.3,stage=stageFor(wx/0.3);const pal=stages[stage];let h=34+(Math.abs(Math.sin(i*8.7))*42);rect(screen,151-h,77,h+36,pal.far);rect(screen+5,154-h,65,3,pal.mid);if(stage===0||stage===3){for(let j=0;j<4;j++)rect(screen+10+j*16,158-h+12,7,12,j%2?'#ffd37a77':'#ffd37a44');}else if(stage===1){rect(screen+25,150-h,26,h+3,pal.mid);rect(screen+34,146-h,8,16,pal.accent+'88');}else{for(let j=0;j<5;j++)rect(screen+j*15,154-h+(j%2)*6,3,h,pal.accent+'44');}}
    // Parallax midground silhouettes.
    for(let i=-1;i<7;i++){let wx=Math.floor(cam*.58/115)*115+i*115,screen=wx-cam*.58,st=stageFor(wx/.58),pal=stages[st];if(st===0){rect(screen+8,129,73,48,pal.mid);rect(screen+2,123,87,8,'#302c4e');rect(screen+20,105,49,23,'#654264');rect(screen+17,101,55,5,pal.accent);rect(screen+35,112,17,17,'#3c3150');rect(screen+15,137,11,15,'#f9bc6c99');rect(screen+59,137,12,11,'#f9bc6c88');}else if(st===1){rect(screen+38,95,13,100,pal.mid);rect(screen+17,120,54,8,pal.mid);rect(screen+4,127,80,7,pal.mid);rect(screen+19,107,12,18,pal.accent+'aa');rect(screen+69,108,4,74,'#273f4d');}else if(st===2){rect(screen+4,119,80,64,pal.mid);for(let j=0;j<4;j++)rect(screen+12+j*19,111+(j%2)*8,5,62,pal.accent+'55');rect(screen+8,164,72,2,'#90dceb66');}else{rect(screen+9,105,71,84,pal.mid);rect(screen+4,100,82,8,'#312b43');rect(screen+18,121,8,5,pal.accent);rect(screen+45,121,8,5,'#ef667c');rect(screen+68,121,8,5,pal.accent);rect(screen+26,143,34,32,'#302d43');rect(screen+38,148,10,22,'#ff947a77');}}
    // Ground strip, lane perspective and luminous cracks.
    rect(0,ground+3,W,H-ground,stages[stageFor(cam+W/2)].floor);rect(0,ground+2,W,2,'#201d34');
    for(let i=-1;i<13;i++){let x=((i*47-cam*.92)%560+560)%560-40;rect(x,ground+17+(i%3)*11,22+(i%4)*8,1,'#d4a77720');if(i%3===0)rect(x+8,ground+5,2,2,stages[stageFor(cam+x)].accent+'88');}
    // Foreground props move slowly with the camera, breaking up the horizon.
    for(let i=-1;i<7;i++){const wx=Math.floor(cam/145)*145+i*145,screen=wx-cam,st=stageFor(wx),pal=stages[st];if(st===0){rect(screen+27,ground-34,5,34,'#322840');rect(screen+23,ground-37,13,5,'#d39a68');rect(screen+29,ground-52,2,15,'#ffd37a');rect(screen+24,ground-42,12,2,'#f3c985');}else if(st===1){rect(screen+22,ground-45,8,45,'#4a3b47');rect(screen+9,ground-59,34,21,pal.front);rect(screen+17,ground-65,23,11,pal.mid);rect(screen+26,ground-70,8,8,pal.accent);rect(screen+20,ground-48,13,4,'#91bd87');}else if(st===2){rect(screen+30,ground-34,3,34,'#27364c');rect(screen+27,ground-41,9,9,pal.accent+'99');rect(screen+4,ground-18,8,18,'#20283e');rect(screen+8,ground-21,5,4,'#9ce9f0');}else{rect(screen+15,ground-40,38,40,'#272738');rect(screen+18,ground-48,34,8,'#4c3b52');rect(screen+29,ground-33,8,8,'#ff847c');rect(screen+43,ground-33,6,8,'#e8c46c');rect(screen+9,ground-5,54,5,'#7d4857');}}
  }
  function drawHero(x,feet,scale=1,face=player.facing,anim=player.anim,attack=player.attack,flash=player.flash){
    ctx.save();ctx.translate(Math.round(x),Math.round(feet));ctx.scale(scale,scale);if(face<0)ctx.scale(-1,1);
    let run=Math.sin(anim)*2,jump=player.y<ground-2,hit=attack==='punch'||attack==='kick'||attack==='special';
    if(flash>0&&Math.floor(time*18)%2===0)ctx.globalAlpha=.38;
    // Shoes and legs.
    rect(-10, -8,10,7,'#261f3d');rect(2,-8,11,7,'#261f3d');rect(-9,-12+(!jump?run:0),7,8,'#ef617e');rect(1,-12+(!jump?-run:0),8,8,'#ef617e');rect(-8,-21,7,11,'#3f315b');rect(2,-21,7,11,'#3f315b');
    // Jacket, belt, arms.
    rect(-10,-33,20,15,'#e64e79');rect(-8,-36,17,17,'#f36d84');rect(-8,-24,17,3,'#f5c46d');rect(-1,-23,4,4,'#fff0a8');rect(-14,-32,6,13,'#f5b578');rect(9,-32,6,13,'#f5b578');
    if(hit&&attack==='punch'){rect(9,-32,13,7,'#f5b578');rect(19,-34,7,9,'#ffe0a3');}else if(hit&&attack==='kick'){rect(4,-16,17,6,'#f36d84');rect(18,-18,8,7,'#f5b578');}else if(hit&&attack==='special'){rect(11,-34,12,7,'#64dfd6');rect(19,-37,6,7,'#b1fff1');}else{rect(-15,-31,7,9,'#f5b578');rect(10,-31,7,9,'#f5b578');}
    // Neck and head, signature headband.
    rect(-4,-41,9,7,'#d99070');rect(-8,-54,17,16,'#d99070');rect(-8,-55,17,8,'#332844');rect(-7,-57,17,4,'#3f3459');rect(-8,-50,17,4,'#ffd36a');rect(4,-49,2,3,'#211e37');rect(7,-45,7,2,'#d47770');rect(8,-54,12,3,'#ff617e');rect(15,-55,9,2,'#ff617e');
    // Highlights.
    rect(-7,-35,4,3,'#ff9b90');rect(-6,-52,4,2,'#f4b18a');
    ctx.restore();
  }
  function drawEnemy(e,sx){
    const isB=e.type==='brute',isR=e.type==='ranger',face=player.x<e.x?-1:1,feet=e.y+e.lane;ctx.save();ctx.translate(Math.round(sx),Math.round(feet));ctx.scale(face,1);if(e.invuln>0&&Math.floor(time*24)%2===0)ctx.globalAlpha=.45;
    let bob=Math.sin(e.anim)*1.3;const shirt=isB?'#554665':isR?'#318084':'#67506e',pants=isR?'#374153':'#393246';
    rect(-12,-7,11,6,'#211d31');rect(2,-7,11,6,'#211d31');rect(-10,-13+bob,8,7,pants);rect(2,-13-bob,8,7,pants);rect(-11,-29,22,17,shirt);rect(-14,-28,6,13,'#d39a72');rect(9,-28,6,13,'#d39a72');rect(-7,-38,15,11,'#bf866c');rect(-8,-40,17,6,isR?'#243d4d':'#3c304b');rect(2,-34,2,2,'#ffe4b3');rect(7,-34,2,2,'#ffe4b3');rect(-7,-24,15,3,isR?'#e6be63':'#e8a06c');
    if(e.state==='windup'){rect(10,-35,12,5,'#d39a72');rect(19,-37,6,7,'#efbd86');}else{rect(10,-27,8,6,'#d39a72');}
    if(isB){rect(-12,-41,24,7,'#a16b7d');rect(-12,-36,3,5,'#7e5269');rect(9,-36,3,5,'#7e5269');}
    if(isR){rect(-10,-17,20,5,'#e2bf72');rect(12,-29,14,3,'#483949');rect(23,-31,3,7,'#c5ab86');}
    ctx.restore();
  }
  function drawBoss(cam){if(!boss.active)return;const x=boss.x-cam,feet=ground+boss.lane;if(x<-70||x>W+70)return;ctx.save();ctx.translate(Math.round(x),Math.round(feet));ctx.scale(player.x<boss.x?-1:1,1);if(boss.invuln>0&&Math.floor(time*22)%2===0)ctx.globalAlpha=.45;let bob=Math.sin(boss.anim)*1.5;rect(-23,-8,20,8,'#282137');rect(4,-8,21,8,'#282137');rect(-21,-19+bob,16,13,'#47394f');rect(5,-19-bob,16,13,'#47394f');rect(-25,-49,50,32,'#654158');rect(-29,-45,9,24,'#98705e');rect(20,-45,9,24,'#98705e');rect(-19,-59,38,15,'#966b61');rect(-22,-62,44,8,'#362a43');rect(-13,-54,4,3,'#ffdf9a');rect(8,-54,4,3,'#ffdf9a');rect(-14,-40,28,5,'#f0c26d');rect(-5,-40,10,7,'#ff637e');if(boss.state==='windup'){rect(20,-50,22,9,'#b58067');rect(37,-53,11,14,'#d5a17d');}ctx.restore();}
  function draw(){
    const cam=clamp(player.x-145,0,worldEnd-W);ctx.save();if(shake>0){ctx.translate(rand(-shake,shake),rand(-shake,shake));shake=Math.max(0,shake-.45);}drawBackground(cam);
    // Mission gates indicate each new environment.
    for(let i=1;i<4;i++){const x=i*stageLength-cam;if(x>-5&&x<W+5){rect(x-2,95,4,126,'#241e36');rect(x-19,99,38,3,stages[i].accent);rect(x-14,103,28,13,'#242038cc');ctx.fillStyle=stages[i].accent;ctx.font='7px monospace';ctx.textAlign='center';ctx.fillText(`AREA 0${i+1}`,x,112);}}
    // Coins and health pickups.
    for(const a of loot){const x=a.x-cam,y=a.y+Math.sin(a.spin)*2;if(a.type==='coin'){rect(x-4,y-5,8,10,'#e99f4c');rect(x-3,y-6,6,10,'#ffd96e');rect(x-1,y-4,2,6,'#fff0aa');}else{rect(x-6,y-5,12,10,'#e64e79');rect(x-4,y-7,3,3,'#e64e79');rect(x+1,y-7,3,3,'#e64e79');rect(x-1,y-3,2,7,'#fff4dc');rect(x-4,y,8,2,'#fff4dc');}}
    for(const p of projectiles){const x=p.x-cam;rect(x-3,p.y-3,7,7,p.hostile?'#ff976f':'#6df1d5');rect(x-7,p.y-1,14,2,p.hostile?'#ffbc7788':'#6df1d588');}
    const actors=enemies.filter(e=>!e.dead).map(e=>({y:e.y+e.lane,x:e.x,ref:e}));if(boss.active)actors.push({y:ground+boss.lane,x:boss.x,boss:true});actors.push({y:player.y+player.lane,x:player.x,player:true});actors.sort((a,b)=>a.y-b.y);
    for(const a of actors){const sx=a.x-cam;if(a.player){if(!(player.invuln>0&&Math.floor(time*18)%2===0))drawHero(sx,a.y,1,player.facing,player.anim,player.attack,player.flash);if(player.attack==='special'&&player.attackT>.35){ctx.globalAlpha=.5;ctx.strokeStyle='#68f2db';ctx.lineWidth=2;ctx.beginPath();ctx.arc(sx,a.y-25,44+(Math.sin(time*24)*5),0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}}else if(a.boss)drawBoss(cam);else{drawEnemy(a.ref,sx);if(a.ref.hp<a.ref.maxHp){rect(sx-12,a.y-50,24,3,'#211b31');rect(sx-11,a.y-49,22*clamp(a.ref.hp/a.ref.maxHp,0,1),1,'#ff8d7c');}}}
    for(const p of particles){rect(p.x-cam,p.y,p.size,p.size,p.color);}
    // HUD-less level callout when playing, and cinematic vignette handled in CSS.
    if(mode==='playing'&&player.x<210){ctx.fillStyle='#fff1ce';ctx.font='bold 8px monospace';ctx.textAlign='center';ctx.fillText('PUNCH IN. CLEAN UP.',W/2,ground+42);}
    ctx.restore();
  }
  function frame(now){const dt=Math.min((now-last)/1000||0,.033);last=now;update(dt);draw();requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
  window.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(k))e.preventDefault();if(!keys.has(k))pressed.add(k);keys.add(k);if(k==='Escape'||k==='p'){if(mode==='playing'||mode==='paused')pauseGame();}});
  window.addEventListener('keyup',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;keys.delete(k);});
  window.addEventListener('blur',()=>{keys.clear();touch.clear();if(mode==='playing')pauseGame();});
  document.querySelectorAll('.touch-controls button').forEach(button=>{
    const action=button.dataset.action;
    const down=e=>{e.preventDefault();button.classList.add('pressed');touch.add(action==='punch'?'punch':action==='kick'?'kick':action==='special'?'special':action);try{button.setPointerCapture(e.pointerId);}catch(_){}};
    const up=e=>{e.preventDefault();button.classList.remove('pressed');touch.delete(action==='punch'?'punch':action==='kick'?'kick':action==='special'?'special':action);};
    button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
  });
  $('start-button').addEventListener('click',startGame);$('resume-button').addEventListener('click',pauseGame);$('pause-button').addEventListener('click',pauseGame);$('restart-button').addEventListener('click',startGame);ui.continue.addEventListener('click',startGame);
  resetMission();updateHUD();
})();
