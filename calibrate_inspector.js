/**
 * 模板精校工作台 V2 - 单元素属性面板（Inspector）编排层
 *
 * 依赖方向：calibrate_inspector.js → calibrate_controls.js → calibrate_schema.js（单向无环）
 */

import {
  CONTENT_SECTION_META,
  DEFAULT_SECTION_OPEN,
  NUM_RANGES,
  SELECT_OPTIONS,
  TYPE_LABEL_ZH,
  createDefaultBorder,
  createDefaultBox4,
  createDefaultFill,
  createDefaultPattern,
  createDefaultShadow,
  createDefaultSizing,
  createDefaultStroke,
  getOptionLabel,
} from './calibrate_schema.js';
import {
  createGrid,
  createInspectorControls,
  createSubHeader,
} from './calibrate_controls.js';

export function createInspectorRenderer(deps) {
  const {
    getContainer,
    getScrollContainer,
    getSelectedNodeInfo,
    collectForbiddenTargetIds,
    flattenAllNodes,
    pushSnapshot,
    setDirty,
    renderCalCanvas,
    renderTreeUI,
    showToast,
    compressImageFileToDataUrl,
    preloadTemplateAssets,
    getTemplateV2,
  } = deps;

  const sectionOpenState = { ...DEFAULT_SECTION_OPEN };
  let hintEls = {};

  function computeHints(node, depth) {
    const s = node.sizing || {};
    const layoutParts = [];
    if (depth === 0 && node.layoutMode === 'anchor') {
      layoutParts.push(getOptionLabel(SELECT_OPTIONS.anchorPoint, node.anchor?.point || 'bottom-left'));
    }
    if ((node.nudgeX || 0) !== 0 || (node.nudgeY || 0) !== 0) {
      layoutParts.push(`偏移 ${node.nudgeX || 0},${node.nudgeY || 0}`);
    }
    if (s.widthMode && s.widthMode !== 'auto') {
      layoutParts.push(`宽:${getOptionLabel(SELECT_OPTIONS.widthMode, s.widthMode)}`);
    }
    const contentMeta = CONTENT_SECTION_META[node.type] || CONTENT_SECTION_META.fallback;
    return {
      basic: node.visible === false ? '已隐藏' : '显示中',
      layout: layoutParts.join(' · ') || '默认自适应',
      content: contentMeta.hint,
      appearance: `透明度 ${Math.round((node.opacity ?? 1) * 100)}%`,
      expose: node.exposeToggle ? '已暴露' : '可选',
    };
  }

  function refreshSectionHints() {
    const info = getSelectedNodeInfo();
    if (!info) return;
    const hints = computeHints(info.node, info.depth);
    for (const [k, el] of Object.entries(hintEls)) {
      if (el && hints[k] !== undefined) el.textContent = hints[k];
    }
  }

  function createSection(key, title, hintText) {
    const det = document.createElement('details');
    det.className = 'card cal-insp-details';
    det.dataset.sectionKey = key;
    const targetOpen = sectionOpenState[key] ?? Boolean(DEFAULT_SECTION_OPEN[key]);
    det.open = targetOpen;

    // 仅记录与初始目标状态不同的切换（规避浏览器对 det.open 赋值异步派发 toggle 的竞态）
    let ready = false;
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(() => { ready = true; });
    } else {
      ready = true;
    }
    det.addEventListener('toggle', () => {
      if (!ready && det.open === targetOpen) return;
      if (sectionOpenState[key] !== det.open) {
        sectionOpenState[key] = det.open;
      }
    });

    const sum = document.createElement('summary');
    const left = document.createElement('span');
    left.className = 'cal-insp-summary-title';
    left.textContent = title;

    const right = document.createElement('span');
    right.className = 'cal-insp-summary-meta';
    const hintSpan = document.createElement('span');
    hintSpan.className = 'cal-insp-summary-hint';
    hintSpan.textContent = hintText || '';
    const chevron = document.createElement('span');
    chevron.className = 'cal-insp-chevron';
    chevron.textContent = '▾';
    right.append(hintSpan, chevron);
    sum.append(left, right);

    const body = document.createElement('div');
    body.className = 'cal-insp-details-body';
    det.append(sum, body);
    hintEls[key] = hintSpan;
    return { det, body };
  }

  function renderInspectorUI() {
    const container = getContainer();
    if (!container) return;

    const scrollEl = getScrollContainer?.() || container.parentElement;
    const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
    const activeKey = document.activeElement?.dataset?.inspFocusKey || null;

    hintEls = {};
    container.innerHTML = '';

    const info = getSelectedNodeInfo();
    if (!info) {
      const empty = document.createElement('div');
      empty.className = 'cal-insp-empty';
      empty.textContent = '点击左侧画布水印元素（直接拖拽可微调位置，Alt+点击穿透），或在上方结构树选择节点';
      container.appendChild(empty);
      return;
    }

    const { node, depth } = info;
    const hints = computeHints(node, depth);
    const ctx = createInspectorControls({
      pushSnapshot,
      setDirty,
      renderCalCanvas,
      renderInspectorUI,
      onAfterMutate: refreshSectionHints,
    });

    container.appendChild(buildNodeHeader(node, depth));
    const bindings = node.runtimeBindings || {};
    const bindingKeys = Object.keys(bindings);
    if (bindingKeys.length > 0) {
      container.appendChild(buildBindingBanner(node, bindingKeys, bindings, ctx, renderInspectorUI, showToast));
    }

    const basicSec = createSection('basic', '1. 基础与显隐', hints.basic);
    renderBasicSection(basicSec.body, node, ctx, renderTreeUI);

    const layoutSec = createSection('layout', '2. 位置与尺寸', hints.layout);
    renderLayoutSection(layoutSec.body, node, depth, ctx, renderInspectorUI, collectForbiddenTargetIds, flattenAllNodes);

    const contentMeta = CONTENT_SECTION_META[node.type] || CONTENT_SECTION_META.fallback;
    const contentSec = createSection('content', `3. ${contentMeta.title}`, hints.content);
    renderContentSection(contentSec.body, node, ctx, {
      flattenAllNodes,
      compressImageFileToDataUrl,
      preloadTemplateAssets,
      getTemplateV2,
      pushSnapshot,
      setDirty,
      renderCalCanvas,
      renderInspectorUI,
      showToast,
    });

    const appearanceSec = createSection('appearance', '4. 外观与特效', hints.appearance);
    renderAppearanceSection(appearanceSec.body, node, ctx, renderInspectorUI);

    const exposeSec = createSection('expose', '5. 主页交互暴露', hints.expose);
    exposeSec.body.appendChild(
      ctx.makeField('主页快捷显隐开关文案（留空不显示）', ctx.makeTextInput(node.exposeToggle || '', (v) => {
        node.exposeToggle = v;
      }, 'expose_toggle'))
    );

    container.append(basicSec.det, layoutSec.det, contentSec.det, appearanceSec.det, exposeSec.det);

    if (scrollEl) scrollEl.scrollTop = prevScrollTop;
    if (activeKey) {
      const target = container.querySelector(`[data-insp-focus-key="${activeKey}"]`);
      if (target && typeof target.focus === 'function') {
        try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
      }
    }
  }

  function syncNudgeInputs() {
    const container = getContainer();
    const info = getSelectedNodeInfo();
    if (!container || !info) return;
    const nx = container.querySelector('[data-insp-focus-key="nudge_x"]');
    const ny = container.querySelector('[data-insp-focus-key="nudge_y"]');
    if (nx && ny) {
      nx.value = String(info.node.nudgeX ?? 0);
      ny.value = String(info.node.nudgeY ?? 0);
      refreshSectionHints();
      return;
    }
    renderInspectorUI();
  }

  return { renderInspectorUI, syncNudgeInputs };
}

