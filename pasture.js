'use strict';

(async function startPasture() {
  const el = id => document.getElementById(id);
  const desktop = window.desktop;
  const game = window.GardenGame;
  const key = 'waguan-rabbit-pasture-v1';
  const actors = new Map();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const speciesMap = new Map(window.PastureBalance.species.map(s=>[s.id,s]));
  const animalName = a => speciesMap.get(a.species)?.name || '动物';
  let ledger;
  let following = null;
  let held = null;
  let placing = null;
  let scatteredAt = null;
  let scatterInterval;
  let medicineInHand = null;
  let mealViewKey = '';
  const feedingActors=new Set();
  let decoration;
  let muted = false;
  let state;
  let audio;
  let lastTick = performance.now();
  let lastSaved = 0;
  let noticeTimer;
  let saveFailed = false;
  const pileNodes = new Map();
  const coinNodes = new Map();
  let coinPointer = null;
  let sweeping = null;
  document.body.classList.toggle('desktop', Boolean(desktop));

  function notify(message, duration = 2900) {
    clearTimeout(noticeTimer);
    el('notice').textContent = message;
    el('notice').hidden = false;
    noticeTimer = setTimeout(() => { el('notice').hidden = true; }, duration);
  }

  function save() {
    try {
      if (desktop) {
        if (desktop.saveState(state) === false) throw new Error('save');
      } else localStorage.setItem(key, JSON.stringify(state));
      lastSaved = performance.now();
      saveFailed = false;
    } catch {
      if (!saveFailed) notify('这次进度未能保存，请检查磁盘是否可写。', 6000);
      saveFailed = true;
    }
  }

  function chime(frequencies) {
    if (muted) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
      frequencies.forEach((freq, i) => {
        const t = audio.currentTime + .09 * i;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(.0001, t);
        gain.gain.exponentialRampToValueAtTime(.045, t + .016);
        gain.gain.exponentialRampToValueAtTime(.0001, t + .28);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + .29);
      });
    } catch { /* Sound is optional on machines without an audio output. */ }
  }

  function showSound(value) {
    muted = Boolean(value);
    const label = muted ? '打开声音' : '关闭声音';
    el('sound').setAttribute('aria-pressed', String(muted));
    el('sound').setAttribute('aria-label', label);
    el('sound').title = label;
    el('sound').textContent = label;
  }

  function card(open, focus = false) {
    if(open){stopScatter();stopMedicine();}
    el('adoption').hidden = !open;
    if(!open && ledger) ledger.close();
    el('open-card').setAttribute('aria-expanded', String(open));
    if (open) {
      settings(false);
      el('guide').hidden = true;
      ledger.open();
      if (focus) document.querySelector('#ledger-tabs [aria-pressed="true"]').focus();
    }
  }

  function settings(open) {
    if(open){stopScatter();stopMedicine();}
    el('settings').hidden = !open;
    el('menu').setAttribute('aria-expanded', String(open));
    if (open) { card(false); el('guide').hidden = true; el('sound').focus(); }
  }

  function stopSweep() {
    if (sweeping) clearInterval(sweeping.timer);
    sweeping = null;
  }

  function strikePile(id) {
    const result = window.PastureFacilities.hitPile(state,id);
    if (!result || result === 'cleared') stopSweep();
    if (!result) return;
    renderPiles();
    if (result === 'cleared' && !el('adoption').hidden) ledger.render();
    save();
  }

  function holdSweep(id, immediate) {
    stopSweep();
    sweeping = {id,timer:setInterval(()=>strikePile(id),150)};
    if (immediate) strikePile(id);
  }

  function renderPiles() {
    for (const [id,node] of pileNodes) {
      if (state.piles.some(pile=>pile.id===id)) continue;
      if (sweeping?.id === id) stopSweep();
      node.remove();
      pileNodes.delete(id);
    }
    for (const pile of state.piles) {
      let node = pileNodes.get(pile.id);
      if (!node) {
        node = document.createElement('button');
        node.className = 'clean';
        node.title = '按住清扫';
        node.setAttribute('aria-label','清扫粪便');
        node.append(document.createElement('span'));
        node.onpointerdown = event=>{
          if (event.button!==0) return;
          event.preventDefault();
          holdSweep(pile.id,true);
        };
        node.onpointerenter = event=>{if ((event.buttons&1) && sweeping?.id!==pile.id) holdSweep(pile.id,false);};
        node.onpointerleave = ()=>{if(sweeping?.id===pile.id) stopSweep();};
        node.onclick = event=>{if(event.detail===0) strikePile(pile.id);};
        el('clean-piles').append(node);
        pileNodes.set(pile.id,node);
      }
      node.style.left = pile.x*100+'%';
      node.dataset.hp = pile.hp;
    }
  }

  function renderCoins() {
    const active = new Set(state.coins.map(c=>c.id));
    for (const [id,node] of coinNodes) if (!active.has(id)) {
      node.remove();coinNodes.delete(id);
    }
    const gemColors=['#b8b7ad','#a4b7bc','#abb699','#c7b483','#c39689','#c7a6af','#b0b4bd'];
    for (const coin of state.coins) {
      let node=coinNodes.get(coin.id);
      if (!node) {
        node=document.createElement('button');
        const rank=Math.round(Math.log10(coin.value));
        node.className='loose-coin'+(rank>2?' gem':'');
        node.dataset.rank=rank;
        node.title='收取 '+coin.value+' 金币';
        node.setAttribute('aria-label',node.title);
        node.style.left=coin.x*100+'%';
        if (rank>2) node.style.setProperty('--gem',gemColors[rank-3]);
        node.append(document.createElement('i'));
        node.onpointerenter=node.onclick=()=>pickGroundCoin(coin.id);
        el('collect').append(node);
        coinNodes.set(coin.id,node);
      }
      if (coin.flightMs!==null && !node.dataset.flying) {
        node.dataset.flying='yes';
        const from=node.getBoundingClientRect(),to=el('wallet').getBoundingClientRect();
        const dx=to.left+to.width/2-from.left-from.width/2,dy=to.top+to.height/2-from.top-from.height/2;
        node.animate([{translate:'0 0'},{translate:dx+'px '+dy+'px',opacity:.1}],{duration:coin.flightMs,fill:'forwards',easing:'ease-in'});
      }
    }
  }
  function pickGroundCoin(id) {
    if (!game.pickCoin(state,id)) return;
    renderCoins();save();chime([659]);
  }
  function scanGroundCoins() {
    if (!coinPointer || document.hidden || !state.coins.length || !el('adoption').hidden || !el('settings').hidden || !el('guide').hidden) return;
    const bounds=el('pasture').getBoundingClientRect();
    const scale=bounds.width/(state.worldWidth || bounds.width);
    let found=false;
    for (const coin of state.coins) {
      if (coin.flightMs!==null) continue;
      const rect=coinNodes.get(coin.id)?.getBoundingClientRect();
      if (!rect) continue;
      const dx=coinPointer.x-rect.left-rect.width/2;
      const dy=coinPointer.y-rect.top-rect.height/2;
      const radius=game.coinRadius(coin.value)*scale;
      // Round ends of the vertical 100-unit collision segment.
      const outsideY=Math.max(0,Math.abs(dy)-50*scale);
      if (dx*dx+outsideY*outsideY<=radius*radius && game.pickCoin(state,coin.id)) found=true;
    }
    if(found){renderCoins();save();chime([659]);}
  }
  function renderHud() {
    const drops=el('pet-drops');
    drops.textContent='抚摸掉币 · '+(state.petDrops?'开':'关');
    drops.setAttribute('aria-pressed',String(state.petDrops));
    const release=el('confirm-release');
    release.textContent='放弃幼崽时确认 · '+(state.confirmRelease?'开':'关');
    release.setAttribute('aria-pressed',String(state.confirmRelease));
    const count = state.rabbits.length;
    el('wallet').textContent = state.wallet >= 100000 ? Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1}).format(state.wallet) : String(state.wallet);
    el('wallet').parentElement.title = '钱包 · '+state.wallet+' 金币';
    renderCoins();
    el('feed').disabled = count === 0;
    const food=window.PastureFacilities.foods?.[state.selectedFood||'carrot'];
    if(food) {
      const label=food.name+' · '+food.price+' 金币';
      el('feed').title=label;el('feed').setAttribute('aria-label',label);
      el('feed').querySelector('.object-label').textContent=label;
    }
    renderPiles();
    el('open-card').classList.toggle('first-shop',count===0);
    for (const [key,facility] of Object.entries(state.facilities)) {
      let img=document.getElementById('prop-'+key);
      if(!facility.level || facility.position==null){if(img)img.remove();continue;}
      if(!img){
        img=document.createElement('img');img.id='prop-'+key;img.alt='';img.src='assets/facilities/'+key+'.png';
        el('facility-props').append(img);
      }
      img.style.left=(facility.position*100)+'%';
    }
    decoration?.refresh();
  }

  function setPose(actor, pose, duration) {
    actor.pose = pose;
    actor.node.dataset.pose = pose;
    actor.until = performance.now() + duration;
    actor.reaction.textContent = ({sleep:'z z', pet:'♡', stretch:'♡', eating:'· ·'})[pose] || '';
  }

  function setFace(actor, sign) {
    actor.face = sign;
    actor.node.style.setProperty('--face',sign);
  }

  function hopTo(actor, dest, then = 'idle') {
    actor.to = dest;
    actor.afterHop = then;
    setFace(actor, dest >= actor.x ? 1 : -1);
    setPose(actor,'hop',0);
  }

  function pet(actor, event) {
    const wasSleeping = actor.pose === 'sleep';
    if (event.detail) {
      const rect = actor.node.getBoundingClientRect();
      setFace(actor,event.clientX >= rect.left + rect.width / 2 ? 1 : -1);
    }
    setPose(actor,wasSleeping ? 'stretch' : 'pet',wasSleeping ? 1500 : 1150);
    if(state.petDrops!==false) game.pet(state,actor.rabbit.id);
    renderHud();
    updateRabbit(actor);
    save();
    chime(wasSleeping ? [330,392] : [494]);
  }

  function addActor(rabbit, entering = false) {
    const node = document.createElement('button');
    node.className = 'rabbit';
    node.setAttribute('aria-label', '抚摸' + (rabbit.name||animalName(rabbit)));
    const figure = document.createElement('span');
    figure.className = 'figure';
    figure.dataset.color = rabbit.colorIndex;
    const img = document.createElement('img');
    img.src = ledger.art(rabbit.species,rabbit.coat);
    img.alt = '';
    img.draggable = false;
    figure.append(img);
    const reaction = document.createElement('span');
    reaction.className = 'reaction';
    reaction.setAttribute('aria-hidden','true');
    const tip = document.createElement('span');
    tip.className = 'rabbit-tip';
    node.append(figure, reaction, tip);
    el('herd').append(node);
    const x = Number.isFinite(rabbit.x) ? rabbit.x*100 : 16+(actors.size*19+21)%47;
    const actor = {rabbit,node,reaction,tip,x:entering ? Math.max(8,x - 12) : x,to:x,face:1};
    actor.lastPrint = actor.x;
    node.style.left = actor.x + '%';
    actors.set(rabbit.id,actor);
    node.addEventListener('click',event=>{if(event.detail===0 && !applyMedicine(actor))pet(actor,event);});
    node.addEventListener('pointerdown',event=>{
      if(event.button!==0&&event.button!==1)return;
      event.preventDefault();
      if(event.button===0 && applyMedicine(actor))return;
      if(held)return;
      held={actor,button:event.button,x:event.clientX,y:event.clientY,nextReward:performance.now()+500};
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
    node.addEventListener('pointermove',event=>{
      if(held?.actor!==actor||held.button!==0)return;
      const dx=event.clientX-held.x,dy=event.clientY-held.y;
      if(dx*dx+dy*dy<8)return;
      const rect=el('pasture').getBoundingClientRect();
      actor.x=Math.min(95,Math.max(5,(event.clientX-rect.left)/rect.width*100));
      node.style.left=actor.x+'%';node.style.bottom=Math.max(4,rect.bottom-event.clientY-node.offsetHeight*.48)+'px';
    });
    node.addEventListener('pointerup',event=>{
      if(held?.actor!==actor)return;
      const start=held;held=null;node.style.bottom='';
      const dx=event.clientX-start.x,dy=event.clientY-start.y;
      if(dx*dx+dy*dy<8){
        if(start.button===0)pet(actor,event);
        else following=following===actor?null:actor;
      }else setPose(actor,'idle',1200);
    });
    node.addEventListener('lostpointercapture',()=>{if(held?.actor===actor){held=null;node.style.bottom='';}});
    node.oncontextmenu=event=>{
      event.preventDefault();card(true);ledger.inspect(rabbit.id);
    };
    if (entering) hopTo(actor,x); else setPose(actor,'idle',2700);
    updateRabbit(actor);
    return actor;
  }

  function updateRabbit(actor) {
    const rabbit = actor.rabbit;
    actor.node.classList.toggle('adult',rabbit.adult && !rabbit.keepYoung);
    const name=rabbit.name||animalName(rabbit);
    actor.node.setAttribute('aria-label','抚摸'+name);
    actor.tip.textContent = name + ' · ' + rabbit.tier+'★ · '+(rabbit.adult
      ? Math.floor(rabbit.bank)+' 金币 / '+Math.round(rabbit.rate)+' 每分'
      : '成年 '+Math.ceil(game.untilAdult(rabbit)/1000)+' 秒');
    if (rabbit.sick) actor.tip.textContent = name+' · 生病';
    else if (rabbit.hunger<=50) actor.tip.textContent+=' · 饿了';
  }

  function leaveTracks(actor) {
    if (Math.abs(actor.x - actor.lastPrint) < 4) return;
    actor.lastPrint = actor.x;
    if (document.hidden || reducedMotion.matches) return;
    const track = document.createElement('span');
    track.className = 'tracks';
    track.setAttribute('aria-hidden','true');
    track.style.left = (actor.x - actor.face * 2.8) + '%';
    track.style.setProperty('--turn', actor.face === 1 ? '48deg' : '-48deg');
    el('pasture').append(track);
    setTimeout(() => track.remove(), 1750);
  }

  let previousFrame = performance.now();
  function animate(now) {
    const dt = Math.min(75, now-previousFrame);
    previousFrame = now;
    for (const a of actors.values()) {
      if(held?.actor===a&&held.button===0)continue;
      if(feedingActors.has(a.rabbit.id))continue;
      if (a.pose === 'hop') {
        const dist = a.to-a.x;
        const step = dt * a.rabbit.moveSpeed / (10*(state.worldWidth||980));
        if (Math.abs(dist) <= step) {
          a.x = a.to;
          if (a.afterHop === 'eating') setFace(a, a.x<=el('feed').offsetLeft/el('pasture').clientWidth*100?1:-1);
          setPose(a,a.afterHop,a.afterHop === 'eating' ? 2750 : 1550);
        } else a.x += Math.sign(dist)*step;
        a.node.style.left = a.x.toFixed(2) + '%';
        leaveTracks(a);
      } else if (now >= a.until) {
        const action = Math.random();
        if (action < .42) hopTo(a, 18 + Math.random()*45);
        else if (action < .61) setPose(a,'sleep',5500 + Math.random()*4000);
        else setPose(a,action < .78 ? 'sniff' : 'idle',1800 + Math.random()*2800);
      }
    }
    requestAnimationFrame(animate);
  }

  function tick(quiet = false) {
    const now = performance.now();
    const elapsed = now-lastTick;
    lastTick = now;
    const young = state.rabbits.filter(a=>!a.adult);
    const sceneScale=parseFloat(getComputedStyle(el('pasture')).getPropertyValue('--wc-scene'))||1;
    window.PastureFacilities.setWorldWidth(state,el('pasture').clientWidth/(2*sceneScale));
    for(const a of actors.values())a.rabbit.x=a.x/100;
    const before = [state.wallet,state.poops,state.pending,state.rabbits.length].join('/');
    game.advance(state,elapsed);
    window.PastureWorkers.render(state);
    scanGroundCoins();
    renderFeeding();
    if(held?.button===0 && now>=held.nextReward){
      const rolls=1+Math.floor((now-held.nextReward)/500);
      held.nextReward+=rolls*500;
      for(let i=0;i<rolls;i++)game.walkReward(state,held.actor.rabbit.id);
      renderHud();save();
    }
    window.PastureDecor?.advance(state,elapsed);
    decoration?.refresh();
    for (const actor of actors.values()) updateRabbit(actor);
    const grown = young.filter(a=>a.adult);
    if (!quiet && !document.hidden) for(const a of grown) {
      const actor=actors.get(a.id); if(actor) setPose(actor,'stretch',1350);
    }
    if (grown.length || before !== [state.wallet,state.poops,state.pending,state.rabbits.length].join('/')) {
      renderHud();
      if(!el('adoption').hidden) ledger.render();
      save();
    }
    if ((state.rabbits.length || state.decor?.placed?.some(p=>window.PastureDecor?.crops?.[p.id])) && now-lastSaved>=5000) save();
  }

  try {
    const saved = desktop ? await desktop.loadState() : JSON.parse(localStorage.getItem(key) || 'null');
    state = game.restore(saved);
    state.selectedFood=game.foodTable[saved?.selectedFood]?saved.selectedFood:'carrot';
    window.PastureDecor?.attach(state,saved?.decor);
  } catch {
    state = game.newGame();
    window.PastureDecor?.attach(state);
    notify('未读到可用的存档，已打开新牧场。');
  }
  try { showSound(desktop ? await desktop.getMuted() : localStorage.getItem(key+'-muted') === 'true'); }
  catch { showSound(false); }
  lastTick = performance.now();
  function syncHerd() {
    for(const [id,actor] of actors) if(!state.rabbits.some(a=>a.id===id)) {
      if(following===actor) following=null;
      if(held?.actor===actor)held=null;
      actor.node.remove(); actors.delete(id);
    }
    for(const a of state.rabbits) if(!actors.has(a.id)) addActor(a,true);
  }
  const commit=()=>{syncHerd();renderHud();save();};
  const positionLayer=el('placement');
  function finishPlacement(){placing=null;positionLayer.hidden=true;}
  positionLayer.onclick=event=>{
    if (!placing)return;
    const r=el('pasture').getBoundingClientRect();
    window.PastureFacilities.setPosition(state,placing,Math.max(.04,Math.min(.96,(event.clientX-r.left)/r.width)));
    finishPlacement();commit();
  };
  positionLayer.oncontextmenu=event=>{event.preventDefault();finishPlacement();};
  function place(key){card(false);placing=key;positionLayer.hidden=false;positionLayer.focus();}
  decoration=window.PastureDecor?.mount({
    state,commit,closeLedger:()=>card(false),
    onFruit:(id,n,x)=>game.dropFruit(state,id,n,x)
  });
  function stopMedicine(){
    if(medicineInHand===null)return;
    medicineInHand=null;el('pasture').classList.remove('medicating');
    el('notice').hidden=true;
  }
  function selectMedicine(grade){
    card(false);stopScatter();medicineInHand=grade;
    el('pasture').classList.add('medicating');
    notify('点动物用药 · 右键取消');
  }
  function applyMedicine(actor){
    if(medicineInHand===null)return false;
    const grade=medicineInHand;
    stopMedicine();
    if(game.treat(state,actor.rabbit.id,grade)){
      setPose(actor,'pet',1150);updateRabbit(actor);renderHud();save();chime([440,523]);
    } else notify('金币不足');
    return true;
  }
  document.addEventListener('contextmenu',event=>{
    if(medicineInHand===null)return;
    event.preventDefault();event.stopPropagation();stopMedicine();
  },true);
  ledger=createPastureLedger(state,commit,{place,medicate:selectMedicine,decor:decoration,scatter:()=>{card(false);el('scatter-feed').hidden=false;el('scatter-feed').focus();}});
  state.rabbits.forEach(rabbit => addActor(rabbit));
  renderHud();
  card(false);
  window.PastureTutorial.mount(state,save);

  el('open-card').onclick = () => card(el('adoption').hidden,true);
  el('close-card').onclick = () => { card(false); el('open-card').focus(); };
  function renderFeeding(){
    const marks=state.foodLots.map(lot=>[lot.id,lot.x,lot.count].join('/')).join('|');
    if(marks!==mealViewKey){
      mealViewKey=marks;
      const fragments=state.foodLots.map(lot=>{
        const item=document.createElement('i');
        item.className='food-morsel';item.dataset.food=lot.id;
        item.style.left=(lot.x*100)+'%';
        item.title=game.foodTable[lot.id].name;
        return item;
      });
      el('ground-food').replaceChildren(...fragments);
    }
    const previous=new Set(feedingActors);
    feedingActors.clear();
    for(const lot of state.foodLots)for(const claim of lot.claims){
      const actor=actors.get(claim.animal);
      if(!actor || held?.actor===actor)continue;
      previous.delete(claim.animal);feedingActors.add(claim.animal);
      const next=actor.rabbit.x*100;
      if(Math.abs(next-actor.x)>.01)setFace(actor,next>actor.x?1:-1);
      actor.x=next;actor.node.style.left=next+'%';
      const pose=claim.bite>0?'eating':'hop';
      if(actor.pose!==pose)setPose(actor,pose,1000);
    }
    for(const id of previous){
      const actor=actors.get(id);
      if(actor){actor.x=actor.rabbit.x*100;actor.node.style.left=actor.x+'%';setPose(actor,'idle',700);}
    }
  }
  function scatterFood(x){
    tick();
    const foodId=state.selectedFood||'carrot';
    const offset=(5+Math.random()*5)*(Math.random()<.5?-1:1)/(state.worldWidth||980);
    if(!game.buyFood(state,foodId,1,x+offset)){stopScatter();notify('金币不足');return;}
    renderFeeding();
    renderHud();
    save();
    chime([294,349]);
    if (!reducedMotion.matches) {
      el('feed').querySelector('img').animate([{transform:'translateY(0)'},{transform:'translateY(-4px)'},{transform:'translateY(0)'}],{duration:310});
    }
  }
  el('feed').onclick=()=>scatterFood(el('feed').offsetLeft/el('pasture').clientWidth);
  function stopScatter(){
    clearInterval(scatterInterval);scatterInterval=null;scatteredAt=null;
    el('scatter-feed').hidden=true;
  }
  const scatterLayer=el('scatter-feed');
  function scatterPoint(e){
    const rect=el('pasture').getBoundingClientRect(),width=state.worldWidth||980;
    const x=(e.clientX-rect.left)/rect.width;
    return x*width>=30 && x*width<=width-80 ? x : null;
  }
  scatterLayer.onpointermove=e=>{scatteredAt=scatterPoint(e);};
  scatterLayer.onpointerdown=e=>{
    if(e.button!==0)return;
    scatteredAt=scatterPoint(e);
    scatterLayer.setPointerCapture(e.pointerId);
    const drop=()=>{if(scatteredAt!==null)scatterFood(scatteredAt);};
    clearInterval(scatterInterval);drop();
    if(!scatterLayer.hidden)scatterInterval=setInterval(drop,500);
  };
  scatterLayer.onlostpointercapture=scatterLayer.onpointercancel=scatterLayer.onpointerup=()=>clearInterval(scatterInterval);
  scatterLayer.oncontextmenu=e=>{e.preventDefault();stopScatter();};
  scatterLayer.onclick=e=>{if(!e.detail)scatterFood(.5);};
  el('pet-drops').onclick=()=>{state.petDrops=!state.petDrops;renderHud();save();};
  el('confirm-release').onclick=()=>{state.confirmRelease=!state.confirmRelease;renderHud();save();};
  window.addEventListener('pointerup',stopSweep);
  window.addEventListener('pointercancel',stopSweep);
  window.addEventListener('blur',stopSweep);
  document.addEventListener('pointermove',event=>{coinPointer={x:event.clientX,y:event.clientY};scanGroundCoins();});
  document.addEventListener('pointerout',event=>{if(!event.relatedTarget)coinPointer=null;});
  el('sound').onclick = () => {
    showSound(!muted);
    if (desktop) desktop.setMuted(muted);
    else { try { localStorage.setItem(key+'-muted',String(muted)); } catch {} }
    if (!muted) chime([392]);
  };
  el('menu').onclick = () => settings(el('settings').hidden);
  el('help').onclick = () => { settings(false); card(false); el('guide').hidden = false; el('close-help').focus(); };
  el('close-help').onclick = () => { el('guide').hidden = true; el('menu').focus(); };
  el('hide').onclick = () => { settings(false); tick(); save(); desktop?.hidePasture(); };
  el('quit').onclick = () => { tick(true); save(); desktop?.quit(); };
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape') {
      finishPlacement();stopScatter();stopMedicine();decoration?.stopPlace();
      settings(false); card(false); el('guide').hidden = true; el('menu').focus();
    }
  });
  document.addEventListener('pointerdown',event => {
    if (!el('settings').hidden && !event.target.closest('#settings,#menu,#handle')) settings(false);
  });

  let press;
  let dragging = false;
  let suppressClick = false;
  let hoverPoint;
  let ignored;
  function updateHit() {
    if (!desktop || !hoverPoint) return;
    const target = document.elementFromPoint(hoverPoint.x,hoverPoint.y);
    const pass = !dragging && !held && medicineInHand===null && !target?.closest('button:not(:disabled), .paper, .settings, [data-pasture-interactive]');
    if (ignored !== pass) {
      ignored = pass;
      desktop.setIgnoreMouse(pass);
    }
  }
  const handle = el('handle');
  el('pasture').addEventListener('mousemove',event=>{
    if(!following) return;
    const r=el('pasture').getBoundingClientRect();
    const dest=Math.min(79,Math.max(9,(event.clientX-r.left)/r.width*100));
    if(Math.abs(following.x-dest)>2) hopTo(following,dest);
  });
  handle.onpointerdown = event => {
    if (event.button !== 0) return;
    suppressClick = false;
    press = {x:event.screenX, y:event.screenY};
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (!desktop || !press || dragging || Math.hypot(event.screenX-press.x,event.screenY-press.y) < 3) return;
    dragging = true;
    suppressClick = true;
    desktop.dragStart();
  };
  function stopDrag() {
    if (dragging) desktop?.dragEnd();
    dragging = false;
    press = null;
    updateHit();
  }
  handle.onpointerup = stopDrag;
  handle.onpointercancel = stopDrag;
  handle.onlostpointercapture = stopDrag;
  handle.onclick = event => {
    if (!suppressClick || !event.detail) settings(el('settings').hidden);
    suppressClick = false;
  };
  if (desktop) {
    // Windows forwards mousemove while the transparent window ignores clicks.
    document.addEventListener('mousemove',event => {
      hoverPoint = {x:event.clientX,y:event.clientY};
      updateHit();
    });
    window.addEventListener('blur',stopDrag);
    desktop.onMutedChanged(showSound);
    desktop.onShown(() => { tick(true); ignored = undefined; updateHit(); });
  }
  setInterval(() => { tick(); updateHit(); },250);
  window.addEventListener('beforeunload',() => { tick(true); save(); });
  requestAnimationFrame(animate);
})().catch(error => {
  document.getElementById('notice').hidden = false;
  document.getElementById('notice').textContent = '牧场未能打开，请关闭后重新启动。';
  console.error(error);
});
