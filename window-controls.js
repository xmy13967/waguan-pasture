(function () {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const range = (value, min, max) => Number.isFinite(value) ? clamp(Math.round(value), min, max) : null;

  function preferences(value) {
    const v = value || {};
    return {
      uiScale: range(v.uiScale, 1, 6),
      sceneScale: range(v.sceneScale, 1, 5),
      widthPx: range(v.widthPx, 1, 100000)
    };
  }

  function measure(display, preferred, baseWidth = 980) {
    const dpr = display.scaleFactor || 1;
    const physicalHeight = Math.round(display.size.height * dpr);
    const autoScale = physicalHeight >= 2160 ? 4 : physicalHeight >= 1440 ? 3 : physicalHeight >= 1080 ? 2 : 1;
    const { uiScale: manualUI, sceneScale: manualScene, widthPx: manualWidth } = preferences(preferred);
    const uiScale = manualUI || autoScale;
    const sceneScale = manualScene || autoScale;
    const maxWidth = Math.max(1, Math.floor(display.workArea.width * dpr));
    const minWidth = Math.min(maxWidth, 250 * sceneScale);
    const widthPx = clamp(manualWidth || Math.round(baseWidth * dpr), minWidth, maxWidth);
    const width = clamp(Math.round(widthPx / dpr), 1, display.workArea.width);
    const height = clamp(Math.ceil(Math.max(300, 142 * uiScale / dpr, 130 * sceneScale / dpr)), 1, display.workArea.height);
    return {uiScale, sceneScale, widthPx, minWidth, maxWidth, width, height, dpr, autoScale};
  }

  function place(area, width, height, x, y, dpr = 1) {
    const bottom = area.y + area.height - height;
    const nextY = Math.max(area.y, Math.min(y, bottom));
    return [
      Math.round(clamp(x, area.x, Math.max(area.x, area.x + area.width - width))),
      Math.round(bottom - nextY <= 10 / dpr ? bottom : nextY)
    ];
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { preferences, measure, place };
    return;
  }

  const pasture = document.getElementById('pasture');
  const settings = document.getElementById('settings');
  if (!pasture || !settings) return;
  const desktop = window.desktop?.getWindowLayout ? window.desktop : null;
  const key = 'waguan-window-settings-v1';
  let stored = preferences(null);
  if (!desktop) {
    try { stored = preferences(JSON.parse(localStorage.getItem(key))); } catch {}
  }

  function browserLayout() {
    const size = { width: Math.max(1, Math.floor(innerWidth * .96)), height: innerHeight };
    return measure({ workArea: size, size: {height: screen.height || innerHeight}, scaleFactor: devicePixelRatio || 1 }, stored, Math.min(1060, size.width));
  }

  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  function scaleRow(label, max) {
    const row = make('label');
    row.className = 'wc-row';
    const select = make('select');
    for (let i = 1; i <= max; i++) {
      const option = make('option', i + '×');
      option.value = String(i);
      select.append(option);
    }
    row.append(make('span', label), select);
    return {row, select};
  }

  const mainUI = scaleRow('界面倍率', 6);
  const entry = make('button', '调整牧场');
  entry.id = 'window-adjust';
  entry.setAttribute('aria-expanded', 'false');
  entry.setAttribute('aria-controls', 'window-adjust-panel');
  settings.insertBefore(mainUI.row, settings.querySelector('#hide'));
  settings.insertBefore(entry, settings.querySelector('#hide'));
  const panel = make('section');
  panel.id = 'window-adjust-panel';
  panel.className = 'paper wc-panel';
  panel.setAttribute('aria-labelledby', 'wc-title');
  panel.hidden = true;
  const title = make('h2', '调整牧场');
  title.id = 'wc-title';
  const close = make('button', '×');
  close.className = 'close';
  close.setAttribute('aria-label', '关闭窗口设置');
  const ui = scaleRow('界面倍率', 5);
  const scene = scaleRow('相机倍率', 5);
  const inherited = make('option', '6×（主设置）');
  inherited.value = '6';
  inherited.disabled = true;
  inherited.hidden = true;
  ui.select.append(inherited);
  const widthLabel = make('label');
  widthLabel.className = 'wc-width-label';
  const widthText = make('output');
  const slider = make('input');
  slider.type = 'range';
  slider.step = '1';
  slider.id = 'wc-width';
  widthLabel.htmlFor = slider.id;
  widthText.setAttribute('for', slider.id);
  widthLabel.append(make('span', '牧场宽度'), widthText);
  const reset = make('button', '恢复自动设置');
  reset.className = 'wc-reset';
  const widthGroup = make('div');
  widthGroup.className = 'wc-width';
  widthGroup.append(widthLabel, slider);
  panel.append(title, close, ui.row, scene.row, widthGroup, reset);
  pasture.append(panel);

  let current;
  function reflect(layout) {
    current = layout;
    mainUI.select.value = ui.select.value = String(layout.uiScale);
    scene.select.value = String(layout.sceneScale);
    slider.min = String(layout.minWidth);
    slider.max = String(layout.maxWidth);
    slider.value = String(layout.widthPx);
    slider.disabled = layout.minWidth === layout.maxWidth;
    widthText.value = layout.widthPx + ' px';
    const style = pasture.style;
    style.setProperty('--wc-ui', layout.uiScale / (2 * layout.dpr));
    style.setProperty('--wc-scene', layout.sceneScale / (2 * layout.dpr));
    if (!desktop) style.setProperty('--wc-width', layout.width + 'px');
    pasture.classList.add('wc-ready');
    fitPanels();
  }

  function fitPanels() {
    if (!current) return;
    const rect = pasture.getBoundingClientRect();
    const uiFactor = current.uiScale / (2 * current.dpr);
    pasture.style.setProperty('--wc-panel-w', Math.max(1, (rect.width - 10) / uiFactor) + 'px');
    pasture.style.setProperty('--wc-panel-h', Math.max(1, (rect.height - 12) / uiFactor) + 'px');
    const settingsBottom = Math.min(rect.height * .4, 103 * current.sceneScale / (2 * current.dpr));
    pasture.style.setProperty('--wc-menu-bottom', (settingsBottom / uiFactor) + 'px');
    pasture.style.setProperty('--wc-menu-h', Math.max(1, (rect.height - settingsBottom - 6) / uiFactor) + 'px');
  }

  async function change(patch) {
    if (desktop) {
      reflect(await desktop.setWindowLayout(patch));
    } else {
      stored = preferences(patch === null ? null : { ...stored, ...patch });
      try { localStorage.setItem(key, JSON.stringify(stored)); } catch {}
      reflect(browserLayout());
    }
  }
  mainUI.select.onchange = () => change({uiScale: Number(mainUI.select.value)});
  ui.select.onchange = () => change({uiScale: Number(ui.select.value)});
  scene.select.onchange = () => change({sceneScale: Number(scene.select.value)});
  slider.oninput = () => { widthText.value = slider.value + ' px'; };
  slider.onchange = () => change({widthPx: Number(slider.value)});
  reset.onclick = () => change(null);

  function showPanel(open, focusMenu = false) {
    panel.hidden = !open;
    entry.setAttribute('aria-expanded', String(open));
    if (open) {
      settings.hidden = true;
      document.getElementById('menu')?.setAttribute('aria-expanded', 'false');
      ui.select.focus();
    } else if (focusMenu) document.getElementById('menu')?.focus();
  }
  entry.onclick = () => showPanel(true);
  close.onclick = () => showPanel(false, true);
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !panel.contains(e.target) && !entry.contains(e.target)) showPanel(false);
  });
  document.addEventListener('click', e => {
    if (!panel.hidden && e.target.closest('#menu,#open-card,#handle')) showPanel(false);
  });
  document.addEventListener('keydown', e => {
    if (!panel.hidden && e.key === 'Escape') showPanel(false, true);
  });
  if (desktop) {
    desktop.onWindowLayoutChanged(reflect);
    desktop.getWindowLayout().then(reflect);
  } else {
    reflect(browserLayout());
    window.addEventListener('resize', () => reflect(browserLayout()));
  }
  new ResizeObserver(fitPanels).observe(pasture);
})();