function buildNodeHeader(node, depth) {
  const head = document.createElement('div');
  head.className = 'cal-insp-node-head';
  const left = document.createElement('div');
  left.className = 'cal-insp-node-head-left';
  const badge = document.createElement('span');
  badge.className = `cal-tree-type type-${node.type}`;
  badge.textContent = TYPE_LABEL_ZH[node.type] || node.type;
  const name = document.createElement('strong');
  name.className = 'cal-insp-node-name';
  name.textContent = node.name || node.id;
  left.append(badge, name);
  const meta = document.createElement('span');
  meta.className = 'cal-insp-node-id';
  meta.textContent = `第 ${depth + 1} 层 · ${node.id}`;
  head.append(left, meta);
  return head;
}

function buildBindingBanner(node, bindingKeys, bindings, ctx, renderInspectorUI, showToast) {
  const banner = document.createElement('div');
  banner.className = 'cal-binding-banner';
  const txt = document.createElement('span');
  txt.textContent = `受主页运行态绑定控制: ${bindingKeys.map((k) => `${k}←${bindings[k].stateKey}`).join(' · ')}`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-sm btn-ghost';
  btn.style.cssText = 'padding:2px 6px;font-size:11px;color:#fcd34d;flex-shrink:0;';
  btn.textContent = '解除绑定';
  btn.addEventListener('click', () => {
    ctx.applyChange(() => { node.runtimeBindings = {}; });
    renderInspectorUI();
    showToast('已解除运行态绑定，当前节点完全由静态参数控制');
  });
  banner.append(txt, btn);
  return banner;
}

