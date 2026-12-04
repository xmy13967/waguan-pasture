(function (root) {
  'use strict';

  function colorRecord(records, color) {
    let count = 0, highest = 0;
    for (let tier = 1; tier <= 5; tier++) {
      const quantity = Number(records[color + ':' + tier]) || 0;
      if (quantity > 0) {
        count += quantity;
        highest = tier;
      }
    }
    return {count, highest};
  }

  function create({state, panel, tag, line, action, picture, lookup, inks, getBreeding}) {
    const game = root.GardenGame, gear = root.PastureFacilities;
    const fmt = n => Number(n).toLocaleString('zh-CN');
    let roomIndex = 0, selected = '', bookSpecies = '', confirmSale = '', tool = '';
    let draft = '', caret = 0;
    const roomName = i => state.warehouses[i].name || '仓库 ' + (i + 1);

    function clearChoice() {
      selected = '';
      tool = '';
      confirmSale = '';
    }
    function changeTool(next) {
      confirmSale = '';
      tool = next;
    }
    function renameButton(which, value) {
      return action('改名', () => {
        changeTool(which);
        draft = value || '';
        caret = draft.length;
      });
    }
    function renameForm(label, save) {
      const controls = tag('div', undefined, 'ledger-subnav');
      const input = tag('input');
      input.type = 'text';
      input.placeholder = label;
      input.value = draft;
      input.size = 10;
      input.dataset.petRename = 'true';
      input.setAttribute('aria-label', label);
      const setDraft = () => {
        draft = input.value;
        caret = input.selectionStart ?? draft.length;
      };
      input.oninput = setDraft;
      input.onselect = setDraft;
      const apply = action('保存', () => {
        save([...input.value].slice(0, 9).join(''));
        input.blur();
        changeTool('');
      });
      const cancel = action('取消', () => { input.blur(); changeTool(''); });
      input.onkeydown = e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          (e.key === 'Enter' ? apply : cancel).click();
        }
      };
      input.addEventListener('compositionend', () => { input.value = [...input.value].slice(0, 9).join(''); setDraft(); });
      input.addEventListener('input', e => {
        if (!e.isComposing && [...input.value].length > 9) {
          input.value = [...input.value].slice(0, 9).join('');
          setDraft();
        }
      });
      controls.append(input, apply, cancel);
      panel.append(controls);
      queueMicrotask(() => {
        if (!input.isConnected) return;
        input.focus({preventScroll:true});
        input.setSelectionRange(caret, caret);
      });
    }

    function animalRow(a, stored, room) {
      const species = lookup.get(a.species);
      if (!species) return;
      const displayName = a.name || species.name;
      const details = [a.sick ? '生病' : a.adult ? '成年' : '幼崽', inks[a.tier - 1]];
      if (stored) details.unshift('仓内');
      if (a.locked) details.push('已锁定');
      const row = line(displayName, details.join(' · '), [
        action(selected === a.id ? '收起' : '管理', () => {
          const next = selected === a.id ? '' : a.id;
          clearChoice();
          selected = next;
        })
      ]);
      row.prepend(picture(a.species, a.coat, a.colorIndex));
      panel.append(row);
      if (selected !== a.id) return;

      const fullness = Math.floor(a.hunger / species.maxHunger * 100);
      const health = Math.floor(a.health);
      panel.append(line(species.name + ' · ' + fmt(Math.round(a.rate)) + ' 金币/分',
        '饱腹 ' + fullness + '%  ·  健康 ' + health + '%',
        [renameButton('animal-name', a.name)]));
      if (tool === 'animal-name') renameForm('动物名字', name => { a.name = name; });

      const controls = tag('div', undefined, 'ledger-subnav');
      const lock = action('锁定', () => { a.locked = !a.locked; confirmSale = ''; });
      lock.setAttribute('aria-pressed', String(!!a.locked));
      const young = action('幼态外观', () => { a.keepYoung = !a.keepYoung; });
      young.setAttribute('aria-pressed', String(!!a.keepYoung));
      controls.append(lock, young);
      if (!stored) {
        const medicine = action('用药', () => changeTool(tool === 'medicine' ? '' : 'medicine'));
        medicine.setAttribute('aria-pressed', String(tool === 'medicine'));
        controls.append(medicine);
      }
      panel.append(controls);

      if (tool === 'medicine' && !stored) {
        const raised = Object.values(state.stats.raised).reduce((total, n) => total + n, 0);
        for (const [grade, dose] of game.medicine.entries()) {
          const needed = dose.unlockRaised ?? [0, 5, 20][grade];
          const locked = raised < needed;
          panel.append(line('健康 +' + dose.heal, locked ? '养大 ' + needed + ' 只解锁' : '',
            [action(fmt(dose.price) + ' 金币', () => game.treat(state, a.id, grade), locked || state.wallet < dose.price)]));
        }
      }
      const operations = tag('div', undefined, 'ledger-subnav');
      if (room) {
        operations.append(stored
          ? action('放回牧场', () => { gear.retrieveAnimal(state, a.id, roomIndex); clearChoice(); }, state.rabbits.length >= state.slots)
          : action('移入' + roomName(roomIndex), () => { gear.storeAnimal(state, a.id, roomIndex); clearChoice(); }, room.animals.length >= room.slots));
      }
      const price = game.saleValue(a);
      operations.append(action(confirmSale === a.id ? '确认卖出' : '卖出 · ' + fmt(price), () => {
        if (a.locked) return;
        if (a.tier >= 4 && confirmSale !== a.id) { confirmSale = a.id; return; }
        if (stored) game.sell(state, a.id, roomIndex);
        else game.sell(state, a.id);
        clearChoice();
      }, !!a.locked));
      if (confirmSale === a.id) operations.append(action('取消', () => { confirmSale = ''; }));
      panel.append(operations);
    }

    function animals() {
      const price = root.PastureBalance.slotPrices[state.slots + 1];
      panel.append(line(state.farmName || '我的牧场', state.rabbits.length + ' / ' + state.slots, [
        renameButton('farm-name', state.farmName),
        action(price ? '扩建 · ' + fmt(price) : '已满级', () => game.expand(state), !price || state.wallet < price)
      ]));
      if (tool === 'farm-name') renameForm('牧场名字', name => { state.farmName = name; });
      if (state.facilities.curtain.level) getBreeding();
      roomIndex = Math.max(0, Math.min(roomIndex, state.warehouses.length - 1));
      const room = state.warehouses[roomIndex];
      if (room) {
        const nav = tag('div', undefined, 'ledger-subnav');
        const select = tag('select');
        select.setAttribute('aria-label', '选择仓库');
        state.warehouses.forEach((_, index) => {
          const option = tag('option', roomName(index));
          option.value = String(index);
          select.append(option);
        });
        select.value = String(roomIndex);
        select.onchange = () => {
          roomIndex = Number(select.value);
          clearChoice();
          panel.replaceChildren();
          animals();
        };
        nav.append(select, renameButton('room-name', room.name));
        panel.append(nav);
        if (tool === 'room-name') renameForm('仓库名字', name => { room.name = name; });
        const cost = gear.slotPrices[room.slots];
        panel.append(line('仓位', room.animals.length + ' / ' + room.slots, [
          action(cost ? '扩格 · ' + fmt(cost) : '已满级', () => gear.expandWarehouse(state, roomIndex), !cost || state.wallet < cost),
          action('与牧场交换', () => { gear.switchWarehouse(state, roomIndex); clearChoice(); })
        ]));
      }
      for (const a of state.rabbits) animalRow(a, false, room);
      if (room) for (const a of room.animals) animalRow(a, true, room);
    }

    function book() {
      const detail = lookup.get(bookSpecies);
      const grid = tag('div', undefined, 'species-grid');
      if (detail) {
        panel.append(line(detail.name, '养大 ' + fmt(state.stats.raised[detail.id] || 0) + ' 只',
          [action('返回图鉴', () => { bookSpecies = ''; })]));
        const records = state.stats.seen[detail.id] || {};
        detail.colorPool.forEach((color, index) => {
          const record = colorRecord(records, color);
          const cell = tag('div', undefined, 'species-card book-entry');
          cell.classList.toggle('undiscovered', !record.count);
          cell.append(picture(detail.id, color === 0 ? 'white' : 'spotted', color), tag('strong', '花色 ' + (index + 1)),
            tag('small', record.count ? record.highest + ' 星 · ' + fmt(record.count) + ' 只' : '尚未养大'));
          if (record.count) cell.title = '最高 ' + record.highest + ' 星，养大 ' + fmt(record.count) + ' 只';
          grid.append(cell);
        });
      } else {
        for (const species of lookup.values()) {
          const records = state.stats.seen[species.id] || {};
          const known = species.colorPool.filter(c => colorRecord(records, c).count > 0).length;
          const cell = action('', () => { bookSpecies = species.id; }, false, '查看' + species.name + '花色');
          cell.className = 'species-card book-entry';
          cell.classList.toggle('undiscovered', !known);
          cell.append(picture(species.id), tag('strong', species.name), tag('small', '花色 ' + known + ' / ' + species.colorPool.length));
          grid.append(cell);
        }
      }
      panel.append(grid);
    }
    function openAnimal(id) {
      clearChoice();
      selected = id;
      const index = state.warehouses.findIndex(room => room.animals.some(a => a.id === id));
      if (index >= 0) roomIndex = index;
    }
    return {animals, book, openAnimal};
  }
  const api = {create};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PastureManagement = api;
})(globalThis);
