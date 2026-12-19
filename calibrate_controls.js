/**
 * 模板精校工作台 V2 - Inspector 原子控件工厂
 *
 * 职责：
 * 1. 构建统一的表单控件（number / text / select / checkbox / slider / box4 / color / fill / shadow）。
 * 2. 所有可交互控件统一支持 focusKey，保证 Inspector 重建后焦点精准恢复。
 * 3. 输入类控件在 focus→input 周期内仅推一次 Undo 快照，防止撤销栈膨胀。
 */

import {
  BOX4_SIDES,
  NUM_RANGES,
  SELECT_OPTIONS,
  createDefaultGradientStops,
} from './calibrate_schema.js';

export function normalizeHexColor(c, fallback = '#ffffff') {
  if (!c || typeof c !== 'string') return fallback;
  const s = c.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return fallback;
}

export function createGrid() {
  const g = document.createElement('div');
  g.className = 'cal-insp-grid';
  return g;
}

export function createSubHeader(text) {
  const h = document.createElement('div');
  h.className = 'cal-insp-subhead';
  const s = document.createElement('span');
  s.textContent = text;
  h.appendChild(s);
  return h;
}

export function createInspectorControls({
  pushSnapshot,
  setDirty,
  renderCalCanvas,
  renderInspectorUI,
  onAfterMutate,
}) {
  const applyChange = (fn, recordUndo = true) => {
    if (recordUndo) pushSnapshot();
    fn();
    setDirty(true);
    renderCalCanvas();
    onAfterMutate?.();
  };

  const makeField = (labelText, inputEl) => {
    const wrap = document.createElement('div');
    wrap.className = 'cal-insp-field';
    const lbl = document.createElement('label');
    lbl.textContent = labelText;
    wrap.append(lbl, inputEl);
    return wrap;
  };

  const bindRangeUndo = (el, getValue, onApply) => {
    let pushed = false;
    el.addEventListener('focus', () => { pushed = false; });
    el.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      onApply(getValue());
    });
  };

  const makeNumInput = (val, range, onInput, focusKey) => {
    const { step, min, max } = range;
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.step = String(step);
    if (min !== undefined) inp.min = String(min);
    if (max !== undefined) inp.max = String(max);
    inp.value = String(val ?? 0);
    if (focusKey) inp.dataset.inspFocusKey = focusKey;

    const clamp = (raw) => {
      let n = parseFloat(raw);
      if (Number.isNaN(n)) return null;
      if (min !== undefined) n = Math.max(min, n);
      if (max !== undefined) n = Math.min(max, n);
      return n;
    };

    bindRangeUndo(inp, () => clamp(inp.value), (n) => {
      if (n === null) return;
      applyChange(() => onInput(n), false);
    });
    inp.addEventListener('blur', () => {
      const n = clamp(inp.value);
      if (n !== null) inp.value = String(n);
    });
    return inp;
  };

  const makeTextInput = (val, onInput, focusKey) => {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = String(val ?? '');
    if (focusKey) inp.dataset.inspFocusKey = focusKey;
    bindRangeUndo(inp, () => inp.value, (v) => applyChange(() => onInput(v), false));
    return inp;
  };

  const makeSelect = (options, val, onChange, focusKey) => {
    const sel = document.createElement('select');
    if (focusKey) sel.dataset.inspFocusKey = focusKey;
    for (const [v, label] of options) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = label;
      sel.appendChild(opt);
    }
    sel.value = String(val ?? options[0]?.[0] ?? '');
    sel.addEventListener('change', () => applyChange(() => onChange(sel.value)));
    return sel;
  };

  const makeCheckbox = (label, checked, onChange, focusKey) => {
    const lbl = document.createElement('label');
    lbl.className = 'cal-check';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(checked);
    if (focusKey) chk.dataset.inspFocusKey = focusKey;
    chk.addEventListener('change', () => applyChange(() => onChange(chk.checked)));
    lbl.append(chk, label);
    return lbl;
  };

  const makeColorAlphaControl = (colorVal, alphaVal, onColor, onAlpha, keyPrefix = 'color') => {
    const row = document.createElement('div');
    row.className = 'cal-color-row';
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = normalizeHexColor(colorVal, '#ffffff');
    picker.dataset.inspFocusKey = `${keyPrefix}_picker`;

    const hexInp = makeTextInput(picker.value, (v) => {
      if (/^#[0-9a-fA-F]{6}$/.test(v.trim())) picker.value = v.trim();
      onColor(v.trim());
    }, `${keyPrefix}_hex`);
    hexInp.style.flex = '1';

    bindRangeUndo(picker, () => picker.value, (c) => {
      hexInp.value = c;
      applyChange(() => onColor(c), false);
    });
    row.append(picker, hexInp);

    if (onAlpha) {
      const aInp = makeNumInput(alphaVal ?? 1, NUM_RANGES.alpha, onAlpha, `${keyPrefix}_alpha`);
      aInp.style.width = '54px';
      aInp.title = '透明度 0~1';
      row.append(aInp);
    }
    return row;
  };

  const makeFillEditor = (parentEl, fillObj, { allowNone = false, keyPrefix = 'fill' } = {}) => {
    if (!fillObj) return;
    const typeOpts = allowNone ? SELECT_OPTIONS.fillModeAll : SELECT_OPTIONS.fillModeSolidGrad;
    parentEl.append(
      makeField('填充模式', makeSelect(typeOpts, fillObj.type || 'solid', (v) => {
        fillObj.type = v;
        if (v === 'linearGradient' && (!Array.isArray(fillObj.stops) || fillObj.stops.length < 2)) {
          fillObj.gradientAngle = fillObj.gradientAngle ?? 90;
          fillObj.stops = createDefaultGradientStops(fillObj);
        }
        renderInspectorUI();
      }, `${keyPrefix}_type`))
    );

    if (fillObj.type === 'solid') {
      parentEl.append(
        makeField('颜色与透明度', makeColorAlphaControl(
          fillObj.color,
          fillObj.alpha ?? 1,
          (c) => { fillObj.color = c; },
          (a) => { fillObj.alpha = a; },
          `${keyPrefix}_solid`
        ))
      );
    } else if (fillObj.type === 'linearGradient') {
      parentEl.append(
        makeField('渐变角度 (°)', makeNumInput(
          fillObj.gradientAngle ?? 90,
          NUM_RANGES.gradientAngle,
          (n) => { fillObj.gradientAngle = n; },
          `${keyPrefix}_angle`
        ))
      );
      (fillObj.stops || []).forEach((stop, sIdx) => {
        const stopRow = document.createElement('div');
        stopRow.className = 'cal-stop-row';
        const posInp = makeNumInput(stop.pos ?? 0, NUM_RANGES.gradientPos, (n) => { stop.pos = n; }, `${keyPrefix}_s${sIdx}_pos`);
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = normalizeHexColor(stop.color, '#ffffff');
        picker.dataset.inspFocusKey = `${keyPrefix}_s${sIdx}_color`;
        bindRangeUndo(picker, () => picker.value, (c) => {
          stop.color = c;
          applyChange(() => {}, false);
        });
        const label = document.createElement('span');
        label.style.fontSize = '11px';
        label.style.color = '#94a3b8';
        label.textContent = `色标 ${sIdx + 1}`;
        const alphaInp = makeNumInput(stop.alpha ?? 1, NUM_RANGES.alpha, (n) => { stop.alpha = n; }, `${keyPrefix}_s${sIdx}_alpha`);
        stopRow.append(posInp, picker, label, alphaInp);
        parentEl.append(stopRow);
      });
    }
  };

  const makeShadowEditor = (parentEl, shadowObj, keyPrefix = 'shadow') => {
    if (!shadowObj) return;
    parentEl.append(
      makeCheckbox('启用外阴影', shadowObj.enabled, (v) => {
        shadowObj.enabled = v;
        renderInspectorUI();
      }, `${keyPrefix}_enabled`)
    );
    if (!shadowObj.enabled) return;

    const sg = createGrid();
    sg.append(
      makeField('阴影颜色与透明度', makeColorAlphaControl(
        shadowObj.color || '#000000',
        shadowObj.alpha ?? 0.35,
        (c) => { shadowObj.color = c; },
        (a) => { shadowObj.alpha = a; },
        `${keyPrefix}_color`
      )),
      makeField('模糊半径 Blur', makeNumInput(shadowObj.blur ?? 8, NUM_RANGES.shadowBlur, (n) => { shadowObj.blur = n; }, `${keyPrefix}_blur`)),
      makeField('阴影偏移 X', makeNumInput(shadowObj.offsetX ?? 0, NUM_RANGES.shadowOffset, (n) => { shadowObj.offsetX = n; }, `${keyPrefix}_ox`)),
      makeField('阴影偏移 Y', makeNumInput(shadowObj.offsetY ?? 2, NUM_RANGES.shadowOffset, (n) => { shadowObj.offsetY = n; }, `${keyPrefix}_oy`))
    );
    parentEl.appendChild(sg);
  };

  const makeSliderNumber = (val, range, onInput, focusKey) => {
    const { step, min, max } = range;
    const row = document.createElement('div');
    row.className = 'cal-slider-row';
    const rangeEl = document.createElement('input');
    rangeEl.type = 'range';
    rangeEl.step = String(step);
    rangeEl.min = String(min);
    rangeEl.max = String(max);
    rangeEl.value = String(val ?? 0);
    if (focusKey) rangeEl.dataset.inspFocusKey = `${focusKey}_slider`;

    const num = makeNumInput(val, range, (n) => {
      rangeEl.value = String(n);
      onInput(n);
    }, focusKey);

    let pushed = false;
    rangeEl.addEventListener('pointerdown', () => { pushed = false; });
    rangeEl.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      const n = parseFloat(rangeEl.value);
      num.value = String(n);
      if (!Number.isNaN(n)) applyChange(() => onInput(n), false);
    });
    row.append(rangeEl, num);
    return row;
  };

  const makeBox4 = (obj, onUpdate, keyPrefix = 'box4') => {
    const wrap = document.createElement('div');
    wrap.className = 'cal-box4';
    for (const [k, lbl] of BOX4_SIDES) {
      const cell = document.createElement('div');
      cell.className = 'cal-box4-cell';
      const s = document.createElement('span');
      s.textContent = lbl;
      const inp = makeNumInput(obj?.[k] ?? 0, NUM_RANGES.box4, (n) => onUpdate(k, n), `${keyPrefix}_${k}`);
      cell.append(s, inp);
      wrap.appendChild(cell);
    }
    return wrap;
  };

  return {
    applyChange,
    makeField,
    makeNumInput,
    makeTextInput,
    makeSelect,
    makeCheckbox,
    makeColorAlphaControl,
    makeFillEditor,
    makeShadowEditor,
    makeSliderNumber,
    makeBox4,
  };
}