function renderBasicSection(body, node, ctx, renderTreeUI) {
  const g = createGrid();
  const flags = document.createElement('div');
  flags.className = 'inline-row';
  flags.style.paddingTop = '4px';
  flags.append(
    ctx.makeCheckbox('显示', node.visible !== false, (v) => { node.visible = v; renderTreeUI(); }, 'visible_chk'),
    ctx.makeCheckbox('空时折叠', node.collapseWhenEmpty !== false, (v) => { node.collapseWhenEmpty = v; }, 'collapse_empty_chk')
  );
  g.append(
    ctx.makeField('节点名称', ctx.makeTextInput(node.name, (v) => { node.name = v; renderTreeUI(); }, 'node_name')),
    ctx.makeField('显隐策略', flags)
  );
  body.appendChild(g);
}

function renderLayoutSection(body, node, depth, ctx, renderInspectorUI, collectForbiddenTargetIds, flattenAllNodes) {
  const nudgeHeader = createSubHeader('视觉微调 Nudge（不推挤兄弟）');
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-sm btn-ghost';
  resetBtn.style.cssText = 'padding:1px 6px;font-size:11px;';
  resetBtn.textContent = '归零';
  resetBtn.addEventListener('click', () => {
    ctx.applyChange(() => { node.nudgeX = 0; node.nudgeY = 0; });
    renderInspectorUI();
  });
  nudgeHeader.appendChild(resetBtn);

  const nudgeGrid = createGrid();
  nudgeGrid.append(
    ctx.makeField('水平 X (u)', ctx.makeNumInput(node.nudgeX ?? 0, NUM_RANGES.nudge, (n) => { node.nudgeX = n; }, 'nudge_x')),
    ctx.makeField('垂直 Y (u)', ctx.makeNumInput(node.nudgeY ?? 0, NUM_RANGES.nudge, (n) => { node.nudgeY = n; }, 'nudge_y'))
  );
  body.append(nudgeHeader, nudgeGrid, createSubHeader('布局定位与外边距 Margin（参与推挤）'));

  if (depth === 0 && node.layoutMode === 'anchor') {
    body.appendChild(ctx.makeField('画布锚点', ctx.makeSelect(
      SELECT_OPTIONS.anchorPoint,
      node.anchor?.point || 'bottom-left',
      (v) => {
        if (!node.anchor) node.anchor = { refTarget: 'canvas', point: v };
        node.anchor.point = v;
      },
      'anchor_point'
    )));
  }
  body.appendChild(ctx.makeField('外边距 Margin (u)', ctx.makeBox4(node.margin, (k, n) => {
    if (!node.margin) node.margin = createDefaultBox4();
    node.margin[k] = n;
  }, 'margin')));

  body.appendChild(createSubHeader('尺寸模式与防抖锁宽'));
  const s = node.sizing || (node.sizing = createDefaultSizing());
  const sizeGrid = createGrid();
  sizeGrid.append(
    ctx.makeField('宽度模式', ctx.makeSelect(SELECT_OPTIONS.widthMode, s.widthMode || 'auto', (v) => { s.widthMode = v; renderInspectorUI(); }, 'width_mode')),
    ctx.makeField('高度模式', ctx.makeSelect(SELECT_OPTIONS.heightMode, s.heightMode || 'auto', (v) => { s.heightMode = v; renderInspectorUI(); }, 'height_mode'))
  );
  body.appendChild(sizeGrid);

  const extra = createGrid();
  if (s.widthMode === 'fixed') extra.append(ctx.makeField('固定宽度 (u)', ctx.makeNumInput(s.fixedWidth ?? 100, NUM_RANGES.fixedSize, (n) => { s.fixedWidth = n; }, 'fixed_w')));
  if (s.heightMode === 'fixed') extra.append(ctx.makeField('固定高度 (u)', ctx.makeNumInput(s.fixedHeight ?? 40, NUM_RANGES.fixedSize, (n) => { s.fixedHeight = n; }, 'fixed_h')));
  if (s.widthMode === 'refSample') {
    extra.append(
      ctx.makeField('锁宽样本串', ctx.makeTextInput(node.refSampleText || '00:00', (v) => { node.refSampleText = v; }, 'ref_sample')),
      ctx.makeField('槽内对齐', ctx.makeSelect(SELECT_OPTIONS.slotAlign, node.slotAlign || 'center', (v) => { node.slotAlign = v; }, 'slot_align'))
    );
  }
  if (s.widthMode === 'monospaceGrid') {
    extra.append(ctx.makeField('等宽步进比', ctx.makeNumInput(node.monoCellRatio ?? 0.62, NUM_RANGES.monoCellRatio, (n) => { node.monoCellRatio = n; }, 'mono_ratio')));
  }
  if (s.widthMode === 'matchTarget' || s.heightMode === 'matchTarget' || (node.type === 'image' && node.fitMode === 'matchTargetWidth')) {
    const forbidden = collectForbiddenTargetIds(node.id);
    const targets = flattenAllNodes().filter((n) => !forbidden.has(n.id)).map((n) => [n.id, `${n.name} (${n.id})`]);
    extra.append(
      ctx.makeField('对齐目标节点（已防环）', ctx.makeSelect([['', '-- 无 --'], ...targets], s.matchTargetId || '', (v) => { s.matchTargetId = v; }, 'match_target')),
      ctx.makeField('兜底宽度 (u)', ctx.makeNumInput(s.fallbackWidth ?? 138, NUM_RANGES.fallbackWidth, (n) => { s.fallbackWidth = n; }, 'fallback_w'))
    );
  }
  if (extra.children.length > 0) body.appendChild(extra);
}

