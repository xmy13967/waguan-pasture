(function(root) {
  'use strict';

  // Verified against the PC edition, Steam build 23156502.
  const catalog = {
    beehive: {
      name: '金钱蜂巢',
      prices: [1000,8000,16000,40000,82000,5000000,8000000,10000000,20000000],
      speed: [10,15,20,25,30,35,40,45,50],
      bees: [1,2,3,4,5,6,6,6,6]
    },
    broom: {
      name: '魔法扫帚',
      prices: [3000,10000,24000,60000,100000,5000000,8000000,10000000,20000000],
      speed: [20,30,40,45,50,55,60,60,60],
      sweepCount: [1,2,3,4,5,6,7,8,9],
      intervalSeconds: [10,10,10,10,10,10,10,10,10]
    },
    curtain: {
      name: '神秘草帘',
      prices: [8000,20000,42000,100000,200000],
      intervalSeconds: [900,600,300,180,60]
    },
    cuckoo: {
      name: '布谷屋',
      prices: [10000,26000,60000,120000,240000,5000000,8000000,10000000,20000000],
      food: ['carrot','cabbage','pawBiscuit','cheese','acorn','cherry','cherry','pudding','pudding'],
      dropCount: [5,5,5,5,5,5,6,7,8],
      intervalSeconds: [300,300,300,240,180,180,180,180,120]
    }
  };
  const warehousePrices = [6000,10000,50000,120000,180000,180000,300000];
  const positions = {beehive:.12,broom:.38,curtain:.73,cuckoo:.9};
  const slotPrices = [0,0,0,0,500,500,1000,3000,5000,8000,12000,12000,30000,60000,60000,100000,
    100000,120000,180000,180000,300000,900000,1500000,3600000,8000000,15000000,32000000,70000000,
    120000000,200000000,500000000,800000000,1500000000,2400000000,4000000000,7200000000];
  const foods = {
    carrot: {name:'胡萝卜',price:5,fullness:5,unlockCount:0},
    cabbage: {name:'卷心菜',price:10,fullness:10,unlockCount:0},
    pawBiscuit: {name:'爪爪饼',price:15,fullness:16,unlockCount:10},
    cheese: {name:'奶酪',price:20,fullness:23,unlockCount:20},
    acorn: {name:'橡子',price:25,fullness:28,unlockCount:30},
    cherry: {name:'樱桃',price:30,fullness:34,unlockCount:40},
    pudding: {name:'布丁',price:35,fullness:38,unlockCount:50},
    apple: {name:'苹果',price:40,fullness:45,unlockCount:60},
    mushroom: {name:'蘑菇',price:45,fullness:52,unlockCount:70},
    cake: {name:'蛋糕',price:50,fullness:60,unlockCount:80},
    heartFruit: {name:'红心果',price:0,fullness:10,harvestOnly:true},
    bellFruit: {name:'蓝铃果',price:0,fullness:10,harvestOnly:true},
    aleFlower: {name:'黄啤花',price:0,fullness:10,harvestOnly:true},
    strawberry: {name:'草莓',price:0,fullness:10,harvestOnly:true}
  };
  const facilityIds = Object.keys(catalog);

  function validInt(value, fallback) {
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  }

  const normalX = (value,fallback) => Number.isFinite(value) ? Math.max(0,Math.min(1,value)) : fallback;
  const timeLeft = value => Number.isFinite(value) && value >= 0 ? value : 0;
  function setWorldWidth(state,width) {
    if (Number.isFinite(width) && width > 0) state.worldWidth = width;
  }
  function addPile(state,x) {
    const id = 'pile-' + state.nextPileId++;
    const pile = {id,x:normalX(x,.5),hp:3};
    state.piles.push(pile);
    state.poops = state.piles.length;
    return pile;
  }
  function hitPile(state,id) {
    const i = state.piles.findIndex(p => p.id === id);
    if (i < 0) return false;
    if (--state.piles[i].hp > 0) return 'hit';
    state.piles.splice(i,1);
    state.poops = state.piles.length;
    if (state.stats) state.stats.cleaned = Math.min(Number.MAX_SAFE_INTEGER,(state.stats.cleaned || 0)+1);
    return 'cleared';
  }
  function restorePiles(state) {
    const wanted = Math.min(128,validInt(state.poops,0));
    state.nextPileId = Math.max(1,validInt(state.nextPileId,1));
    const used = new Set();
    const previous = Array.isArray(state.piles) ? state.piles.slice(0,wanted) : [];
    state.piles = [];
    for (const p of previous) {
      if (!p || typeof p.id !== 'string' || !/^pile-\d{1,12}$/.test(p.id) || used.has(p.id)) continue;
      used.add(p.id);
      state.nextPileId = Math.max(state.nextPileId,Number(p.id.slice(5))+1);
      state.piles.push({id:p.id,x:normalX(p.x,.5),hp:Math.min(3,Math.max(1,validInt(p.hp,3)))});
    }
    while (state.piles.length < wanted) addPile(state,.12 + ((state.nextPileId * .173) % .76));
    state.poops = state.piles.length;
  }
  function resetCrew(id,facility) {
    if (id === 'beehive') {
      facility.flights = [];
      facility.queue = [];
      facility.pollMs = 1000;
      facility.dispatchMs = 0;
    }
    if (id === 'broom') {
      facility.worker = null;
      facility.swept = 0;
      facility.remainingMs = 0;
    }
  }

  function attach(state) {
    if (!state.facilities || typeof state.facilities !== 'object' || Array.isArray(state.facilities)) state.facilities = {};
    for (const id of facilityIds) {
      const saved = state.facilities[id];
      const facility = saved && typeof saved === 'object' ? saved : {};
      facility.level = Math.min(catalog[id].prices.length,validInt(facility.level,0));
      // A purchased timer may still be serving the previous level's interval.
      // Upgrading the curtain never cancels an existing breeding cooldown.
      facility.remainingMs = Number.isFinite(facility.remainingMs) ? Math.max(0,facility.remainingMs) : 0;
      if (!('position' in facility)) facility.position = facility.level ? positions[id] : null;
      if (!Number.isFinite(facility.position)) facility.position = null;
      if (facility.position !== null) facility.position = Math.min(1,Math.max(0,facility.position));
      if (id === 'broom') facility.swept = Math.min(validInt(facility.swept,0),facility.level);
      if (id === 'beehive') {
        if (!Array.isArray(facility.flights)) resetCrew(id,facility);
        facility.flights = facility.flights.filter(f => f && typeof f.animal === 'string' &&
          ['out','touch','release','home'].includes(f.stage) && Number.isFinite(f.x)).slice(0,6);
        for (const f of facility.flights) {
          f.x = normalX(f.x,.5);
          f.leftMs = Math.min(500,timeLeft(f.leftMs));
        }
        facility.queue = Array.isArray(facility.queue) ? facility.queue.filter(id => typeof id === 'string').slice(0,36) : [];
        facility.pollMs = Math.min(1000,timeLeft(facility.pollMs));
        facility.dispatchMs = Math.min(300,timeLeft(facility.dispatchMs));
      }
      if (id === 'broom') {
        const w = facility.worker;
        if (!w || !['idle','out','sweep','finish','home','charge'].includes(w.stage) || !Number.isFinite(w.x))
          facility.worker = null;
        else {
          w.x = normalX(w.x,.5);
          w.leftMs = Math.min(600,timeLeft(w.leftMs));
        }
      }
      state.facilities[id] = facility;
    }
    restorePiles(state);
    if (!Array.isArray(state.warehouses)) state.warehouses = [];
    for (let index=0; index<state.warehouses.length; index++) {
      const saved = state.warehouses[index];
      const room = saved && typeof saved === 'object' ? saved : {};
      if (!Array.isArray(room.animals)) room.animals = [];
      room.name = typeof room.name === 'string' ? [...room.name].slice(0,9).join('') : '';
      room.slots = Math.max(4,validInt(room.slots,4),room.animals.length);
      if (!room.positions || typeof room.positions !== 'object') room.positions = {};
      state.warehouses[index] = room;
    }
    return state;
  }

  function nextPrice(state,id) {
    if (!Object.hasOwn(catalog,id)) return null;
    return catalog[id].prices[state.facilities[id].level] ?? null;
  }

  function debit(state,price) {
    if (!Number.isFinite(price) || !Number.isFinite(state.wallet) || state.wallet < price) return false;
    state.wallet -= price;
    return true;
  }

  function upgrade(state,id) {
    const price = nextPrice(state,id);
    if (!debit(state,price)) return false;
    const slot = state.facilities[id];
    slot.level++;
    if (slot.level === 1) {
      slot.position = positions[id];
      if (id === 'cuckoo') slot.remainingMs = catalog[id].intervalSeconds[0] * 1000;
    }
    return true;
  }

  function setPosition(state,id,x) {
    if (!Object.hasOwn(catalog,id) || !state.facilities[id].level) return false;
    if (x !== null && (!Number.isFinite(x) || x < 0 || x > 1)) return false;
    const slot = state.facilities[id];
    if (slot.position !== x) resetCrew(id,slot);
    slot.position = x;
    return true;
  }

  function readyToBreed(state) {
    const curtain = state.facilities.curtain;
    return curtain.level > 0 && curtain.position !== null && curtain.remainingMs <= 0;
  }

  function startBreedCooldown(state) {
    if (!readyToBreed(state)) return false;
    const curtain = state.facilities.curtain;
    curtain.remainingMs = catalog.curtain.intervalSeconds[curtain.level-1] * 1000;
    return true;
  }

  function rounds(slot,elapsedMs,interval) {
    if (elapsedMs < slot.remainingMs) {
      slot.remainingMs -= elapsedMs;
      return 0;
    }
    const afterFirst = elapsedMs - slot.remainingMs;
    slot.remainingMs = interval - (afterFirst % interval);
    return 1 + Math.floor(afterFirst/interval);
  }

  // Move along the ground in game units. Each worker occupies its station until
  // it returns, independently of when the animal paid or the pile disappeared.
  function approach(worker,to,speed,range,dt,width) {
    const distance = (to - worker.x)*width;
    if (Math.abs(distance) <= range + 1e-7) return true;
    const move = Math.min(Math.max(0,Math.abs(distance)-range),speed*dt/1000);
    worker.x += Math.sign(distance)*move/width;
    return Math.abs(distance)-move <= range + 1e-7;
  }
  function activeX(state,animal) {
    return normalX(animal.x,(16 + (state.rabbits.indexOf(animal)*19+21)%47)/100);
  }
  function hasOverflow(animal) { return animal.overflow > 1e-8; }
  function tickHive(state,hive,hooks,dt,width) {
    const level = hive.level-1, flights = hive.flights, max = catalog.beehive.bees[level];
    const home = normalX(hive.position-14/width,.5);
    const animals = state.rabbits;
    for (let i=flights.length-1;i>=0;i--) {
      const bee = flights[i];
      const animal = animals.find(a => a.id === bee.animal);
      if (!animal) bee.stage = 'home';
      if (bee.stage === 'out') {
        if (approach(bee,activeX(state,animal),catalog.beehive.speed[level],15,dt,width)) {
          bee.stage = 'touch'; bee.leftMs = 300;
        }
      } else if (bee.stage === 'touch' || bee.stage === 'release') {
        bee.leftMs -= dt;
        if (bee.leftMs <= 0) {
          if (bee.stage === 'touch') {
            hooks.collectAnimal(bee.animal);
            bee.stage = 'release'; bee.leftMs = 500;
          } else bee.stage = 'home';
        }
      } else if (approach(bee,home,catalog.beehive.speed[level],15,dt,width)) {
        flights.splice(i,1);
      }
    }
    hive.pollMs -= dt;
    hive.dispatchMs = Math.max(0,hive.dispatchMs-dt);
    if (hive.pollMs <= 0) {
      hive.pollMs += 1000;
      // The game's search iterates residents in their pasture order.
      hive.queue = animals.filter(a => hasOverflow(a) && !flights.some(f => f.animal===a.id && f.stage!=='home')).map(a => a.id);
    }
    if (!hive.dispatchMs && flights.length < max) {
      const id = hive.queue.shift();
      if (id && animals.some(a => a.id === id)) {
        flights.push({animal:id,x:home,stage:'out',leftMs:0});
        hive.dispatchMs = 300;
      }
    }
  }
  function tickBroom(state,broom,dt,width) {
    const level = broom.level-1, home = normalX(broom.position-6/width,.5);
    const w = broom.worker ??= {x:home,stage:broom.remainingMs>0?'charge':'idle',leftMs:500,target:null};
    const speed = catalog.broom.speed[level], capacity = catalog.broom.sweepCount[level];
    if (w.stage === 'charge') {
      broom.remainingMs = Math.max(0,broom.remainingMs-dt);
      if (!broom.remainingMs) { broom.swept = 0; w.stage = 'idle'; w.leftMs = 500; }
      return;
    }
    if (w.stage === 'finish') {
      w.leftMs -= dt;
      if (w.leftMs <= 0) {
        w.target = null;
        w.stage = broom.swept >= capacity ? 'home' : 'idle';
        w.leftMs = 500;
      }
      return;
    }
    if (w.stage === 'home') {
      if (approach(w,home,speed,5,dt,width)) {
        w.x = home;
        w.stage = 'charge';
        broom.remainingMs = catalog.broom.intervalSeconds[level]*1000;
      }
      return;
    }
    if (w.stage === 'idle') {
      w.leftMs -= dt;
      if (w.leftMs <= 0) {
        w.leftMs = 500;
        const closest = state.piles.reduce((nearest,p) => !nearest || Math.abs(p.x-w.x) < Math.abs(nearest.x-w.x) ? p : nearest,null);
        if (closest) { w.target = closest.id; w.stage = 'out'; }
      }
      if (w.stage === 'idle') { approach(w,home,speed,5,dt,width); return; }
    }
    const pile = state.piles.find(p => p.id === w.target);
    if (w.stage === 'out') {
      if (!pile) { w.stage='idle'; w.leftMs=500; return; }
      if (approach(w,pile.x,speed,5,dt,width)) {
        w.x=pile.x; w.stage='sweep'; w.leftMs=600;
      }
      return;
    }
    w.leftMs -= dt;
    if (w.leftMs > 0) return;
    if (pile) {
      hitPile(state,pile.id);
      w.leftMs=600;
    } else {
      // The next swing finds the cleared pile and plays the 0.2 s recovery.
      broom.swept++; w.stage='finish'; w.leftMs=200;
    }
  }
  function runWorkers(state,elapsedMs,hooks) {
    const {beehive:hive,broom} = state.facilities;
    if (state.piles.length !== state.poops) restorePiles(state);
    const fly = hive.level && hive.position !== null && hooks.collectAnimal;
    const sweep = broom.level && broom.position !== null;
    if (!fly && !sweep) return;
    const width = Number.isFinite(state.worldWidth) && state.worldWidth>0 ? state.worldWidth : 980;
    for (let left=elapsedMs; left>0;) {
      const flying = fly && (hive.flights.length || hive.queue.length || state.rabbits.some(hasOverflow));
      const working = sweep && (state.piles.length || (broom.worker && broom.worker.stage !== 'idle') ||
        (broom.worker && Math.abs(broom.worker.x - normalX(broom.position-6/width,.5))*width > 5.000001));
      if (!flying && !working) {
        if (fly) hive.pollMs = (hive.pollMs-left)%1000;
        if (fly && hive.pollMs <= 0) hive.pollMs += 1000;
        if (sweep && broom.worker) broom.worker.leftMs = ((broom.worker.leftMs-left)%500+500)%500 || 500;
        return;
      }
      const dt = Math.min(left,100);
      if (fly) tickHive(state,hive,hooks,dt,width);
      if (sweep) tickBroom(state,broom,dt,width);
      left -= dt;
    }
  }

  // All time comes from the running simulation. The host owns money, food on
  // the ground and hygiene, so its handlers apply the same rules as a click.
  function step(state,elapsedMs,hooks = {}) {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
    const {curtain,cuckoo} = state.facilities;
    curtain.remainingMs = Math.max(0,curtain.remainingMs-elapsedMs);
    runWorkers(state,elapsedMs,hooks);
    if (cuckoo.level && cuckoo.position !== null) {
      const index = cuckoo.level-1;
      const cycles = rounds(cuckoo,elapsedMs,catalog.cuckoo.intervalSeconds[index]*1000);
      if (cycles && hooks.dropFood) hooks.dropFood(catalog.cuckoo.food[index],cycles*catalog.cuckoo.dropCount[index]);
    }
  }

  function buyWarehouse(state) {
    const price = warehousePrices[state.warehouses.length];
    if (!debit(state,price)) return false;
    state.warehouses.push({slots:4,animals:[],positions:{},name:''});
    return true;
  }

  function expandWarehouse(state,index) {
    const room = state.warehouses[index];
    if (!room || !debit(state,slotPrices[room.slots])) return false;
    room.slots++;
    return true;
  }

  function moveAnimal(from,to,capacity,id) {
    if (to.length >= capacity || to.some(animal => animal.id === id)) return false;
    const index = from.findIndex(animal => animal.id === id);
    if (index < 0) return false;
    to.push(from[index]);
    from.splice(index,1);
    return true;
  }

  function storeAnimal(state,id,warehouseIndex) {
    const room = state.warehouses[warehouseIndex];
    return Boolean(room && moveAnimal(state.rabbits,room.animals,room.slots,id));
  }

  function retrieveAnimal(state,id,warehouseIndex) {
    const room = state.warehouses[warehouseIndex];
    return Boolean(room && moveAnimal(room.animals,state.rabbits,state.slots,id));
  }

  function switchWarehouse(state,index) {
    const room = state.warehouses[index];
    if (!room) return false;
    root.PastureDecor?.switchWarehouseLayout?.(state,room);
    // A farm change clears the shared drop layer, including in-flight coins.
    state.pending = 0;
    if (state.coins) state.coins.length = 0;
    state.poops = 0;
    state.piles.length = 0;
    if (state.foodLots) state.foodLots.length = 0;
    for (const id of Object.keys(state.food || {})) state.food[id] = 0;
    state.foodSearchMs = 0;
    [state.rabbits,room.animals] = [room.animals,state.rabbits];
    [state.slots,room.slots] = [room.slots,state.slots];
    [state.farmName,room.name] = [room.name || '',state.farmName || ''];
    for (const key of facilityIds) {
      const position = room.positions[key] ?? null;
      room.positions[key] = state.facilities[key].position;
      resetCrew(key,state.facilities[key]);
      state.facilities[key].position = position;
    }
    return true;
  }

  const api = {catalog,foods,warehousePrices,slotPrices,attach,nextPrice,upgrade,setPosition,readyToBreed,startBreedCooldown,step,
    buyWarehouse,expandWarehouse,storeAnimal,retrieveAnimal,switchWarehouse,setWorldWidth,addPile,hitPile};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PastureFacilities = api;
})(globalThis);
