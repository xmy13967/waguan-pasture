(function (root) {
  'use strict';
  // Mouth distance in world units and the feed animation length from build 23156502.
  const eatingMs = {rabbit:1800,corgi:2100,cat:2100,hamster:1500,fox:2400,chicken:1200,parrot:2400,
    capybara:2200,alpaca:2400,'red-panda':2200,ghostie:1800,slime:2100,deer:2250,zombie:2550,panda:2250,
    sheep:2200,cow:4200,'lady-becky':2100,guide:1600,'rainbow-goober':1800,duck:1200,frog:1650,
    ropuka:3000,'sanyan-bunny':1350,horse:1960};
  const reach = {alpaca:11,parrot:2,chicken:8,fox:14,horse:14};
  const position = x => Number.isFinite(x) ? Math.max(0,Math.min(1,x)) : .5;
  function restoreLot(raw, count, remaining) {
    const claims = (Array.isArray(raw.claims) ? raw.claims : []).slice(0,count)
      .filter(c => typeof c?.animal === 'string')
      .map(c => ({animal:c.animal,bite:Math.max(0,Number(c.bite)||0)}));
    return {id:raw.id,count,remaining,x:position(raw.x),claims};
  }
  function assign(state, species) {
    const busy = new Set();
    const animals = new Map(state.rabbits.map(a=>[a.id,a]));
    const ready = a => a && species.get(a.species).maxHunger - a.hunger >= 10;
    for (const lot of state.foodLots) {
      lot.claims=lot.claims.filter(c=>{
        if (busy.has(c.animal) || !ready(animals.get(c.animal))) return false;
        busy.add(c.animal); return true;
      });
    }
    for (const lot of state.foodLots) {
      if (lot.claims.length>=lot.count) continue;
      const candidates=state.rabbits.filter(a=>ready(a)&&!busy.has(a.id));
      candidates.sort((a,b)=>Math.abs(position(a.x)-lot.x)-Math.abs(position(b.x)-lot.x));
      for(const a of candidates.slice(0,lot.count-lot.claims.length)){
        lot.claims.push({animal:a.id,bite:0});busy.add(a.id);
      }
    }
  }
  function advance(state, elapsedMs, species, finishMeal, width) {
    while(elapsedMs>1e-7 && state.foodLots.length) {
      const dt=Math.min(elapsedMs,300-state.foodSearchMs);
      for(const lot of state.foodLots.slice()){
        for(const claim of lot.claims.slice()){
          const a=state.rabbits.find(animal=>animal.id===claim.animal);
          if(!a)continue;
          const x=position(a.x), direction=Math.sign(lot.x-x);
          const distance=Math.max(0,Math.abs(lot.x-x)*width-(reach[a.species]||12));
          const travel=Math.min(dt,distance/a.moveSpeed*1000);
          a.x=position(x+direction*travel/1000*a.moveSpeed/width);
          claim.bite+=dt-travel;
          if(claim.bite+1e-6 >= (eatingMs[a.species]||1800)){
            lot.claims.splice(lot.claims.indexOf(claim),1);
            finishMeal(state,a.id,lot.id,lot);
          }
        }
      }
      elapsedMs-=dt; state.foodSearchMs+=dt;
      if(state.foodSearchMs>=300-1e-7){state.foodSearchMs=0;assign(state,species);}
    }
    if(!state.foodLots.length)state.foodSearchMs=0;
  }
  const api={advance,position,restoreLot};
  if(typeof module==='object' && module.exports)module.exports=api;else root.PastureFeeding=api;
})(globalThis);