function renderContentSection(body, node, ctx, deps) {
  if (node.type === 'group' || node.type === 'box') {
    const g = createGrid();
    g.append(
      ctx.makeField('排布方向', ctx.makeSelect(SELECT_OPTIONS.direction, node.direction || 'column-up', (v) => { node.direction = v; }, 'direction')),
      ctx.makeField('交叉轴对齐', ctx.makeSelect(SELECT_OPTIONS.alignItems, node.alignItems || 'left', (v) => { node.alignItems = v; }, 'align_items'))
    );
    body.append(g, ctx.makeField('子项间距 Gap (u)', ctx.makeSliderNumber(node.gap ?? 0, NUM_RANGES.gap, (n) => { node.gap = n; }, 'gap')));
    if (node.type === 'box') {
      body.append(
        createSubHeader('盒模型'),
        ctx.makeField('内边距 Padding (u)', ctx.makeBox4(node.padding, (k, n) => {
          if (!node.padding) node.padding = createDefaultBox4();
          node.padding[k] = n;
        }, 'padding')),
        ctx.makeField('圆角 Radius (u)', ctx.makeSliderNumber(node.radius ?? 12, NUM_RANGES.radius, (n) => { node.radius = n; }, 'radius'))
      );
    }
    return;
  }

  if (node.type === 'text') {
    body.appendChild(createSubHeader('数据来源'));
    const dataGrid = createGrid();
    dataGrid.append(
      ctx.makeField('绑定字段', ctx.makeSelect(SELECT_OPTIONS.bindField, node.bindField || 'static', (v) => { node.bindField = v; deps.renderInspectorUI(); }, 'bind_field')),
      ctx.makeField('默认 / 静态文本', ctx.makeTextInput(node.textValue || '', (v) => { node.textValue = v; }, 'text_value'))
    );
    body.appendChild(dataGrid);
    if (node.bindField === 'date') {
      body.appendChild(ctx.makeField('日期分隔符样式', ctx.makeSelect(SELECT_OPTIONS.dateDotStyle, node.dateDotStyle || 'square', (v) => { node.dateDotStyle = v; }, 'date_dot')));
    }
    body.appendChild(createSubHeader('字体与排版'));
    const fontGrid = createGrid();
    fontGrid.append(
      ctx.makeField('字体族', ctx.makeSelect(SELECT_OPTIONS.fontFamily, node.fontFamily || 'misans', (v) => { node.fontFamily = v; }, 'font_family')),
      ctx.makeField('字重 (300~900)', ctx.makeNumInput(node.fontWeight ?? 500, NUM_RANGES.fontWeight, (n) => { node.fontWeight = n; }, 'font_weight'))
    );
    body.append(
      fontGrid,
      ctx.makeField('字号 (u)', ctx.makeSliderNumber(node.fontSize ?? 32, NUM_RANGES.fontSize, (n) => { node.fontSize = n; }, 'font_size')),
      ctx.makeField('横向比例 ScaleX', ctx.makeSliderNumber(node.scaleX ?? 1, NUM_RANGES.scaleX, (n) => { node.scaleX = n; }, 'scale_x')),
      ctx.makeField('字间距 Tracking', ctx.makeSliderNumber(node.tracking ?? 0, NUM_RANGES.tracking, (n) => { node.tracking = n; }, 'tracking')),
      ctx.makeCheckbox('垂直光学居中 (opticalVerticalCenter)', node.opticalVerticalCenter, (v) => { node.opticalVerticalCenter = v; }, 'optical_center')
    );
    if (node.multiline) {
      const mg = createGrid();
      mg.append(
        ctx.makeField('每行视觉字数', ctx.makeNumInput(node.maxVisualUnitsPerLine ?? 19, NUM_RANGES.maxVisualUnits, (n) => { node.maxVisualUnitsPerLine = n; }, 'max_units')),
        ctx.makeField('行距 LineStep', ctx.makeNumInput(node.lineStep ?? 51, NUM_RANGES.lineStep, (n) => { node.lineStep = n; }, 'line_step'))
      );
      body.append(createSubHeader('多行折行'), mg);
    }
    return;
  }

  if (node.type === 'line') {
    const g = createGrid();
    g.append(
      ctx.makeField('方向', ctx.makeSelect(SELECT_OPTIONS.lineOrientation, node.orientation || 'vertical', (v) => { node.orientation = v; }, 'line_orient')),
      ctx.makeField('粗细 Thickness (u)', ctx.makeNumInput(node.thickness ?? 6, NUM_RANGES.lineThickness, (n) => { node.thickness = n; }, 'line_thick')),
      ctx.makeField('首端修剪 startTrim', ctx.makeNumInput(node.startTrim ?? 0, NUM_RANGES.lineTrim, (n) => { node.startTrim = n; }, 'line_start')),
      ctx.makeField('尾端修剪 endTrim', ctx.makeNumInput(node.endTrim ?? 0, NUM_RANGES.lineTrim, (n) => { node.endTrim = n; }, 'line_end'))
    );
    body.appendChild(g);
    return;
  }

  if (node.type === 'image') {
    const others = deps.flattenAllNodes().filter((n) => n.id !== node.id).map((n) => [n.id, `${n.name} (${n.id})`]);
    const g = createGrid();
    g.append(
      ctx.makeField('图片来源', ctx.makeSelect(SELECT_OPTIONS.imageSource, node.sourceType || 'upload', (v) => { node.sourceType = v; deps.renderInspectorUI(); }, 'img_source')),
      ctx.makeField('适配模式', ctx.makeSelect(SELECT_OPTIONS.imageFitMode, node.fitMode || 'fitBox', (v) => { node.fitMode = v; deps.renderInspectorUI(); }, 'img_fit')),
      ctx.makeField('最大宽 maxW (u)', ctx.makeNumInput(node.maxW ?? 300, NUM_RANGES.imageMaxSize, (n) => { node.maxW = n; }, 'img_mw')),
      ctx.makeField('最大高 maxH (u)', ctx.makeNumInput(node.maxH ?? 180, NUM_RANGES.imageMaxSize, (n) => { node.maxH = n; }, 'img_mh')),
      ctx.makeField('缩放 Scale', ctx.makeNumInput(node.scale ?? 1, NUM_RANGES.imageScale, (n) => { node.scale = n; }, 'img_scale')),
      ctx.makeField('互斥隐藏节点', ctx.makeSelect([['', '-- 无 --'], ...others], node.exclusiveNodeId || '', (v) => { node.exclusiveNodeId = v; }, 'img_excl'))
    );
    body.appendChild(g);
    if (node.sourceType !== 'builtinIcon') appendImageUploadButton(body, node, deps);
  }
}

