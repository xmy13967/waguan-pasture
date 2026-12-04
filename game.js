(function (root) {
  'use strict';
  const commonJS = typeof module === 'object' && Boolean(module.exports);
  const balance = commonJS ? require('./balance.js') : root.PastureBalance;
  const species = new Map(balance.species.map(item => [item.id, item]));
  const MINUTE = 60000;
  const MAX = Number.MAX_SAFE_INTEGER;
  const maxWallet = 999999999999999;
  const safe = (n, fallback = 0) => Number.isFinite(n) && n >= 0 ? Math.min(n, MAX) : fallback;
  const integer = (n, fallback = 0) => Math.floor(safe(n, fallback));
  const add = (a, b) => Math.min(MAX, a + b);
  const percent = (n, fallback = 100) => Math.min(100, safe(n, fallback));
  const slotNumbers = Object.keys(balance.slotPrices).map(Number);
  const openingSlots = Math.min(...slotNumbers)-1;
  const maximumSlots = Math.max(...slotNumbers);

  // Retail Windows build 23156502. Odds are in thousandths of a draw.
  const drawTiers = [[0,560,320,100,19,1],[300,559,320,100,19,2],
    [500,557,320,100,19,4],[1000,553,320,100,19,8],[1500,545,320,100,19,16]];
  const canonicalFood = id => id === 'paw-biscuit' ? 'pawBiscuit' : id;
  const randomColor = entry => entry.colorPool[Math.floor(Math.random() * entry.colorPool.length)];
  let facilityModule;
  function facilities() {
    if (!commonJS) return root.PastureFacilities;
    if (!facilityModule) facilityModule = require('./facilities.js');
    return facilityModule;
  }
  const foodTable = facilities().foods;
  const feeding = commonJS ? require('./feeding.js') : root.PastureFeeding;
  const foodIdList = Object.keys(foodTable);
  const totalRaised = state => Object.values(state.stats.raised).reduce((a,n) => a+n,0);
  const shortName = value => typeof value === 'string' ? Array.from(value).slice(0,9).join('') : '';

  function emptyState() {
    const state = {
      version: 2, wallet: 180, pending: 0, coins:[], nextCoinId:1, slots: openingSlots, farmName:'', tutorialStep:0,
      rabbits: [], pendingDraw: null, drawBatch: null, nextId: 1, poops: 0, careMs: 0, secondMs: 0, dropIndex: 0,
      stats: { earned: 0, cleaned: 0, raised: {}, seen: {} },
      food: Object.fromEntries(foodIdList.map(id => [id, 0])), foodLots: [], foodSearchMs:0, petDrops:true, confirmRelease:true
    };
    facilities().attach(state);
    return state;
  }
  function newGame() {
    const state=emptyState();
    state.rabbits.push(makeAnimal(state,species.get('rabbit'),1,0));
    return state;
  }

  function rollTier(misses) {
    const weights = drawTiers.findLast(row => misses >= row[0]);
    let draw = Math.floor(Math.random() * 1000);
    for (let tier = 1; tier <= 5; tier++) {
      draw -= weights[tier];
      if (draw < 0) return tier;
    }
    return 5;
  }
  function untilAdult(animal) {
    if (animal.adult) return 0;
    return Math.max(0, species.get(animal.species).cubSeconds[animal.tier - 1] * 1000 - animal.ageMs);
  }
  function makeAnimal(state, entry, tier, color, secondCoin = entry.secondCoin[tier-1]) {
    return {
      id: 'pet-' + state.nextId++, species: entry.id, tier, colorIndex: color, name:'', keepYoung:false, locked:false,
      coat: color === 0 ? 'white' : 'spotted', adult: false, ageMs: 0,
      x:.5, moveSpeed:entry.minMoveSpeed+Math.floor(Math.random()*(entry.maxMoveSpeed-entry.minMoveSpeed+1)),
      secondCoin, rate: Math.round(secondCoin * 60), bank: 0, overflow: 0, cap: secondCoin * entry.dropSeconds[tier-1],
      hunger: 50, health: 100, sick: false, fed: false, poopMs: 0, dropIndex:Math.floor(Math.random()*180)
    };
  }
  function recordAdult(state, animal) {
    const collection = state.stats.seen[animal.species] ??= {};
    const key = animal.colorIndex + ':' + animal.tier;
    collection[key] = add(integer(collection[key]), 1);
    state.stats.raised[animal.species] = add(integer(state.stats.raised[animal.species]),1);
  }
  function unlocked(state, id) {
    const entry = species.get(id);
    if (!entry || !entry.unlockKnown) return false;
    const rule = entry.unlock;
    if (!rule) return true;
    const count = rule.type === 'raised' ? state.stats.raised[rule.species] : state.stats[rule.type];
    return integer(count) >= rule.count;
  }
  function startDraw(state) { state.drawBatch = {misses:0, best:null, current:null}; }
  function finishDraw(state, interrupted = false) {
    const batch = state.drawBatch;
    if (batch?.current) {
      const earlierWasBetter = !interrupted && batch.best.tier > batch.current.tier;
      state.pendingDraw = earlierWasBetter ? batch.best : batch.current;
    }
    state.drawBatch = null;
    return state.pendingDraw;
  }
  function discard(state) { state.drawBatch = null; state.pendingDraw = null; }
  function draw(state, id = 'rabbit', options = {}) {
    const entry = species.get(id);
    if (!unlocked(state,id) || !Number.isFinite(entry.price) || state.wallet < entry.price || state.rabbits.length >= state.slots) return null;
    if (!options.continuation) state.drawBatch = null;
    else if (!state.drawBatch) startDraw(state);
    const batch = state.drawBatch;
    state.wallet -= entry.price;
    const tier = rollTier(batch?.misses || 0);
    const animal = makeAnimal(state,entry,tier,randomColor(entry));
    if (batch) {
      batch.misses = tier === 5 ? 0 : batch.misses + 1;
      batch.current = animal;
      if (!batch.best || animal.tier > batch.best.tier) batch.best = animal;
    }
    state.pendingDraw = animal;
    return animal;
  }
  function accept(state) {
    if (!state.pendingDraw || state.rabbits.length >= state.slots) return null;
    const animal = state.pendingDraw;
    discard(state);
    state.rabbits.push(animal);
    return animal;
  }
  function adopt(state, id) { return draw(state, id) ? accept(state) : null; }
  function expand(state) {
    const price = balance.slotPrices[state.slots + 1];
    if (!Number.isFinite(price) || state.wallet < price) return false;
    state.wallet -= price;
    state.slots++;
    return true;
  }
  function breed(state, firstId, secondId, coat, nameParent) {
    if (firstId === secondId || !facilities().readyToBreed(state)) return false;
    const first = state.rabbits.find(a => a.id === firstId);
    const second = state.rabbits.find(a => a.id === secondId);
    if (!first?.adult || !second?.adult || first.species !== second.species) return false;
    const entry = species.get(first.species);
    const rainbow = first.tier === 5 || second.tier === 5;
    const secondCoin = Math.min(first.secondCoin + second.secondCoin, rainbow ? MAX : entry.secondCoin[4] - .1);
    const tier = rainbow ? 5 : entry.secondCoin.slice(0,4).filter(minimum => secondCoin >= minimum).length;
    let color = randomColor(entry);
    if (coat === 'left' || coat === first.id) color = first.colorIndex;
    else if (coat === 'right' || coat === second.id) color = second.colorIndex;
    else if (coat === first.coat) color = first.colorIndex;
    else if (coat === second.coat) color = second.colorIndex;
    const child = makeAnimal(state, entry, Math.max(1,tier), color, secondCoin);
    if (nameParent === first.id || nameParent === 'left') child.name = first.name;
    if (nameParent === second.id || nameParent === 'right') child.name = second.name;
    pet(state,first.id);
    pet(state,second.id);
    state.rabbits = state.rabbits.filter(a => a !== first && a !== second);
    state.rabbits.push(child);
    facilities().startBreedCooldown(state);
    return true;
  }
  function takeBank(animal) {
    const amount = Math.floor(animal.bank + 1e-8);
    animal.bank = Math.max(0, animal.bank - amount);
    const overflow = Math.floor(animal.overflow + 1e-8);
    animal.overflow = 0;
    return amount + overflow;
  }
  function pet(state, id) {
    const animal = state.rabbits.find(a => a.id === id);
    if (!animal?.adult) return 0;
    const amount = takeBank(animal);
    dropCoins(state,amount,animal.x);
    return amount;
  }
  function receive(state, amount) {
    state.wallet = Math.min(maxWallet, state.wallet + amount);
    state.stats.earned = Math.min(maxWallet, state.stats.earned + amount);
  }
  const denominations = [1e9,1e8,1e7,1e6,1e5,1e4,1e3,100,10,1];
  const coinLifeMs = value => value===1 ? 180000 : value===10 ? 300000 : value===100 ? 1800000 : value===1000 ? 2700000 : 3600000;
  function coinRadius(value) { return value >= 1e7 ? 32 : value >= 1e4 ? 24 : 16; }
  function dropCoins(state,amount,x=.5,autoPick=false) {
    let left = integer(amount);
    let count = 0;
    for (const value of denominations) {
      while (left>=value && count<100) {
        const spread=(10+10*Math.random())*(Math.random()<.5?-1:1)/(state.worldWidth||980);
        const flightMs=autoPick && count<99 ? 600 : null;
        state.coins.push({id:state.nextCoinId++,value,x:Math.max(.01,Math.min(.99,x+spread)),lifeMs:coinLifeMs(value),flightMs});
        state.pending=add(state.pending,value);
        left-=value;
        count++;
      }
      if (count===100) break;
    }
    if (left) receive(state,left);
  }
  function pickCoin(state,id) {
    const coin=state.coins.find(c=>c.id===id);
    if (!coin || coin.flightMs!==null || coin.lifeMs>coinLifeMs(coin.value)-300) return false;
    coin.flightMs=600;
    return true;
  }
  function advanceCoins(state,ms) {
    if (ms<=0) return;
    for (let i=state.coins.length-1;i>=0;i--) {
      const coin=state.coins[i];
      if (coin.flightMs!==null) {
        coin.flightMs-=ms;
        if (coin.flightMs>0) continue;
        receive(state,coin.value);
      } else {
        coin.lifeMs-=ms;
        if (coin.lifeMs>0) continue;
      }
      state.pending=Math.max(0,state.pending-coin.value);
      state.coins.splice(i,1);
    }
  }
  function collect(state) {
    const amount = state.pending;
    state.pending = 0;
    state.coins.length = 0;
    receive(state, amount);
    return amount;
  }
  function saleValue(animal) {
    const entry = species.get(animal?.species);
    return entry ? (animal.adult ? entry.adultPrice : entry.childPrice)[animal.tier-1] : 0;
  }
  function sell(state, id, warehouseIndex) {
    const animals = warehouseIndex == null ? state.rabbits : state.warehouses[warehouseIndex]?.animals;
    if (!animals) return 0;
    const index = animals.findIndex(a => a.id === id);
    if (index < 0 || animals[index].locked) return 0;
    const price = saleValue(animals[index]);
    if (!price) return 0;
    dropCoins(state,takeBank(animals[index]),animals[index].x);
    animals.splice(index, 1);
    receive(state, price);
    return price;
  }
  function putFood(state,id,count,x=.5) {
    if (!count) return 0;
    const previous = state.foodLots.at(-1);
    x=feeding.position(x);
    if (previous?.id === id && previous.remaining === 120 && previous.x===x) previous.count = add(previous.count,count);
    else state.foodLots.push({id,count,remaining:120,x,claims:[]});
    state.food[id] = add(state.food[id],count);
    return count;
  }
  function buyFood(state, id = 'carrot', quantity = 1, x=.5) {
    id = canonicalFood(id);
    if (!foodIdList.includes(id) || foodTable[id].harvestOnly) return 0;
    const {price,unlockCount} = foodTable[id];
    if (totalRaised(state) < unlockCount) return 0;
    const count = Math.min(integer(quantity), Math.floor(state.wallet / price));
    state.wallet -= price * count;
    return putFood(state,id,count,x);
  }
  function dropFruit(state,id,quantity=1,x=.5) {
    if (!foodIdList.includes(id) || !foodTable[id].harvestOnly) return 0;
    return putFood(state,id,integer(quantity),x);
  }
  function feed(state, animalId, foodId = 'carrot', lot) {
    foodId = canonicalFood(foodId);
    if (!foodIdList.includes(foodId) || !state.food[foodId]) return 0;
    const animal = animalId == null
      ? state.rabbits.reduce((lowest, a) => !lowest || a.hunger < lowest.hunger ? a : lowest, null)
      : state.rabbits.find(a => a.id === animalId);
    if (!animal || species.get(animal.species).maxHunger - animal.hunger < 10) return 0;
    state.food[foodId]--;
    const batch = lot || state.foodLots.find(item => item.id === foodId);
    if (batch && --batch.count <= 0) state.foodLots.splice(state.foodLots.indexOf(batch),1);
    animal.hunger = Math.min(species.get(animal.species).maxHunger,animal.hunger + foodTable[foodId].fullness);
    animal.fed = true;
    return 1;
  }
  function clean(state, limit = 1) {
    const count=Math.min(integer(limit),state.piles.length);
    state.piles.splice(0,count);
    state.poops=state.piles.length;
    state.stats.cleaned=add(state.stats.cleaned,count);
    return count;
  }
  const medicine = [{price:50,heal:10,unlockRaised:0},{price:200,heal:30,unlockRaised:5},{price:500,heal:50,unlockRaised:20}];
  function treat(state, id, grade = 0) {
    const animal = state.rabbits.find(a => a.id === id);
    const dose = medicine[grade];
    if (!animal || !dose || state.wallet < dose.price || totalRaised(state) < dose.unlockRaised) return false;
    state.wallet -= dose.price;
    animal.health = Math.min(100,animal.health+dose.heal);
    animal.sick = animal.health < 30;
    return true;
  }
  function walkReward(state,id) {
    const animal=state.rabbits.find(a=>a.id===id);
    if (!animal) return 0;
    const roll = Math.floor(Math.random()*100);
    const amount = roll < 80 ? 1 : roll < 99 ? 10 : 100;
    dropCoins(state,amount,animal.x);
    return amount;
  }

  function advanceAnimals(state) {
    state.dropIndex = (state.dropIndex + 1) % 180;
    for (const a of state.rabbits) {
      const entry = species.get(a.species);
      if (state.poops <= 20) a.poopMs += 1000;
      if (a.poopMs >= entry.poopSeconds * 1000) {
        const offset = (Math.random()*20-10) / (state.worldWidth || 800);
        facilities().addPile(state, (a.x ?? .5) + offset);
        a.poopMs = 0;
      }
      const fullness = a.hunger / entry.maxHunger;
      if (!a.sick && a.adult) {
        const coins = a.secondCoin * (fullness <= .2 ? .1 : fullness <= .5 ? .5 : 1);
        const bank = a.bank + coins;
        a.bank = Math.min(a.cap, bank);
        a.overflow += Math.max(0,bank - a.cap);
      } else if (!a.sick && fullness > .5) {
        a.ageMs += 1000;
        if (!untilAdult(a)) {
          a.adult = true;
          recordAdult(state,a);
        }
      }
      if (a.overflow > 0 && a.dropIndex === state.dropIndex) {
        dropCoins(state,Math.floor(a.overflow + 1e-8),a.x);
        a.overflow = 0;
      }
    }
  }
  function care(state) {
    for (const a of state.rabbits) {
      const entry = species.get(a.species);
      a.hunger = Math.max(0,a.hunger-entry.hungrySpeed);
      const harms = Number(a.hunger <= entry.maxHunger*.2) + Number(state.poops >= entry.poopEndure);
      a.health = percent(a.health + (harms ? -harms : 1), 0);
      a.sick = a.health < 30;
    }
  }
  function workerHooks(state) {
    return {
      collectAnimal(id) {
        const animal = state.rabbits.find(a=>a.id===id);
        if (!animal) return 0;
        const amount = takeBank(animal);
        dropCoins(state,amount,animal.x,true);
        return amount;
      },
      dropFood(foodId,count) {
        const id = canonicalFood(foodId);
        if (!foodIdList.includes(id)) return 0;
        return putFood(state,id,count,state.facilities.cuckoo.position);
      }
    };
  }
  function advance(state, elapsedMs) {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
    // Timers in the retail simulation work in whole seconds. Keep the remainder
    // across saves and run the same ordered events when a tray timer is delayed.
    const hooks = workerHooks(state);
    const before = state.pending;
    const untilSecond=1000-state.secondMs;
    const accumulated = state.secondMs + elapsedMs;
    const seconds = Math.floor(accumulated/1000);
    state.secondMs = accumulated%1000;
    for (let i=0; i<seconds; i++) {
      advanceCoins(state,i===0?untilSecond:1000);
      feeding.advance(state,i===0?untilSecond:1000,species,feed,state.worldWidth||980);
      const noAnimals = !state.rabbits.length;
      const asleep = state.poops > 20 && !state.facilities.cuckoo.level && !state.facilities.broom.level &&
        state.rabbits.every(a => !a.health && !a.hunger && !a.overflow) && foodIdList.every(id => !state.food[id]);
      if ((noAnimals && !state.foodLots.length && !state.facilities.cuckoo.level) || asleep) {
        const left = seconds-i;
        advanceCoins(state,(left-1)*1000+state.secondMs);
        facilities().step(state,left*1000,hooks);
        state.careMs = (state.careMs + left*1000) % MINUTE;
        state.dropIndex = (state.dropIndex+left) % 180;
        return state.pending-before;
      }
      advanceAnimals(state);
      facilities().step(state,1000,hooks);
      state.careMs += 1000;
      if (state.careMs >= MINUTE) { state.careMs %= MINUTE; care(state); }
      for (let j=state.foodLots.length-1; j>=0; j--) {
        const lot = state.foodLots[j];
        if (--lot.remaining > 0) continue;
        const eating=lot.claims.filter(c=>c.bite>0);
        if(eating.length){
          state.food[lot.id]-=lot.count-eating.length;
          lot.count=eating.length;lot.claims=eating;lot.remaining=30;continue;
        }
        state.food[lot.id] = Math.max(0,state.food[lot.id]-lot.count);
        state.foodLots.splice(j,1);
      }
    }
    advanceCoins(state,seconds?state.secondMs:elapsedMs);
    feeding.advance(state,seconds?state.secondMs:elapsedMs,species,feed,state.worldWidth||980);
    return state.pending-before;
  }

  function restore(saved) {
    if (!saved || typeof saved !== 'object') return newGame();
    const source = Array.isArray(saved.rabbits) ? saved.rabbits : [];
    const legacy = saved.version !== 2;
    if (legacy && !source.length && !safe(saved.wallet) && !safe(saved.pending)) return newGame();
    const state = emptyState();
    state.wallet = Math.min(maxWallet,integer(saved.wallet));
    state.farmName = shortName(saved.farmName);
    state.tutorialStep = Math.min(7,integer(saved.tutorialStep,7));
    state.petDrops=saved.petDrops!==false;
    state.confirmRelease=saved.confirmRelease!==false;
    state.foodSearchMs=safe(saved.foodSearchMs)%300;
    state.nextCoinId=Math.max(1,integer(saved.nextCoinId,1));
    if (Array.isArray(saved.coins)) {
      const used=new Set();
      for (const c of saved.coins) {
        if (!c || !denominations.includes(c.value) || !Number.isSafeInteger(c.id) || c.id<1 || used.has(c.id)) continue;
        used.add(c.id);
        const lifetime = coinLifeMs(c.value);
        const lifeMs = Math.min(lifetime,safe(c.lifeMs,lifetime));
        const flightMs = c.flightMs == null ? null : Math.min(600,safe(c.flightMs));
        state.coins.push({id:c.id,value:c.value,x:Math.max(.01,Math.min(.99,safe(c.x,.5))),lifeMs,flightMs});
        state.nextCoinId=Math.max(state.nextCoinId,c.id+1);
        state.pending=add(state.pending,c.value);
      }
    } else if (!legacy && integer(saved.pending)) {
      dropCoins(state,integer(saved.pending),.65);
    }
    state.slots = Math.min(maximumSlots, Math.max(openingSlots, integer(saved.slots)));
    state.poops = integer(saved.poops);
    state.piles = Array.isArray(saved.piles) ? saved.piles.map(p=>({...p})) : [];
    state.nextPileId = integer(saved.nextPileId,1);
    state.careMs = safe(saved.careMs) % MINUTE;
    state.secondMs = safe(saved.secondMs) % 1000;
    state.dropIndex = integer(saved.dropIndex) % 180;
    state.stats.earned = integer(saved.stats?.earned);
    // The two-rabbit prototype kept a permanent pile. Credit it once on upgrade.
    if (legacy && integer(saved.pending)) receive(state,integer(saved.pending));
    state.stats.cleaned = integer(saved.stats?.cleaned);
    for (const entry of balance.species) {
      const raised = integer(saved.stats?.raised?.[entry.id]);
      if (raised) state.stats.raised[entry.id] = raised;
      const seen = saved.stats?.seen?.[entry.id];
      if (!seen || typeof seen !== 'object') continue;
      for (const [key,count] of Object.entries(seen)) {
        if (!/^\d+:[1-5]$/.test(key) || !entry.colorPool.includes(Number(key.split(':')[0])) || !integer(count)) continue;
        (state.stats.seen[entry.id] ??= {})[key] = integer(count);
      }
    }
    if (Array.isArray(saved.foodLots)) {
      for (const lot of saved.foodLots) {
        if (!foodIdList.includes(lot?.id) || !integer(lot.count) || !integer(lot.remaining)) continue;
        state.foodLots.push(feeding.restoreLot(lot,integer(lot.count),Math.min(120,integer(lot.remaining))));
        state.food[lot.id] = add(state.food[lot.id],integer(lot.count));
      }
    } else for (const id of foodIdList) putFood(state,id,integer(saved.food?.[id]));
    // Allocate above all ids already issued, including those currently in warehouses.
    state.nextId = Math.min(1000000000000,Math.max(1, integer(saved.nextId, 1)));
    const used = new Set();
    function readAnimal(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const entry = species.get(legacy ? 'rabbit' : raw.species);
      if (!entry) return null;
      const tier = Math.min(5,Math.max(1,integer(raw.tier,1)));
      const proposed = integer(raw.colorIndex, raw.id === 'spotted' || raw.coat === 'spotted' ? 1 : 0);
      const color = entry.colorPool.includes(proposed) ? proposed : entry.colorPool[0];
      const rate = Math.max(entry.secondCoin[tier-1], safe(raw.secondCoin, entry.secondCoin[tier-1]));
      const animal = makeAnimal(state,entry,tier,color,tier < 5 ? Math.min(rate,entry.secondCoin[4]-.1) : rate);
      if (typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length < 80 && !used.has(raw.id)) {
        animal.id = raw.id;
        state.nextId--;
        const numeric = /^pet-(\d{1,12})$/.exec(raw.id);
        if (numeric) state.nextId = Math.max(state.nextId, Number(numeric[1])+1);
      }
      used.add(animal.id);
      const duration = untilAdult(animal);
      animal.ageMs = Math.min(duration, safe(raw.ageMs));
      animal.adult = raw.adult === true || animal.ageMs >= duration;
      if (animal.adult) animal.ageMs = Math.ceil(duration/1000)*1000;
      animal.bank = animal.adult ? Math.min(animal.cap, legacy ? safe(raw.productionMs) / MINUTE * 5 : safe(raw.bank)) : 0;
      animal.poopMs = safe(raw.poopMs) % (1000 * entry.poopSeconds);
      animal.overflow = safe(raw.overflow);
      animal.dropIndex = integer(raw.dropIndex,animal.dropIndex)%180;
      animal.hunger = Math.min(entry.maxHunger,safe(raw.hunger,50));
      animal.health = percent(raw.health);
      animal.fed = raw.fed === true;
      animal.name = shortName(raw.name);
      animal.moveSpeed=Math.max(entry.minMoveSpeed,Math.min(entry.maxMoveSpeed,safe(raw.moveSpeed,entry.minMoveSpeed)));
      animal.keepYoung = raw.keepYoung === true;
      animal.locked = raw.locked === true;
      if (Number.isFinite(raw.x)) animal.x = Math.max(0,Math.min(1,raw.x));
      animal.sick = animal.health < 30;
      return animal;
    }
    for (const raw of source.slice(0,maximumSlots)) {
      const animal = readAnimal(raw);
      if (!animal) continue;
      state.rabbits.push(animal);
      if (legacy && animal.adult) recordAdult(state,animal);
    }
    state.slots = Math.max(state.slots, state.rabbits.length);
    if (!legacy) {
      state.pendingDraw = readAnimal(saved.pendingDraw);
      state.facilities = saved.facilities ? JSON.parse(JSON.stringify(saved.facilities)) : undefined;
      state.warehouses = (Array.isArray(saved.warehouses) ? saved.warehouses : []).slice(0, balance.warehousePrices.length).map(room => {
        const restored = {
          slots: Math.min(maximumSlots,Math.max(openingSlots,integer(room?.slots,openingSlots))),
          positions: {...room?.positions}, name:shortName(room?.name),
          animals: (Array.isArray(room?.animals) ? room.animals : []).slice(0,maximumSlots).map(readAnimal).filter(Boolean)
        };
        if (room?.layout && typeof room.layout === 'object' && !Array.isArray(room.layout))
          restored.layout = JSON.parse(JSON.stringify(room.layout));
        return restored;
      });
    }
    facilities().attach(state);
    return state;
  }
  const api = { newGame, restore, untilAdult, unlocked, draw, startDraw, finishDraw, discard, accept, adopt, expand, breed, pet, collect,
    buyFood, dropFruit, feed, clean, treat, medicine, saleValue, sell, advance, walkReward, pickCoin, coinRadius, foodTable };
  if (commonJS) module.exports = api;
  else root.GardenGame = api;
})(globalThis);
