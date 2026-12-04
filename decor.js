/* Steam Tiny Pasture PC build 23156502; shop and plant facts transcribed from exported scene data.
 * Objects and landscapes are original tabletop illustrations. */
(function (root) {
  'use strict';
  const pieces = [
    [1, "旧树干", 100, 100],
    [0, "信箱", 200, 1000],
    [2, "红心果苗", 500, 3000],
    [3, "告示板", 200, 8000],
    [9, "啤酒花架", 500, 20000],
    [4, "黄浆花丛", 500, 45000],
    [5, "长椅", 300, 100000],
    [7, "木栅栏", 500, 180000],
    [8, "吊钟花苗", 500, 300000],
    [6, "樱花树", 1000, 1000000],
    [10, "盆栽草莓", 500, 2000000],
    [11, "金橡树", 1000, 3000000],
    [12, "蘑菇篮", 1000, 3000000],
    [13, "栅栏", 1000, 3000000],
    [14, "铁路灯", 1000, 3000000],
    [15, "南瓜堆", 1000, 3000000],
    [16, "稻草人", 1000, 3000000],
    [17, "老木桩", 1000, 3000000],
    [18, "白桦树", 1000, 3000000],
    [19, "桂花树", 1000, 4000000],
    [20, "月饼礼盒", 1000, 4000000],
    [21, "花灯架", 1000, 4000000],
    [22, "月下灯", 1000, 4000000],
    [23, "雕花桌案", 1000, 4000000],
    [24, "小灯笼", 1000, 4000000],
    [25, "秋金菊", 1000, 4000000],
    [26, "金桂酒", 1000, 4000000],
    [27, "糖果罐", 2000, 6000000],
    [28, "蓝焰木", 2000, 6000000],
    [29, "幽灵帽", 2000, 6000000],
    [30, "邪恶南瓜", 2000, 6000000],
    [31, "小墓碑", 2000, 6000000],
    [32, "暗黑栅栏", 2000, 6000000],
    [33, "蜡烛桩", 2000, 6000000],
    [34, "糖果堆", 2000, 6000000],
    [35, "圣诞树", 2000, 8000000],
    [36, "紫色礼物盒", 2000, 8000000],
    [37, "礼物堆", 2000, 8000000],
    [38, "圣诞袜", 2000, 8000000],
    [39, "装满礼物的雪橇", 2000, 8000000],
    [40, "圣诞水晶球", 2000, 8000000],
    [41, "圣诞雪人", 2000, 8000000],
    [42, "冬季常青树", 2000, 8000000],
    [43, "小茶炉", 2000, 8000000],
    [44, "柿柿树", 2000, 8000000],
    [45, "小雪铲", 2000, 8000000],
    [46, "路牌", 2000, 8000000],
    [47, "迎春花", 2000, 8800000],
    [48, "桔子树", 2000, 8800000],
    [49, "红灯笼", 2000, 8800000],
    [50, "鞭炮", 2000, 8800000],
    [51, "红果树", 2000, 8800000],
    [52, "招财猫", 2000, 8800000],
    [53, "中国结", 2000, 8800000],
    [54, "庭院大门", 2000, 8800000],
    [55, "小推车", 2000, 10000000],
    [56, "水井", 2000, 10000000],
    [57, "风车", 2000, 10000000],
    [58, "树屋", 2000, 10000000],
  ].map(([id,name,price,earned])=>({id,name,price,earned}));
  const backgrounds = [
    [0, "白云清风", 0],
    [1, "山谷 - 晨", 3000],
    [2, "山谷 - 昏", 12000],
    [3, "森林 - 昼", 100000],
    [4, "森林 - 夜", 640000],
    [8, "落叶金枫", 640000],
    [9, "冬日雪景", 800000],
    [10, "新春之夜", 1000000],
    [5, "繁星", 1],
  ].map(([id,name,price])=>({id,name,price,layer:id===5?-1:0}));
  const crops = {
    2: {food:'heartFruit', seconds:300, quantity:3, sprite:59, width:32},
    8: {food:'bellFruit', seconds:300, quantity:3, sprite:62, width:37},
    9: {food:'aleFlower', seconds:300, quantity:3, sprite:65, width:25},
    10: {food:'strawberry', seconds:480, quantity:7, sprite:68, width:52}
  };
  const byId = new Map(pieces.map(p=>[p.id,p]));
  const backById = new Map(backgrounds.map(b=>[b.id,b]));
  const coin = value=>Number.isFinite(value) ? Math.max(0,value) : 0;
  const stage = item=>crops[item.id] ? Math.min(3, Math.floor(item.elapsedMs/(crops[item.id].seconds*1000))) : 0;
  const clampX = x=>Math.min(940, Math.max(70, Math.round(x/10)*10));
  function attach(state,saved=state.decor) {
    const owned=[...new Set([0,...(Array.isArray(saved?.owned)?saved.owned:[])])].filter(k=>backById.has(k));
    const layers=new Map();
    for (const id of Array.isArray(saved?.active)?saved.active:[0]) {
      if (owned.includes(id)) layers.set(backById.get(id).layer,id);
    }
    const placed=[]; let next=1;
    for (const item of Array.isArray(saved?.placed)?saved.placed:[]) {
      if (!item || !byId.has(item.id) || !Number.isFinite(item.x)) continue;
      const configured=crops[item.id];
      const uid=Number.isSafeInteger(item.uid)&&item.uid>=next ? item.uid : next;
      placed.push({id:item.id,uid,x:clampX(item.x),flip:item.flip===true,
        elapsedMs:configured ? Math.min(coin(item.elapsedMs),configured.seconds*3000) : 0});
      next=uid+1;
    }
    state.decor={owned,active:[...layers.values()],placed,next:Math.max(next,Math.floor(coin(saved?.next)))};
    return state.decor;
  }
  const current = s=>s.decor || attach(s);
  function switchWarehouseLayout(state,room) {
    if (!room || typeof room!=='object') return false;
    const outgoing=current(state);
    const incoming=room.layout;
    room.layout={active:outgoing.active,placed:outgoing.placed,next:outgoing.next};
    // Purchased backgrounds belong to the player. Each room keeps its chosen layers and plants.
    attach(state,{owned:outgoing.owned,active:incoming?.active,placed:incoming?.placed,next:incoming?.next});
    return true;
  }
  function advance(state,ms) {
    if (!Number.isFinite(ms)||ms<=0) return;
    for (const item of current(state).placed) {
      const plant=crops[item.id];
      if (plant) item.elapsedMs=Math.min(plant.seconds*3000,item.elapsedMs+ms);
    }
  }
  function canPlace(state,id,x,ignoreUid) {
    if (!byId.has(id)||!Number.isFinite(x)||x<70||x>940) return false;
    const crop=crops[id]; if (!crop) return true;
    return !current(state).placed.some(other=>other.uid!==ignoreUid && crops[other.id] &&
      Math.abs(clampX(x)-other.x)<(crop.width+crops[other.id].width)/2);
  }
  function place(state,id,x,flip=false,uid=null) {
    if (!canPlace(state,id,x,uid)) return false;
    const d=current(state);
    if (uid!==null) {
      const item=d.placed.find(v=>v.uid===uid&&v.id===id);
      if (!item) return false;
      item.x=clampX(x); item.flip=!!flip; item.elapsedMs=0; return true;
    }
    const spec=byId.get(id);
    if (coin(state.stats?.earned)<spec.earned || coin(state.wallet)<spec.price) return false;
    state.wallet-=spec.price;
    d.placed.push({uid:d.next++,id,x:clampX(x),flip:!!flip,elapsedMs:0});
    return true;
  }
  function remove(state,uid) {
    const placed=current(state).placed; const pos=placed.findIndex(p=>p.uid===uid);
    if (pos<0) return false; placed.splice(pos,1); return true;
  }
  function harvest(state,uid) {
    const item=current(state).placed.find(p=>p.uid===uid);
    if (!item||!crops[item.id]||stage(item)<3) return null;
    const {food,quantity}=crops[item.id]; item.elapsedMs=0;
    return {food,quantity};
  }
  function selectBackground(state,id) {
    const item=backById.get(id); if (!item) return false;
    const d=current(state);
    if (!d.owned.includes(id)) {
      if (coin(state.wallet)<item.price) return false;
      state.wallet-=item.price; d.owned.push(id); return true;
    }
    const active=d.active.includes(id);
    d.active=d.active.filter(other=>backById.get(other).layer!==item.layer);
    if (!active) d.active.push(id);
    return true;
  }
  function mount({state,commit,closeLedger,onFruit}) {
    const field=document.getElementById('pasture');
    const soil=field.querySelector('.ground');
    const make=(name,cls,text)=>{const node=document.createElement(name);node.className=cls;if(text!=null)node.textContent=text;return node;};
    if (!document.getElementById('decor-css')) {
      const css=make('style','');
      css.id='decor-css';
      css.textContent=`
      .decor-horizon{position:absolute;inset:0;pointer-events:none;overflow:hidden}
      .decor-bg{position:absolute;left:1%;right:1%;height:calc(var(--land-h)*.72);bottom:calc(var(--feet) + 5px);background:url("assets/decor-landscapes.png") no-repeat;background-size:100% 1100%}
      .decor-scene{position:absolute;inset:0;z-index:2;pointer-events:none}
      .decor-piece{position:absolute;bottom:calc(var(--feet) - 6px);transform:translateX(-50%);width:90px;height:90px;border:0;background:transparent;padding:0;pointer-events:none}
      .decor-piece.crop-ready,.decor-piece.editing{pointer-events:auto;cursor:pointer}
      .decor-tile{width:100%;height:100%;display:block;background:url("assets/decor-objects.png") no-repeat;background-size:800% 900%}
      .decor-piece.crop-ready:after{content:'✦';position:absolute;top:6px;right:19px;color:#957648;font-size:15px;text-shadow:0 1px 2px #f5ecda}
      .decor-piece.editing:hover{filter:drop-shadow(0 0 2px #f5e6af)}
      .decor-scene.edit-mode{z-index:5}
      .decor-area{z-index:10;position:absolute;left:0;right:0;bottom:0;height:calc(var(--land-h) + 20px);background:transparent;cursor:crosshair;touch-action:none;padding:0;border:0}
      .decor-area .decor-piece{opacity:.72;bottom:calc(var(--feet) - 6px);pointer-events:none}
      .decor-area.invalid .decor-piece{filter:grayscale(.9) sepia(.6);opacity:.42}
      .decor-tools{position:absolute;z-index:11;right:2%;bottom:calc(var(--feet) + 86px);display:flex;gap:4px}
      .decor-tools button,.decor-switch button{border:1px solid #baa98f;border-radius:3px;padding:3px 8px;background:#ece2cd;font-size:11px;}
      .decor-switch{display:flex;gap:5px;margin:0 0 6px}.decor-switch [aria-pressed=true]{background:#c4c8b5}
      .decor-swatch{display:block;width:48px;height:44px;margin:auto}.decor-swatch .decor-tile{transform:scale(1.03)}
      .decor-thumb{display:block;width:74px;height:38px;margin:3px auto;background:url("assets/decor-landscapes.png") no-repeat;background-size:100% 1100%}
      .decor-grid .species-card{min-height:75px}.decor-grid .species-card:disabled{color:#797564;opacity:.75}
      `;
      document.head.append(css);
    }
    const horizon=make('div','decor-horizon'), objects=make('div','decor-scene');
    field.insertBefore(horizon,soil); soil.after(objects);
    const tools=make('div','decor-tools'); field.append(tools);
    tools.hidden=true;
    let mode=null, cursor=null, ghost=null, signature='', bgKey='', tab='pieces';
    function button(label,job) {const b=make('button','',label);b.type='button';b.onclick=job;return b;}
    function tile(index) {
      const node=make('span','decor-tile');
      node.style.backgroundPosition=(index%8/7*100)+'% '+(Math.floor(index/8)/8*100)+'%';
      return node;
    }
    function picture(id,step=3) {return tile(crops[id]&&step<3 ? crops[id].sprite+step : id);}
    function cancel(resetPlant=true) {
      if (mode?.uid!=null) {
        const old=current(state).placed.find(v=>v.uid===mode.uid);
        if (resetPlant && old?.elapsedMs) {old.elapsedMs=0;commit?.();}
      }
      mode=null;cursor?.remove();cursor=null;ghost=null;
      tools.replaceChildren();tools.hidden=true;signature='';refresh();
    }
    function setTools(edit) {
      tools.hidden=false;
      const children=[];
      if(!edit)children.push(button('翻面',()=>{mode.flip=!mode.flip;ghost.firstChild.style.transform=mode.flip?'scaleX(-1)':'';}));
      children.push(button('取消',cancel));tools.replaceChildren(...children);
    }
    function startPlace(id,original=null) {
      cancel();closeLedger?.();
      mode={type:'place',id,uid:original?.uid??null,flip:original?.flip??false,x:original?.x??450};
      cursor=make('button','decor-area');
      cursor.type='button';cursor.setAttribute('aria-label','选择位置，点击摆放；右键取消');
      ghost=make('span','decor-piece');ghost.append(picture(id,0));ghost.style.left=mode.x/10+'%';
      ghost.firstChild.style.transform=mode.flip?'scaleX(-1)':'';
      cursor.append(ghost);field.append(cursor);cursor.focus({preventScroll:true});
      function point(event) {
        const bounds=field.getBoundingClientRect();
        mode.x=Math.round(((event.clientX-bounds.left)/bounds.width)*100)*10;
        ghost.style.left=mode.x/10+'%';
        cursor.classList.toggle('invalid',!canPlace(state,id,mode.x,mode.uid));
      }
      cursor.onpointermove=point;
      cursor.onclick=e=>{
        if (e.detail) point(e);
        if (place(state,id,mode.x,mode.flip,mode.uid)) {cancel(false);commit?.();}
      };
      cursor.onkeydown=e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();mode.x=clampX(mode.x+(e.key==='ArrowLeft'?-10:10));ghost.style.left=mode.x/10+'%';
        }
      };
      cursor.oncontextmenu=e=>{e.preventDefault();cancel();};
      setTools(false);refresh();
    }
    function startEdit(type) {cancel();mode={type};closeLedger?.();setTools(true);refresh();}
    function refresh() {
      const d=current(state);
      const b=d.active.slice().sort((a,b)=>backById.get(a).layer-backById.get(b).layer).join(',');
      if (b!==bgKey) {
        bgKey=b;horizon.replaceChildren();
        for (const key of b ? b.split(',') : []) {
          const id=Number(key),layer=make('span','decor-bg');
          layer.style.backgroundPosition='center '+(id*10)+'%';
          horizon.append(layer);
        }
      }
      const edit=mode?.type==='move'||mode?.type==='delete';
      const key=(mode?.type||'')+'|'+(mode?.uid||'')+'|'+d.placed.map(p=>[p.uid,p.id,p.x,p.flip,stage(p)].join(':')).join(',');
      if (signature===key) return;
      signature=key;objects.replaceChildren();objects.classList.toggle('edit-mode',edit);
      for(const item of d.placed) {
        if(mode?.uid===item.uid)continue;
        const ready=!!crops[item.id]&&stage(item)===3;
        const obj=make(edit||ready?'button':'span','decor-piece');
        obj.classList.toggle('crop-ready',ready);obj.classList.toggle('editing',edit);
        obj.style.left=item.x/10+'%';
        const img=picture(item.id,stage(item));img.style.transform=item.flip?'scaleX(-1)':'';obj.append(img);
        if(edit||ready) {
          obj.type='button';
          const label=(edit?(mode.type==='move'?'移动':'移除'):'收获')+byId.get(item.id).name;
          obj.title=label;obj.setAttribute('aria-label',label);
          obj.onclick=()=>{
            if(mode?.type==='move'){ startPlace(item.id,item); return; }
            if(mode?.type==='delete'){remove(state,item.uid); cancel();}
            else {
              const yieldInfo=harvest(state,item.uid);
              if (yieldInfo && onFruit) onFruit(yieldInfo.food,yieldInfo.quantity,item.x/1000);
              else if (yieldInfo) {state.food??={};state.food[yieldInfo.food]=coin(state.food[yieldInfo.food])+yieldInfo.quantity;}
            }
            refresh();commit?.();
          };
        }
        objects.append(obj);
      }
    }
    function render(panel) {
      const d=current(state);const toolbar=make('div','decor-switch');
      for(const [id,title] of [['pieces','摆件'],['backgrounds','背景']]){
        const b=button(title,()=>{tab=id;panel.replaceChildren();render(panel);});b.setAttribute('aria-pressed',String(tab===id));toolbar.append(b);
      }
      if (tab==='pieces' && d.placed.length) toolbar.append(button('移位',()=>startEdit('move')),button('移除',()=>startEdit('delete')));
      const grid=make('div','species-grid decor-grid');
      for(const item of tab==='pieces'?pieces:backgrounds) {
        const obj=tab==='pieces';const owned=d.owned.includes(item.id);const active=d.active.includes(item.id);
        const locked=obj&&coin(state.stats?.earned)<item.earned;
        const b=button('',()=>{
          if(obj){startPlace(item.id);return;}
          if(selectBackground(state,item.id)){refresh();commit?.();panel.replaceChildren();render(panel);}
        });b.className='species-card';b.disabled=locked||((obj||!owned)&&coin(state.wallet)<item.price);
        const sample=make('span',obj?'decor-swatch':'decor-thumb');
        if(obj)sample.append(picture(item.id));else sample.style.backgroundPosition='center '+(item.id*10)+'%';
        const text=locked?'累计 '+item.earned.toLocaleString('zh-CN'):(!obj&&owned?(active?'已使用':'使用'):(item.price+' 金币'));
        b.title=item.name+' · '+text;b.append(sample,make('strong','',item.name),make('small','',text));grid.append(b);
      }
      panel.append(toolbar,grid);
    }
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode)cancel();});
    refresh();
    return {refresh,render,stopPlace:cancel};
  }
  const api={pieces,backgrounds,crops,attach,advance,canPlace,place,remove,harvest,selectBackground,switchWarehouseLayout,mount};
  if(typeof module==='object'&&module.exports) module.exports=api; else root.PastureDecor=api;
})(globalThis);
