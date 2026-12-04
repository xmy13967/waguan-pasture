(function () {
  'use strict';

  const bees = new Map();
  let layer, pot, broom;

  function piece(className) {
    const span = document.createElement('span');
    span.className = className;
    layer.append(span);
    return span;
  }

  function place(node, x, stage) {
    const at = Math.max(0,Math.min(1,x));
    if (Number.isFinite(node.pastureX) && at !== node.pastureX) {
      node.style.setProperty('--heading', at > node.pastureX ? 1 : -1);
    }
    if (at !== node.pastureX) node.style.left = at*100 + '%';
    node.pastureX = at;
    node.dataset.stage = stage;
  }

  function render(state) {
    const {beehive, broom:station} = state.facilities;
    const flights = beehive.level && beehive.position !== null ? beehive.flights : [];
    const open = station.level && station.position !== null;
    if (!layer && !flights.length && !open) return;
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'facility-workers';
      layer.setAttribute('aria-hidden','true');
      document.getElementById('pasture').append(layer);
    }

    for (const [flight,node] of bees) {
      if (flights.includes(flight)) continue;
      node.remove();
      bees.delete(flight);
    }
    for (const flight of flights) {
      let node = bees.get(flight);
      if (!node) {
        node = piece('honeybee');
        const body = document.createElement('i');
        body.className = 'bee-body';
        node.append(body);
        bees.set(flight,node);
      }
      place(node,flight.x,flight.stage);
    }

    const pasture = layer.parentElement;
    if (!open) {
      delete pasture.dataset.broomWorker;
      if (pot) { pot.remove(); broom.remove(); pot = broom = null; }
      return;
    }
    pasture.dataset.broomWorker = 'on';
    if (!pot) {
      pot = piece('broom-station');
      broom = piece('working-broom');
      const image = document.createElement('img');
      image.src = 'assets/facilities/broom.png';
      image.alt = '';
      image.draggable = false;
      broom.append(image);
    }
    const worker = station.worker;
    place(pot,station.position,worker?.stage || 'idle');
    place(broom,worker?.x ?? Math.max(0,station.position-6/(state.worldWidth || 980)),worker?.stage || 'idle');
  }

  window.PastureWorkers = {render};
})();
