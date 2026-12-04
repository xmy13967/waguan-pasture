'use strict';

function createPastureLedger(state, commit, scene) {
  const panel = document.getElementById('ledger-content');
  const game = window.GardenGame, gear = window.PastureFacilities;
  const balance = window.PastureBalance;
  const land = balance.species.filter(s => s.group !== 'azure-waters');
  const lookup = new Map(land.map(s => [s.id,s]));
  const labels = {beehive:'金钱蜂巢',broom:'魔法扫帚',curtain:'神秘草帘',cuckoo:'布谷屋'};
  const inks = ['普通','浅蓝','金色','赤红','彩虹'];
  let tab='shop', mother='', father='', inherit='random', inheritedName='';
  let shopMode='animals', selection='rabbit', targetTier=3, limit=10, batch=null, replaceRequested=null;

  function tag(name,content,css='') {
    const node=document.createElement(name);
    if (content !== undefined) node.textContent=content;
    if (css) node.className=css;
    return node;
  }
  const fmt = n => Number(n).toLocaleString('zh-CN');
  const speciesName = animal => lookup.get(animal.species)?.name || animal.species;
  function art(id,coat) {
    return id==='rabbit' ? 'assets/rabbit-'+(coat==='spotted'?'spotted':'white')+'.png' : 'assets/animals/'+id+'.png';
  }
  function picture(id,coat,color) {
    const img=tag('img'); img.src=art(id,coat); img.alt=''; img.draggable=false;
    if(color!=null)img.dataset.coatIndex=color;
    return img;
  }
  function action(label,fn,disabled=false,title='') {
    const b=tag('button',label,'ledger-action'); b.disabled=disabled; b.title=title||label;
    b.onclick=()=>{ fn(); commit(); render(); }; return b;
  }
  function line(title,detail,buttons=[]) {
    const row=tag('div',undefined,'ledger-row'); const description=tag('div');
    description.append(tag('strong',title));
    if (detail) description.append(tag('small',detail));
    row.append(description,...buttons); return row;
  }
  function requirement(s) {
    if (!s.unlockKnown || s.price==null) return '待核对';
    const r=s.unlock;
    if (!r || game.unlocked(state,s.id)) return fmt(s.price)+' 金币';
    if (r.type==='raised') return '养大 '+r.count+' 只'+(lookup.get(r.species)?.name||'动物');
    return r.type==='earned' ? '累计收入 '+fmt(r.count) : '清扫 '+fmt(r.count)+' 次';
  }
  function getShop() {
    const grid=tag('div',undefined,'species-grid');
    const modes=tag('div',undefined,'ledger-subnav');
    for(const [key,name] of [['animals','幼崽'],['food','饲料'],['medicine','药品']]) {
      const b=action(name,()=>{shopMode=key;},Boolean(batch));b.setAttribute('aria-pressed',String(key===shopMode));modes.append(b);
    }
    panel.append(modes);
    if(shopMode==='food'){getFoods();return;}
    if(shopMode==='medicine'){
      const raised=Object.values(state.stats.raised).reduce((n,x)=>n+x,0);
      for(const [index,dose] of game.medicine.entries()){
        const unlocked=raised>=dose.unlockRaised;
        panel.append(line('药水 · 健康 +'+dose.heal,unlocked?'':'养大 '+dose.unlockRaised+' 只解锁',
          [action(dose.price+' 金币',()=>scene.medicate(index),!unlocked||state.wallet<dose.price)]));
      }
      return;
    }
    const drawn=state.pendingDraw;
    if (drawn) {
      const row=line(speciesName(drawn),inks[drawn.tier-1]+' · '+Math.round(drawn.rate)+' 金币/分',
        [action('收下',()=>game.accept(state),!!batch||state.rabbits.length>=state.slots),
        action('放弃',()=>guardReplace(()=>game.discard(state)),!!batch)]);
      row.prepend(picture(drawn.species,drawn.coat,drawn.colorIndex)); panel.append(row);
    }
    if(replaceRequested) {
      const high=state.pendingDraw?.tier>=4;
      panel.append(line(high?'放弃当前高星幼崽？':'放弃这只幼崽？','',[
        action('保留',()=>{replaceRequested=null;}),
        action('放弃并继续',()=>{const fn=replaceRequested;replaceRequested=null;fn();})]));
      return;
    }
    const selected=lookup.get(selection);
    const params=tag('div',undefined,'batch-controls');
    const rank=tag('select');rank.setAttribute('aria-label','目标品质');
    for(const n of [3,4,5]) {const o=tag('option',n+' 星及以上');o.value=n;rank.append(o);}
    rank.value=targetTier;rank.disabled=!!batch;rank.onchange=()=>{targetTier=Number(rank.value);};
    const max=tag('select');max.setAttribute('aria-label','购买次数');
    for(const [n,v] of [[10,'最多 10 抽'],[0,'不限次数']]){const o=tag('option',v);o.value=n;max.append(o);}
    max.value=limit;max.disabled=!!batch;max.onchange=()=>{limit=Number(max.value);render();};
    const unavailable=state.rabbits.length>=state.slots||state.wallet<selected.price||!game.unlocked(state,selection);
    const cannotStartBatch=unavailable || (limit===10 && state.wallet<10*selected.price);
    params.append(action('购买'+selected.name,()=>guardReplace(()=>game.draw(state,selection)),!!batch||unavailable),
      rank,max,action(batch?'停止 · '+batch.count:'连续购买',()=>batch?stopBatch(true):guardReplace(startBatch),!batch&&cannotStartBatch));
    panel.append(params);
    for (const s of land) {
      const open=game.unlocked(state,s.id) && s.price!=null;
      const button=action('',()=>{selection=s.id;},!!batch||!open,
        s.name+' · '+requirement(s));
      button.className='species-card';
      button.setAttribute('aria-pressed',String(selection===s.id));
      button.append(picture(s.id),tag('strong',s.name),tag('small',requirement(s)));
      grid.append(button);
    }
    panel.append(grid);
  }
  function guardReplace(fn) {
    if(state.pendingDraw && (state.pendingDraw.tier>=4 || state.confirmRelease)) replaceRequested=fn; else fn();
  }
  function stopBatch(manual=false) {
    if(!batch)return;
    clearTimeout(batch.timer);
    game.finishDraw(state,manual);
    batch=null;
  }
  function startBatch() {
    stopBatch();
    const price=lookup.get(selection).price;
    if(state.wallet < price*(limit===10?10:1)) return;
    game.startDraw(state);
    batch={count:0,timer:null};
    function next() {
      const fresh=game.draw(state,selection,{continuation:true});
      if(!fresh){stopBatch();commit();render();return;}
      batch.count++;
      if(fresh.tier>=targetTier || (limit&&batch.count>=limit) || state.wallet<price) stopBatch();
      else batch.timer=setTimeout(next,500);
      commit();render();
    }
    next();
  }
  document.addEventListener('pointerdown',event=>{
    if(!batch || (event.button!==0 && event.button!==2)) return;
    stopBatch(true);commit();render();
  },true);
  function getFoods() {
    const table=gear.foods || {};
    const total=Object.values(state.stats.raised).reduce((n,x)=>n+x,0);
    for(const [id,item] of Object.entries(table)) {
      if(!item.price) continue;
      const allowed=total>=(item.unlockRaised??item.unlock??item.unlockCount??0);
      panel.append(line(item.name,'饱腹 +'+(item.fullness??item.value)+' · '+fmt(item.price)+' 金币',
        [action('投放',()=>{state.selectedFood=id;scene.scatter();},!allowed||state.wallet<item.price)]));
    }
  }
  function chooser(list,selected,onChange,empty,display,disabled) {
    const select=tag('select'); select.setAttribute('aria-label',empty);
    const placeholder=tag('option',empty); placeholder.value=''; select.append(placeholder);
    for(const a of list){ const o=tag('option',display(a)); o.value=a.id; o.disabled=Boolean(disabled?.(a)); select.append(o); }
    select.value=selected; select.onchange=()=>{onChange(select.value);render();}; return select;
  }
  function getBreeding() {
    const cd=Math.ceil((state.facilities.curtain.remainingMs||0)/1000);
    const animals=state.rabbits;
    const parent=animals.find(a=>a.id===mother),other=animals.find(a=>a.id===father);
    if(!parent)mother='';
    if(!other)father='';
    const name=a=>(a.locked?'🔒 ':'')+(a.name||speciesName(a))+' · '+(a.adult?a.rate+'/分':'幼崽')+' · '+a.id;
    const unavailable=(a,own,opposite)=>!a.adult || Boolean(own&&own!==a) || Boolean(opposite&&(opposite===a||opposite.species!==a.species));
    const parents=tag('div',undefined,'breeding-pair');
    parents.append(chooser(animals,mother,id=>{mother=id;},'亲本一',name,a=>unavailable(a,parent,other)),
      chooser(animals,father,id=>{father=id;},'亲本二',name,a=>unavailable(a,other,parent)));
    const coat=tag('select'); coat.setAttribute('aria-label','幼崽花色');
    for(const [value,name] of [['random','随机花色'],['mother','继承亲本一'],['father','继承亲本二']]){
      const opt=tag('option',name); opt.value=value; coat.append(opt); }
    coat.value=inherit; coat.onchange=()=>{inherit=coat.value;}; parents.append(coat);
    const nameBy=chooser([{id:'mother',name:'继承名一'},{id:'father',name:'继承名二'}],inheritedName,
      value=>{inheritedName=value;},'默认名字',v=>v.name);
    parents.append(nameBy);
    const breed=()=>{const a=state.rabbits.find(x=>x.id===mother),b=state.rabbits.find(x=>x.id===father);
      if(a&&b&&game.breed(state,a.id,b.id,inherit==='mother'?a.id:inherit==='father'?b.id:undefined,
        inheritedName==='mother'?a.id:inheritedName==='father'?b.id:undefined)){mother='';father='';}};
    panel.append(line('神秘草帘','繁育后，两只亲本离场，幼崽留在牧场。'),parents,
      action(cd?'冷却 '+cd+' 秒':'配对繁育',breed,!parent||!father||!gear.readyToBreed(state)));
  }
  function getFacilities() {
    for (const [key,name] of Object.entries(labels)) {
      const price=gear.nextPrice(state,key);
      const facility=state.facilities[key];
      const controls=[];
      if(facility.level){
        controls.push(action('摆放',()=>scene.place(key)));
        if(facility.position!=null) controls.push(action('收起',()=>gear.setPosition(state,key,null)));
      }
      controls.push(action(price?fmt(price)+' 金币':'已满级',()=>{
        const first=!facility.level;
        if(gear.upgrade(state,key)&&first)scene.place(key);
      },!price||state.wallet<price));
      const row=line(name,'Lv.'+facility.level,controls);
      const img=tag('img');img.src='assets/facilities/'+key+'.png';img.alt='';row.prepend(img);panel.append(row);
    }
    const cost=balance.warehousePrices[state.warehouses.length];
    panel.append(line('牧场仓库','已开 '+state.warehouses.length+' 间',[action(cost?fmt(cost)+' 金币':'已满级',
      ()=>gear.buyWarehouse(state),!cost||state.wallet<cost)]));
  }
  const manager=window.PastureManagement.create({state,panel,tag,line,action,picture,lookup,inks,getBreeding,commit,render:()=>render()});
  function render(keepPosition=true) {
    if(keepPosition && document.activeElement?.dataset.petRename)return;
    const scroll=keepPosition?panel.scrollTop:0;
    panel.replaceChildren();
    const tabs=document.querySelectorAll('#ledger-tabs button');
    for (const b of tabs) b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
    ({shop:getShop,animals:manager.animals,facilities:getFacilities,book:manager.book,decor:()=>scene.decor.render(panel)})[tab]();
    panel.scrollTop=scroll;
  }
  for (const b of document.querySelectorAll('#ledger-tabs button')) b.onclick=()=>{tab=b.dataset.tab;render(false);};
  return {render,art,open:()=>render(false),inspect:id=>{tab='animals';manager.openAnimal?.(id);render(false);},
    close:()=>{if(batch){stopBatch(true);commit();}replaceRequested=null;}};
}