function appendImageUploadButton(body, node, deps) {
  const upBtn = document.createElement('button');
  upBtn.type = 'button';
  upBtn.className = 'btn btn-sm btn-primary';
  upBtn.textContent = node.assetId ? '更换图片资源（已内嵌）' : '上传并内嵌图片到模板';
  const upInp = document.createElement('input');
  upInp.type = 'file';
  upInp.accept = 'image/*';
  upInp.className = 'hidden-input';
  upBtn.addEventListener('click', () => upInp.click());
  upInp.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const dataUrl = await deps.compressImageFileToDataUrl(f, 1024);
      const tpl = deps.getTemplateV2();
      deps.pushSnapshot();
      const assetId = node.assetId || `asset_${Date.now().toString(36)}`;
      if (!tpl.assets) tpl.assets = {};
      tpl.assets[assetId] = dataUrl;
      node.assetId = assetId;
      await deps.preloadTemplateAssets(tpl);
      deps.setDirty(true);
      deps.renderInspectorUI();
      deps.renderCalCanvas();
    } catch (err) {
      deps.showToast(`图片上传失败：${err.message}`);
    }
  });
  body.append(upBtn, upInp);
}

function renderAppearanceSection(body, node, ctx, renderInspectorUI) {
  body.append(
    ctx.makeField('节点透明度', ctx.makeSliderNumber(node.opacity ?? 1, NUM_RANGES.opacity, (n) => { node.opacity = n; }, 'opacity')),
    ctx.makeField('亮度 Brightness', ctx.makeSliderNumber(node.brightness ?? 1, NUM_RANGES.brightness, (n) => { node.brightness = n; }, 'brightness'))
  );

  if (node.type === 'box') {
    if (!node.fill) node.fill = createDefaultFill('box');
    body.appendChild(createSubHeader('填充'));
    ctx.makeFillEditor(body, node.fill, { allowNone: true, keyPrefix: 'box_fill' });

    if (!node.border) node.border = createDefaultBorder();
    body.append(
      createSubHeader('边框'),
      ctx.makeCheckbox('启用边框', node.border.enabled, (v) => { node.border.enabled = v; renderInspectorUI(); }, 'border_enabled')
    );
    if (node.border.enabled) {
      const bg = createGrid();
      bg.append(
        ctx.makeField('边框宽度 (u)', ctx.makeNumInput(node.border.width ?? 2, NUM_RANGES.borderWidth, (n) => { node.border.width = n; }, 'border_w')),
        ctx.makeField('颜色与透明度', ctx.makeColorAlphaControl(node.border.color || '#ffffff', node.border.alpha ?? 0.62, (c) => { node.border.color = c; }, (a) => { node.border.alpha = a; }, 'border_color'))
      );
      body.appendChild(bg);
    }

    if (!node.pattern) node.pattern = createDefaultPattern();
    body.append(
      createSubHeader('防伪底纹'),
      ctx.makeField('底纹类型', ctx.makeSelect(SELECT_OPTIONS.patternType, node.pattern.type || 'none', (v) => { node.pattern.type = v; renderInspectorUI(); }, 'pattern_type'))
    );
    if (node.pattern.type === 'guilloche') {
      const pg = createGrid();
      pg.append(
        ctx.makeField('底纹强度', ctx.makeNumInput(node.pattern.intensity ?? 0.72, NUM_RANGES.patternIntensity, (n) => { node.pattern.intensity = n; }, 'pattern_int')),
        ctx.makeField('网纹间距密度', ctx.makeNumInput(node.pattern.density ?? 5.4, NUM_RANGES.patternDensity, (n) => { node.pattern.density = n; }, 'pattern_den'))
      );
      body.appendChild(pg);
    }

    if (!node.shadow) node.shadow = createDefaultShadow('box');
    body.appendChild(createSubHeader('外阴影'));
    ctx.makeShadowEditor(body, node.shadow, 'box_shadow');
    return;
  }

  if (node.type === 'text') {
    if (!node.fill) node.fill = createDefaultFill('text');
    body.appendChild(createSubHeader('填充颜色'));
    ctx.makeFillEditor(body, node.fill, { allowNone: false, keyPrefix: 'text_fill' });

    if (!node.stroke) node.stroke = createDefaultStroke();
    body.append(
      createSubHeader('描边（先描后填）'),
      ctx.makeCheckbox('启用文字描边', node.stroke.enabled, (v) => { node.stroke.enabled = v; renderInspectorUI(); }, 'stroke_enabled')
    );
    if (node.stroke.enabled) {
      const stg = createGrid();
      stg.append(
        ctx.makeField('描边宽度 (u)', ctx.makeNumInput(node.stroke.width ?? 6.8, NUM_RANGES.strokeWidth, (n) => { node.stroke.width = n; }, 'stroke_w')),
        ctx.makeField('描边颜色', ctx.makeColorAlphaControl(node.stroke.color || '#ffffff', node.stroke.alpha ?? 1, (c) => { node.stroke.color = c; }, (a) => { node.stroke.alpha = a; }, 'stroke_color'))
      );
      body.appendChild(stg);
    }

    if (!node.shadow) node.shadow = createDefaultShadow('text');
    body.appendChild(createSubHeader('外阴影'));
    ctx.makeShadowEditor(body, node.shadow, 'text_shadow');
    return;
  }

  if (node.type === 'line') {
    if (!node.fill) node.fill = createDefaultFill('line');
    body.appendChild(createSubHeader('线条填充'));
    ctx.makeFillEditor(body, node.fill, { allowNone: false, keyPrefix: 'line_fill' });
  }
}
