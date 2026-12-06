import { APP_CONFIG } from './config.js';
import { encryptTemplatePayload } from './vault.js';
import {
  createNode,
  deepClone,
  generateNodeId,
  renderSceneGraph,
  preloadTemplateAssets,
} from './engine_v2.js';
import { findNodeInTree } from './presets_v2.js';
import {
  getAllTemplates,
  getTemplateById,
  getWeekdayLabel,
  saveCustomTemplate,
  generateRandomCode,
  migrateV1ToV2,
} from './templates.js';

const $ = (id) => document.getElementById(id);

const now = new Date();
const pad2 = (n) => String(n).padStart(2, '0');
const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

const calState = {
  baseTemplateId: 'classic_checkin',
  compareMode: 'overlay',
  tempHoldRef: false,
  overlayAlpha: 0.75,
  showGrid: false,
  dirty: false,

  zoom: 1,
  panX: 0,
  panY: 0,
  lastU: 1,
  spacePressed: false,

  refImage: null,
  templateV2: null,
  selectedNodeId: null,
  hoveredNodeId: null,
  collapsedTreeIds: new Set(),
  lastHitList: [],
  lastPickPoint: null,
  lastPickCycleIdx: 0,
  isNudging: false,

  undoStack: [],
  redoStack: [],

  renderState: {
    date: todayStr,
    time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    weekday: getWeekdayLabel(todayStr),
    tagText: APP_CONFIG.defaults.tagText,
    location: APP_CONFIG.defaults.location,
    remark: APP_CONFIG.defaults.remark || '现场设备巡检正常',
    verifyText: APP_CONFIG.defaults.verifyText,
    cornerTitle: APP_CONFIG.defaults.cornerTitle,
    cornerSub: APP_CONFIG.defaults.cornerSub,
    cornerBadge: APP_CONFIG.defaults.cornerBadge,
    codePrefix: APP_CONFIG.defaults.codePrefix,
    antiFakeCode: generateRandomCode(14),
    scale: 1,
    logoScale: 1,
    cornerLogoScale: 1,
    fontWeight: 500,
    mainOpacity: 0.96,
    verifyOpacity: 0.52,
    cornerOpacity: 0.92,
    showPattern: true,
    patternOpacity: 0.72,
    showLogo: false,
    showVerify: true,
    showCorner: true,
    logoImage: null,
    cornerLogoImage: null,
  },
};

let toastTimer = null;
function showToast(msg, duration = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), duration);
}

function setDirty(flag) {
  calState.dirty = flag;
  $('dirtyBadge').hidden = !flag;
}

// ============================================================================
// 1. Undo / Redo 快照栈（40 步）
// ============================================================================

function updateUndoRedoButtons() {
  $('undoBtn').disabled = calState.undoStack.length === 0;
  $('redoBtn').disabled = calState.redoStack.length === 0;
}

function pushSnapshot() {
  if (!calState.templateV2) return;
  calState.undoStack.push({
    templateV2: deepClone(calState.templateV2),
    selectedNodeId: calState.selectedNodeId,
  });
  if (calState.undoStack.length > 40) calState.undoStack.shift();
  calState.redoStack = [];
  updateUndoRedoButtons();
}

function performUndo() {
  if (calState.undoStack.length === 0) return;
  calState.redoStack.push({
    templateV2: deepClone(calState.templateV2),
    selectedNodeId: calState.selectedNodeId,
  });
  const snap = calState.undoStack.pop();
  calState.templateV2 = snap.templateV2;
  calState.selectedNodeId = snap.selectedNodeId;
  setDirty(true);
  updateUndoRedoButtons();
  syncTextInputsToUI();
  renderTreeUI();
  renderInspectorUI();
  renderCalCanvas();
  showToast('已撤销', 1200);
}

function performRedo() {
  if (calState.redoStack.length === 0) return;
  calState.undoStack.push({
    templateV2: deepClone(calState.templateV2),
    selectedNodeId: calState.selectedNodeId,
  });
  const snap = calState.redoStack.pop();
  calState.templateV2 = snap.templateV2;
  calState.selectedNodeId = snap.selectedNodeId;
  setDirty(true);
  updateUndoRedoButtons();
  syncTextInputsToUI();
  renderTreeUI();
  renderInspectorUI();
  renderCalCanvas();
  showToast('已重做', 1200);
}

// ============================================================================
// 2. 图片压缩与异步加载辅助
// ============================================================================

function sanitizeFilename(name, fallback = 'watercam-v2-template') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .trim();
  return cleaned || fallback;
}

const DEFAULT_CAL_RENDER_STYLE = {
  scale: 1,
  logoScale: 1,
  cornerLogoScale: 1,
  fontWeight: 500,
  mainOpacity: 0.96,
  verifyOpacity: 0.52,
  cornerOpacity: 0.92,
  showPattern: true,
  patternOpacity: 0.72,
  showLogo: false,
  showVerify: true,
  showCorner: true,
};

const MAX_REF_CANVAS_EDGE = 2560;
const MAX_REF_CANVAS_PIXELS = 6500000;

async function normalizeRefImageForCanvas(img) {
  const iw = img.naturalWidth || img.width || 1080;
  const ih = img.naturalHeight || img.height || 1440;
  const edgeRatio = Math.min(1, MAX_REF_CANVAS_EDGE / Math.max(iw, ih));
  const pixelRatio = iw * ih > MAX_REF_CANVAS_PIXELS ? Math.sqrt(MAX_REF_CANVAS_PIXELS / (iw * ih)) : 1;
  const ratio = Math.min(edgeRatio, pixelRatio);
  if (ratio >= 0.999) return { img, downscaled: false, origW: iw, origH: ih };

  const w = Math.max(1, Math.round(iw * ratio));
  const h = Math.max(1, Math.round(ih * ratio));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const scaledImg = await loadImageFromSrc(c.toDataURL('image/jpeg', 0.92));
  return { img: scaledImg, downscaled: true, origW: iw, origH: ih };
}

function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function compressImageFileToDataUrl(file, maxEdge = 1024) {
  const rawUrl = await fileToDataUrl(file);
  const img = await loadImageFromSrc(rawUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (Math.max(iw, ih) <= maxEdge && rawUrl.length < 200000) return rawUrl;
  const ratio = Math.min(1, maxEdge / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * ratio));
  const h = Math.max(1, Math.round(ih * ratio));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const webp = c.toDataURL('image/webp', 0.88);
  if (webp.startsWith('data:image/webp')) return webp;
  return c.toDataURL('image/png');
}

// ============================================================================
// 3. 节点树查询与操作辅助
// ============================================================================

function getNodeInfo(nodeId, roots = calState.templateV2?.roots || []) {
  function walk(list, parent, depth, parentInfo = null) {
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      const info = { node, parent, list, index: i, depth, parentInfo };
      if (node.id === nodeId) return info;
      if (Array.isArray(node.children)) {
        const res = walk(node.children, node, depth + 1, info);
        if (res) return res;
      }
    }
    return null;
  }
  return walk(roots, null, 0, null);
}

function getMaxSubtreeDepth(node) {
  if (!Array.isArray(node.children) || node.children.length === 0) return 0;
  let maxD = 0;
  for (const ch of node.children) {
    maxD = Math.max(maxD, 1 + getMaxSubtreeDepth(ch));
  }
  return maxD;
}

function collectForbiddenTargetIds(nodeId) {
  const forbidden = new Set([nodeId]);
  const info = getNodeInfo(nodeId);
  if (!info) return forbidden;

  let p = info.parentInfo;
  while (p) {
    forbidden.add(p.node.id);
    p = p.parentInfo;
  }
  function walkDesc(node) {
    forbidden.add(node.id);
    if (Array.isArray(node.children)) node.children.forEach(walkDesc);
  }
  walkDesc(info.node);
  return forbidden;
}

function flattenAllNodes(roots = calState.templateV2?.roots || []) {
  const out = [];
  function walk(list) {
    for (const n of list) {
      out.push(n);
      if (Array.isArray(n.children)) walk(n.children);
    }
  }
  walk(roots);
  return out;
}

function reassignIds(node) {
  node.id = generateNodeId(node.type);
  if (Array.isArray(node.children)) node.children.forEach(reassignIds);
  return node;
}

function deleteSelectedNode() {
  if (!calState.selectedNodeId) return;
  const info = getNodeInfo(calState.selectedNodeId);
  if (!info) return;
  if (info.depth === 0 && info.list.length <= 1) {
    showToast('至少保留一个根节点');
    return;
  }
  pushSnapshot();
  info.list.splice(info.index, 1);
  calState.selectedNodeId = null;
  $('selectedHudLabel').textContent = '未选中元素';
  setDirty(true);
  renderTreeUI();
  renderInspectorUI();
  renderCalCanvas();
}

// ============================================================================
// 4. 画布渲染、Hover 与双线参考框
// ============================================================================

const watermarkLayer = document.createElement('canvas');

function renderCalCanvas() {
  const canvas = $('calCanvas');
  const ctx = canvas.getContext('2d');

  const w = calState.refImage ? calState.refImage.naturalWidth || calState.refImage.width : 1080;
  const h = calState.refImage ? calState.refImage.naturalHeight || calState.refImage.height : 1440;

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    watermarkLayer.width = w;
    watermarkLayer.height = h;
  }

  ctx.clearRect(0, 0, w, h);
  const mode = calState.tempHoldRef ? 'reference' : calState.compareMode;

  if (mode !== 'rendered') {
    if (calState.refImage) ctx.drawImage(calState.refImage, 0, 0, w, h);
    else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
  }

  calState.lastHitList = [];
  if (mode !== 'reference' && calState.templateV2) {
    const wCtx = watermarkLayer.getContext('2d');
    wCtx.clearRect(0, 0, w, h);
    const rs = calState.renderState;
    const runtime = rs.showPattern === false ? { ...rs, patternOpacity: 0 } : rs;
    const res = renderSceneGraph(wCtx, w, h, calState.templateV2, runtime, {
      onAssetLoaded: () => renderCalCanvas(),
    });
    calState.lastHitList = res.hitList || [];
    calState.lastU = res.u || 1;

    ctx.save();
    if (mode === 'difference') {
      ctx.globalCompositeOperation = 'difference';
      ctx.globalAlpha = calState.overlayAlpha;
    } else if (mode === 'overlay') {
      ctx.globalAlpha = calState.overlayAlpha;
    } else {
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(watermarkLayer, 0, 0);
    ctx.restore();
  }

  // 辅助参考网格
  if (calState.showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) / 1000);
    for (let x = 100; x < w; x += 100) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 100; y < h; y += 100) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
  }

  const lw = Math.max(1.5, 1.5 / Math.max(0.4, calState.zoom));

  // Hover 预高亮框
  if (calState.hoveredNodeId && calState.hoveredNodeId !== calState.selectedNodeId && mode !== 'reference') {
    const hHit = calState.lastHitList.find((item) => item.nodeId === calState.hoveredNodeId);
    if (hHit) {
      ctx.save();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = lw;
      ctx.setLineDash([4 * lw, 3 * lw]);
      ctx.strokeRect(hHit.drawBox.x, hHit.drawBox.y, hHit.drawBox.w, hHit.drawBox.h);
      ctx.restore();
    }
  }

  // 选中元素双线参考框（虚线 slotBox + 实线 drawBox）
  if (calState.selectedNodeId && mode !== 'reference') {
    const hit = calState.lastHitList.find((item) => item.nodeId === calState.selectedNodeId);
    if (hit) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = lw;
      ctx.setLineDash([6 * lw, 4 * lw]);
      ctx.strokeRect(hit.slotBox.x, hit.slotBox.y, hit.slotBox.w, hit.slotBox.h);

      ctx.setLineDash([]);
      ctx.strokeStyle = '#22d3ee';
      ctx.strokeRect(hit.drawBox.x, hit.drawBox.y, hit.drawBox.w, hit.drawBox.h);

      const infoNode = getNodeInfo(calState.selectedNodeId)?.node;
      const label = calState.isNudging && infoNode
        ? `偏移 X:${(infoNode.nudgeX || 0) >= 0 ? '+' : ''}${infoNode.nudgeX || 0} Y:${(infoNode.nudgeY || 0) >= 0 ? '+' : ''}${infoNode.nudgeY || 0}`
        : `${hit.name} (${Math.round(hit.drawBox.w)}×${Math.round(hit.drawBox.h)})`;
      ctx.font = `600 ${Math.round(12 * lw)}px sans-serif`;
      const tw = ctx.measureText(label).width + 10 * lw;
      const th = 18 * lw;
      const ly = Math.max(0, hit.drawBox.y - th - 2);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.9)';
      ctx.fillRect(hit.drawBox.x, ly, tw, th);
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, hit.drawBox.x + 5 * lw, ly + th / 2);
      ctx.restore();
    }
  }

  $('imgSizeLabel').textContent = `${w} × ${h}`;
}

function applyViewportTransform() {
  $('calCanvas').style.transform = `translate(${calState.panX}px, ${calState.panY}px) scale(${calState.zoom})`;
  $('zoomLabel').textContent = `${Math.round(calState.zoom * 100)}%`;
}

function fitViewport() {
  const vp = $('calViewport');
  const canvas = $('calCanvas');
  if (!canvas.width || !canvas.height) return;
  const vw = vp.clientWidth - 24;
  const vh = vp.clientHeight - 24;
  const scale = Math.min(vw / canvas.width, vh / canvas.height, 1);
  calState.zoom = Math.max(0.2, scale);
  calState.panX = (vp.clientWidth - canvas.width * calState.zoom) / 2;
  calState.panY = (vp.clientHeight - canvas.height * calState.zoom) / 2;
  applyViewportTransform();
}

function zoomAt(nextZoom, anchorX, anchorY) {
  const clamped = Math.max(0.25, Math.min(5, nextZoom));
  const vp = $('calViewport');
  const ax = anchorX ?? vp.clientWidth / 2;
  const ay = anchorY ?? vp.clientHeight / 2;
  const ratio = clamped / calState.zoom;
  calState.panX = ax - (ax - calState.panX) * ratio;
  calState.panY = ay - (ay - calState.panY) * ratio;
  calState.zoom = clamped;
  applyViewportTransform();
}

function focusCorner(corner) {
  const vp = $('calViewport');
  const canvas = $('calCanvas');
  calState.zoom = Math.min(2.2, Math.max(1.2, vp.clientWidth / 540));
  if (corner === 'bottom-left') {
    calState.panX = 24;
    calState.panY = vp.clientHeight - canvas.height * calState.zoom - 24;
  } else {
    calState.panX = vp.clientWidth - canvas.width * calState.zoom - 24;
    calState.panY = vp.clientHeight - canvas.height * calState.zoom - 24;
  }
  applyViewportTransform();
}

// ============================================================================
// 5. 元素结构树 UI（含移入/移出容器）
// ============================================================================

const TYPE_LABEL_ZH = {
  group: '容器',
  box: '底框',
  text: '文字',
  line: '线条',
  image: '图片',
};

function updateTreeToolbarState() {
  const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
  const prevSib = info && info.index > 0 ? info.list[info.index - 1] : null;
  const canIndent = Boolean(
    info && prevSib && (prevSib.type === 'group' || prevSib.type === 'box') &&
    info.depth + 1 + getMaxSubtreeDepth(info.node) <= 3
  );
  const canOutdent = Boolean(info && info.depth > 0 && info.parentInfo);
  $('treeIndentBtn').disabled = !canIndent;
  $('treeOutdentBtn').disabled = !canOutdent;
  $('treeMoveUpBtn').disabled = !(info && info.index > 0);
  $('treeMoveDownBtn').disabled = !(info && info.index < info.list.length - 1);
  $('treeDupBtn').disabled = !info;
}

function selectNode(nodeId) {
  calState.selectedNodeId = nodeId;
  const info = nodeId ? getNodeInfo(nodeId) : null;
  $('selectedHudLabel').textContent = info ? `选中: ${info.node.name}` : '未选中元素';
  renderTreeUI();
  updateTreeToolbarState();
  renderInspectorUI();
  renderCalCanvas();
}

function renderTreeUI() {
  const container = $('nodeTreeList');
  container.innerHTML = '';
  const roots = calState.templateV2?.roots || [];

  function renderNodeRow(node, depth, siblings, idx, parentInfo) {
    const isContainer = node.type === 'group' || node.type === 'box';
    const isCollapsed = calState.collapsedTreeIds.has(node.id);
    const row = document.createElement('div');
    row.className = `cal-tree-row${calState.selectedNodeId === node.id ? ' selected' : ''}${node.visible === false ? ' is-hidden' : ''}`;
    row.style.paddingLeft = `${6 + depth * 14}px`;

    const fold = document.createElement('span');
    fold.className = 'cal-tree-fold';
    fold.textContent = isContainer ? (isCollapsed ? '▸' : '▾') : '·';
    if (isContainer) {
      fold.addEventListener('click', (e) => {
        e.stopPropagation();
        if (calState.collapsedTreeIds.has(node.id)) calState.collapsedTreeIds.delete(node.id);
        else calState.collapsedTreeIds.add(node.id);
        renderTreeUI();
      });
    }

    const badge = document.createElement('span');
    badge.className = `cal-tree-type type-${node.type}`;
    badge.textContent = TYPE_LABEL_ZH[node.type] || node.type;
    badge.title = node.type;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'cal-tree-name';
    nameSpan.textContent = node.name || node.id;

    const actions = document.createElement('div');
    actions.className = 'cal-tree-actions';

    const mkBtn = (text, title, cls, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cal-icon-btn ${cls || ''}`;
      b.textContent = text;
      b.title = title;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };

    actions.append(
      mkBtn(node.visible === false ? '🚫' : '👁', '显隐切换', '', () => {
        pushSnapshot();
        node.visible = node.visible === false;
        setDirty(true);
        renderTreeUI();
        renderInspectorUI();
        renderCalCanvas();
      }),
      mkBtn('✕', '删除节点', 'danger', () => {
        if (depth === 0 && siblings.length <= 1) {
          showToast('至少保留一个根节点');
          return;
        }
        pushSnapshot();
        siblings.splice(idx, 1);
        if (calState.selectedNodeId === node.id) calState.selectedNodeId = null;
        setDirty(true);
        renderTreeUI();
        updateTreeToolbarState();
        renderInspectorUI();
        renderCalCanvas();
      })
    );

    row.append(fold, badge, nameSpan, actions);
    row.addEventListener('click', () => selectNode(node.id));
    container.appendChild(row);

    if (isContainer && !isCollapsed && Array.isArray(node.children)) {
      const curInfo = { node, list: siblings, index: idx, depth };
      node.children.forEach((ch, cIdx) => renderNodeRow(ch, depth + 1, node.children, cIdx, curInfo));
    }
  }

  roots.forEach((r, i) => renderNodeRow(r, 0, roots, i, null));
  updateTreeToolbarState();
}

// ============================================================================
// 6. 单元素 Inspector 面板（完整支持纯色/渐变/描边/阴影/底纹/绑定解绑）
// ============================================================================

function normalizeHexColor(c, fallback = '#ffffff') {
  if (!c || typeof c !== 'string') return fallback;
  const s = c.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return fallback;
}

function renderInspectorUI() {
  const container = $('inspectorContainer');
  container.innerHTML = '';

  const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
  if (!info) {
    const empty = document.createElement('div');
    empty.className = 'cal-insp-empty';
    empty.textContent = '点击左侧画布水印元素（直接拖拽可微调位置，Alt+点击穿透），或在上方结构树选择节点';
    container.appendChild(empty);
    return;
  }

  const { node, depth } = info;
  const applyChange = (fn, recordUndo = true) => {
    if (recordUndo) pushSnapshot();
    fn();
    setDirty(true);
    renderCalCanvas();
  };

  const makeCard = (title) => {
    const card = document.createElement('div');
    card.className = 'card cal-insp-card';
    card.innerHTML = `<div class="cal-insp-title"><span>${title}</span><span style="font-size:10px;color:#64748b;">${node.type} · ${node.id}</span></div>`;
    return card;
  };

  const makeField = (labelText, inputEl) => {
    const wrap = document.createElement('div');
    wrap.className = 'cal-insp-field';
    const lbl = document.createElement('label');
    lbl.textContent = labelText;
    wrap.append(lbl, inputEl);
    return wrap;
  };

  const makeNumInput = (val, step, min, max, onInput) => {
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.step = String(step);
    if (min !== undefined) inp.min = String(min);
    if (max !== undefined) inp.max = String(max);
    inp.value = String(val ?? 0);
    let pushed = false;
    inp.addEventListener('focus', () => { pushed = false; });
    inp.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      let n = parseFloat(inp.value);
      if (Number.isNaN(n)) return;
      if (min !== undefined) n = Math.max(min, n);
      if (max !== undefined) n = Math.min(max, n);
      applyChange(() => onInput(n), false);
    });
    inp.addEventListener('blur', () => {
      let n = parseFloat(inp.value);
      if (Number.isNaN(n)) return;
      if (min !== undefined) n = Math.max(min, n);
      if (max !== undefined) n = Math.min(max, n);
      inp.value = String(n);
    });
    return inp;
  };

  const makeTextInput = (val, onInput) => {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = String(val ?? '');
    let pushed = false;
    inp.addEventListener('focus', () => { pushed = false; });
    inp.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      applyChange(() => onInput(inp.value), false);
    });
    return inp;
  };

  const makeSelect = (options, val, onChange) => {
    const sel = document.createElement('select');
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

  const makeCheckbox = (label, checked, onChange) => {
    const lbl = document.createElement('label');
    lbl.className = 'cal-check';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(checked);
    chk.addEventListener('change', () => applyChange(() => onChange(chk.checked)));
    lbl.append(chk, label);
    return lbl;
  };

  const makeColorAlphaControl = (colorVal, alphaVal, onColor, onAlpha) => {
    const row = document.createElement('div');
    row.className = 'cal-color-row';
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = normalizeHexColor(colorVal, '#ffffff');
    const hexInp = makeTextInput(picker.value, (v) => {
      if (/^#[0-9a-fA-F]{6}$/.test(v.trim())) picker.value = v.trim();
      onColor(v.trim());
    });
    hexInp.style.flex = '1';
    let pushed = false;
    picker.addEventListener('focus', () => { pushed = false; });
    picker.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      hexInp.value = picker.value;
      applyChange(() => onColor(picker.value), false);
    });
    row.append(picker, hexInp);
    if (onAlpha) {
      const aInp = makeNumInput(alphaVal ?? 1, 0.05, 0, 1, onAlpha);
      aInp.style.width = '54px';
      aInp.title = '透明度 0~1';
      row.append(aInp);
    }
    return row;
  };

  const makeFillEditor = (parentCard, fillObj, { allowNone = false } = {}) => {
    if (!fillObj) return;
    const typeOpts = allowNone
      ? [['none', '无填充'], ['solid', '纯色'], ['linearGradient', '线性渐变']]
      : [['solid', '纯色'], ['linearGradient', '线性渐变']];
    parentCard.append(
      makeField('填充模式', makeSelect(typeOpts, fillObj.type || 'solid', (v) => {
        fillObj.type = v;
        if (v === 'linearGradient' && (!Array.isArray(fillObj.stops) || fillObj.stops.length < 2)) {
          fillObj.gradientAngle = fillObj.gradientAngle ?? 90;
          fillObj.stops = [
            { pos: 0, color: fillObj.color || '#ffffff', alpha: fillObj.alpha ?? 1 },
            { pos: 1, color: '#0f172a', alpha: fillObj.alpha ?? 1 },
          ];
        }
        renderInspectorUI();
      }))
    );

    if (fillObj.type === 'solid') {
      parentCard.append(
        makeField('颜色与透明度', makeColorAlphaControl(fillObj.color, fillObj.alpha ?? 1, (c) => {
          fillObj.color = c;
        }, (a) => {
          fillObj.alpha = a;
        }))
      );
    } else if (fillObj.type === 'linearGradient') {
      parentCard.append(
        makeField('渐变角度 (°)', makeNumInput(fillObj.gradientAngle ?? 90, 5, 0, 360, (n) => {
          fillObj.gradientAngle = n;
        }))
      );
      (fillObj.stops || []).forEach((stop, sIdx) => {
        const stopRow = document.createElement('div');
        stopRow.className = 'cal-stop-row';
        const posInp = makeNumInput(stop.pos ?? 0, 0.05, 0, 1, (n) => { stop.pos = n; });
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = normalizeHexColor(stop.color, '#ffffff');
        let pushed = false;
        picker.addEventListener('focus', () => { pushed = false; });
        picker.addEventListener('input', () => {
          if (!pushed) { pushSnapshot(); pushed = true; }
          stop.color = picker.value;
          applyChange(() => {}, false);
        });
        const label = document.createElement('span');
        label.style.fontSize = '11px';
        label.style.color = '#94a3b8';
        label.textContent = `色标 ${sIdx + 1}`;
        const alphaInp = makeNumInput(stop.alpha ?? 1, 0.05, 0, 1, (n) => { stop.alpha = n; });
        stopRow.append(posInp, picker, label, alphaInp);
        parentCard.append(stopRow);
      });
    }
  };

  const makeShadowEditor = (parentCard, shadowObj) => {
    if (!shadowObj) return;
    parentCard.append(
      makeCheckbox('启用外阴影', shadowObj.enabled, (v) => {
        shadowObj.enabled = v;
        renderInspectorUI();
      })
    );
    if (shadowObj.enabled) {
      const sg = document.createElement('div');
      sg.className = 'cal-insp-grid';
      sg.append(
        makeField('阴影颜色与透明度', makeColorAlphaControl(shadowObj.color || '#000000', shadowObj.alpha ?? 0.35, (c) => {
          shadowObj.color = c;
        }, (a) => {
          shadowObj.alpha = a;
        })),
        makeField('模糊半径 Blur', makeNumInput(shadowObj.blur ?? 8, 0.5, 0, 60, (n) => { shadowObj.blur = n; })),
        makeField('阴影偏移 X', makeNumInput(shadowObj.offsetX ?? 0, 0.5, -50, 50, (n) => { shadowObj.offsetX = n; })),
        makeField('阴影偏移 Y', makeNumInput(shadowObj.offsetY ?? 2, 0.5, -50, 50, (n) => { shadowObj.offsetY = n; }))
      );
      parentCard.append(sg);
    }
  };

  const makeSliderNumber = (val, step, min, max, onInput) => {
    const row = document.createElement('div');
    row.className = 'cal-slider-row';
    const range = document.createElement('input');
    range.type = 'range';
    range.step = String(step);
    range.min = String(min);
    range.max = String(max);
    range.value = String(val ?? 0);
    const num = makeNumInput(val, step, min, max, (n) => {
      range.value = String(n);
      onInput(n);
    });
    let pushed = false;
    range.addEventListener('pointerdown', () => { pushed = false; });
    range.addEventListener('input', () => {
      if (!pushed) { pushSnapshot(); pushed = true; }
      const n = parseFloat(range.value);
      num.value = String(n);
      if (!Number.isNaN(n)) applyChange(() => onInput(n), false);
    });
    row.append(range, num);
    return row;
  };

  const makeAdvancedSection = (title, open = false) => {
    const det = document.createElement('details');
    det.className = 'card cal-insp-details';
    if (open) det.open = true;
    const sum = document.createElement('summary');
    sum.innerHTML = `<span>${title}</span><span style="font-size:11px;color:#64748b;">展开/收起</span>`;
    const body = document.createElement('div');
    body.className = 'cal-insp-details-body';
    det.append(sum, body);
    return { det, body };
  };

  const makeBox4 = (obj, onUpdate) => {
    const wrap = document.createElement('div');
    wrap.className = 'cal-box4';
    for (const [k, lbl] of [['top', '上'], ['right', '右'], ['bottom', '下'], ['left', '左']]) {
      const cell = document.createElement('div');
      cell.className = 'cal-box4-cell';
      const s = document.createElement('span');
      s.textContent = lbl;
      const inp = makeNumInput(obj?.[k] ?? 0, 0.5, -200, 200, (n) => onUpdate(k, n));
      cell.append(s, inp);
      wrap.appendChild(cell);
    }
    return wrap;
  };

  // 若存在 runtimeBindings，显示冲突提示与一键解绑
  const bindings = node.runtimeBindings || {};
  const bindingKeys = Object.keys(bindings);
  if (bindingKeys.length > 0) {
    const banner = document.createElement('div');
    banner.className = 'cal-binding-banner';
    const summary = bindingKeys.map((k) => `${k}←${bindings[k].stateKey}`).join(' · ');
    const txt = document.createElement('span');
    txt.textContent = `受主页运行态绑定控制: ${summary}`;
    const unbindBtn = document.createElement('button');
    unbindBtn.type = 'button';
    unbindBtn.className = 'btn btn-sm btn-ghost';
    unbindBtn.style.cssText = 'padding:2px 6px;font-size:11px;color:#fcd34d;flex-shrink:0;';
    unbindBtn.textContent = '解除绑定';
    unbindBtn.addEventListener('click', () => {
      applyChange(() => { node.runtimeBindings = {}; });
      renderInspectorUI();
      showToast('已解除运行态绑定，当前节点完全由静态参数控制');
    });
    banner.append(txt, unbindBtn);
    container.appendChild(banner);
  }

  // --- 卡 1：常用调整（置顶：名称、位置微调+归零、透明度、亮度） ---
  const card1 = makeCard('常用调整');
  const g1 = document.createElement('div');
  g1.className = 'cal-insp-grid';
  g1.append(
    makeField('节点名称', makeTextInput(node.name, (v) => { node.name = v; renderTreeUI(); })),
    makeField('显隐与折叠', (() => {
      const r = document.createElement('div');
      r.className = 'inline-row';
      r.style.paddingTop = '4px';
      r.append(
        makeCheckbox('显示', node.visible !== false, (v) => { node.visible = v; renderTreeUI(); }),
        makeCheckbox('空折叠', node.collapseWhenEmpty !== false, (v) => { node.collapseWhenEmpty = v; })
      );
      return r;
    })())
  );

  const nudgeHeader = document.createElement('div');
  nudgeHeader.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94a3b8;';
  nudgeHeader.innerHTML = '<span>纯视觉微调 (不动兄弟)</span>';
  const resetNudgeBtn = document.createElement('button');
  resetNudgeBtn.type = 'button';
  resetNudgeBtn.className = 'btn btn-sm btn-ghost';
  resetNudgeBtn.style.cssText = 'padding:1px 6px;font-size:11px;';
  resetNudgeBtn.textContent = '微调归零';
  resetNudgeBtn.addEventListener('click', () => {
    applyChange(() => { node.nudgeX = 0; node.nudgeY = 0; });
    renderInspectorUI();
  });
  nudgeHeader.appendChild(resetNudgeBtn);

  const nudgeGrid = document.createElement('div');
  nudgeGrid.className = 'cal-insp-grid';
  nudgeGrid.append(
    makeField('水平 X (u)', makeNumInput(node.nudgeX ?? 0, 0.5, -300, 300, (n) => { node.nudgeX = n; })),
    makeField('垂直 Y (u)', makeNumInput(node.nudgeY ?? 0, 0.5, -300, 300, (n) => { node.nudgeY = n; }))
  );

  card1.append(
    g1,
    makeField('透明度', makeSliderNumber(node.opacity ?? 1, 0.02, 0, 1, (n) => { node.opacity = n; })),
    makeField('亮度', makeSliderNumber(node.brightness ?? 1, 0.05, 0.2, 2.0, (n) => { node.brightness = n; })),
    nudgeHeader,
    nudgeGrid
  );
  container.appendChild(card1);

  // --- 进阶 1：画布锚点与外边距 ---
  const { det: detLayout, body: bodyLayout } = makeAdvancedSection('布局定位与外边距 (Margin)');
  if (depth === 0 && node.layoutMode === 'anchor') {
    bodyLayout.append(
      makeField('画布锚点', makeSelect([
        ['bottom-left', '左下角'],
        ['bottom-right', '右下角'],
        ['bottom-center', '底居中'],
        ['top-left', '左上角'],
        ['top-right', '右上角'],
        ['top-center', '顶居中'],
        ['center', '正居中'],
      ], node.anchor?.point || 'bottom-left', (v) => {
        if (!node.anchor) node.anchor = { refTarget: 'canvas', point: v };
        node.anchor.point = v;
      }))
    );
  }
  bodyLayout.append(
    makeField('外边距 Margin (参与推挤)', makeBox4(node.margin, (k, n) => {
      if (!node.margin) node.margin = { top: 0, right: 0, bottom: 0, left: 0 };
      node.margin[k] = n;
    }))
  );
  container.appendChild(detLayout);

  // --- 进阶 2：尺寸契约与防抖槽 ---
  const { det: detSize, body: card2 } = makeAdvancedSection('尺寸模式与防抖锁宽');
  const s = node.sizing || (node.sizing = { widthMode: 'auto', heightMode: 'auto' });
  const g2 = document.createElement('div');
  g2.className = 'cal-insp-grid';
  g2.append(
    makeField('宽度模式', makeSelect([
      ['auto', '自适应 (auto)'],
      ['fixed', '固定宽 (fixed)'],
      ['stretch', '交叉轴拉伸 (stretch)'],
      ['fill', '铺满容器宽 (fill)'],
      ['matchTarget', '对齐目标节点 (matchTarget)'],
      ['refSample', '按样本锁最小宽 (refSample)'],
      ['monospaceGrid', '等宽码栅格 (monospaceGrid)'],
    ], s.widthMode || 'auto', (v) => { s.widthMode = v; renderInspectorUI(); })),
    makeField('高度模式', makeSelect([
      ['auto', '自适应 (auto)'],
      ['fixed', '固定高 (fixed)'],
      ['stretch', '交叉轴拉伸 (stretch)'],
      ['matchTarget', '对齐目标节点 (matchTarget)'],
    ], s.heightMode || 'auto', (v) => { s.heightMode = v; renderInspectorUI(); }))
  );
  card2.append(g2);

  const g2Extra = document.createElement('div');
  g2Extra.className = 'cal-insp-grid';
  if (s.widthMode === 'fixed') {
    g2Extra.append(makeField('固定宽度 (u)', makeNumInput(s.fixedWidth ?? 100, 1, 0, 1200, (n) => { s.fixedWidth = n; })));
  }
  if (s.heightMode === 'fixed') {
    g2Extra.append(makeField('固定高度 (u)', makeNumInput(s.fixedHeight ?? 40, 1, 0, 1200, (n) => { s.fixedHeight = n; })));
  }
  if (s.widthMode === 'refSample') {
    g2Extra.append(
      makeField('锁宽样本串', makeTextInput(node.refSampleText || '00:00', (v) => { node.refSampleText = v; })),
      makeField('槽内对齐', makeSelect([['left', '左'], ['center', '居中'], ['right', '右']], node.slotAlign || 'center', (v) => { node.slotAlign = v; }))
    );
  }
  if (s.widthMode === 'monospaceGrid') {
    g2Extra.append(makeField('等宽步进比', makeNumInput(node.monoCellRatio ?? 0.62, 0.02, 0.45, 0.9, (n) => { node.monoCellRatio = n; })));
  }
  if (s.widthMode === 'matchTarget' || s.heightMode === 'matchTarget' || (node.type === 'image' && node.fitMode === 'matchTargetWidth')) {
    const forbidden = collectForbiddenTargetIds(node.id);
    const validTargets = flattenAllNodes()
      .filter((n) => !forbidden.has(n.id))
      .map((n) => [n.id, `${n.name} (${n.id})`]);
    g2Extra.append(
      makeField('对齐目标节点 (已防环)', makeSelect([['', '-- 无 --'], ...validTargets], s.matchTargetId || '', (v) => { s.matchTargetId = v; })),
      makeField('兜底宽度 (u)', makeNumInput(s.fallbackWidth ?? 138, 1, 0, 1000, (n) => { s.fallbackWidth = n; }))
    );
  }
  if (g2Extra.children.length > 0) card2.append(g2Extra);
  container.appendChild(detSize);

  // --- 卡 3：元素专属样式 ---
  const card3 = makeCard('元素专属样式');
  if (node.type === 'group' || node.type === 'box') {
    const g3 = document.createElement('div');
    g3.className = 'cal-insp-grid';
    g3.append(
      makeField('排布方向', makeSelect([
        ['column-up', '自底向上 (column-up)'],
        ['column-down', '自顶向下 (column-down)'],
        ['row', '从左到右 (row)'],
        ['row-reverse', '从右到左 (row-reverse)'],
      ], node.direction || 'column-up', (v) => { node.direction = v; })),
      makeField('子项间距 Gap', makeSliderNumber(node.gap ?? 0, 0.5, 0, 120, (n) => { node.gap = n; })),
      makeField('交叉轴对齐', makeSelect([
        ['left', 'left'], ['center', 'center'], ['right', 'right'],
        ['top', 'top'], ['bottom', 'bottom'], ['baseline', 'baseline'], ['stretch', 'stretch'],
      ], node.alignItems || 'left', (v) => { node.alignItems = v; }))
    );
    card3.append(g3);

    if (node.type === 'box') {
      card3.append(
        makeField('内边距 Padding', makeBox4(node.padding, (k, n) => {
          if (!node.padding) node.padding = { top: 0, right: 0, bottom: 0, left: 0 };
          node.padding[k] = n;
        })),
        makeField('圆角 Radius', makeSliderNumber(node.radius ?? 12, 0.5, 0, 120, (n) => { node.radius = n; }))
      );
      if (!node.fill) node.fill = { type: 'solid', color: '#0f172a', alpha: 0.68 };
      makeFillEditor(card3, node.fill, { allowNone: true });

      if (!node.border) node.border = { enabled: false, width: 2, color: '#ffffff', alpha: 0.62 };
      card3.append(
        makeCheckbox('启用边框', node.border.enabled, (v) => { node.border.enabled = v; renderInspectorUI(); })
      );
      if (node.border.enabled) {
        const bg = document.createElement('div');
        bg.className = 'cal-insp-grid';
        bg.append(
          makeField('边框宽度', makeNumInput(node.border.width ?? 2, 0.2, 0.5, 20, (n) => { node.border.width = n; })),
          makeField('边框颜色与透明度', makeColorAlphaControl(node.border.color || '#ffffff', node.border.alpha ?? 0.62, (c) => {
            node.border.color = c;
          }, (a) => {
            node.border.alpha = a;
          }))
        );
        card3.append(bg);
      }

      if (!node.pattern) node.pattern = { type: 'none', intensity: 0.72, density: 5.4, lineWidth: 0.9, topGlowAlpha: 0.38 };
      card3.append(
        makeField('防伪底纹', makeSelect([['none', '无'], ['guilloche', '钞票扭索纹 (guilloche)']], node.pattern.type || 'none', (v) => {
          node.pattern.type = v;
          renderInspectorUI();
        }))
      );
      if (node.pattern.type === 'guilloche') {
        const pg = document.createElement('div');
        pg.className = 'cal-insp-grid';
        pg.append(
          makeField('底纹强度', makeNumInput(node.pattern.intensity ?? 0.72, 0.05, 0, 1.5, (n) => { node.pattern.intensity = n; })),
          makeField('网纹间距密度', makeNumInput(node.pattern.density ?? 5.4, 0.2, 2.5, 15, (n) => { node.pattern.density = n; }))
        );
        card3.append(pg);
      }
      if (!node.shadow) node.shadow = { enabled: false, color: '#000000', alpha: 0.24, blur: 10, offsetX: 0, offsetY: 2.5 };
      makeShadowEditor(card3, node.shadow);
    }
  } else if (node.type === 'text') {
    const g3 = document.createElement('div');
    g3.className = 'cal-insp-grid';
    g3.append(
      makeField('数据绑定字段', makeSelect([
        ['static', '静态文案 (static)'],
        ['time', '时间 (time)'],
        ['date', '日期 (date)'],
        ['weekday', '星期 (weekday)'],
        ['tagText', '标签词 (tagText)'],
        ['location', '地点 (location)'],
        ['remark', '备注 (remark)'],
        ['verifyText', '完整验证条'],
        ['verifyLeft', '验证条前半段'],
        ['verifyRight', '验证条后半段'],
        ['cornerTitle', '角标主标题'],
        ['cornerSub', '角标副标题'],
        ['cornerBadge', '角标徽章'],
        ['codePrefix', '编号前缀'],
        ['antiFakeCode', '14位防伪码'],
      ], node.bindField || 'static', (v) => { node.bindField = v; })),
      makeField('默认/静态文本', makeTextInput(node.textValue || '', (v) => { node.textValue = v; })),
      makeField('字体族', makeSelect([
        ['misans', 'MiSans'],
        ['tag_heavy', '标签粗黑体'],
        ['time_num', '时间窄高数字体'],
        ['inter', 'Inter'],
        ['noto', 'Noto Sans'],
        ['roboto', 'Roboto'],
        ['roboto_mono', 'Roboto Mono'],
        ['system', '系统黑体'],
      ], node.fontFamily || 'misans', (v) => { node.fontFamily = v; })),
      makeField('字号 (u)', makeSliderNumber(node.fontSize ?? 32, 0.5, 8, 160, (n) => { node.fontSize = n; })),
      makeField('字重 (300~900)', makeNumInput(node.fontWeight ?? 500, 100, 300, 900, (n) => { node.fontWeight = n; })),
      makeField('横向比例 ScaleX', makeSliderNumber(node.scaleX ?? 1, 0.01, 0.55, 1.4, (n) => { node.scaleX = n; })),
      makeField('字间距 Tracking', makeSliderNumber(node.tracking ?? 0, 0.2, -8, 30, (n) => { node.tracking = n; })),
      makeField('日期点样式', makeSelect([
        ['square', '方点 (square)'],
        ['round', '圆点 (round)'],
        ['hyphen', '短横 (-)'],
        ['slash', '斜杠 (/)'],
        ['cn', '中文年月日'],
      ], node.dateDotStyle || 'square', (v) => { node.dateDotStyle = v; }))
    );
    card3.append(
      g3,
      makeCheckbox('垂直光学居中 (opticalVerticalCenter)', node.opticalVerticalCenter, (v) => { node.opticalVerticalCenter = v; })
    );

    if (node.multiline) {
      const mg = document.createElement('div');
      mg.className = 'cal-insp-grid';
      mg.append(
        makeField('每行视觉字数', makeNumInput(node.maxVisualUnitsPerLine ?? 19, 1, 4, 50, (n) => { node.maxVisualUnitsPerLine = n; })),
        makeField('行距 LineStep', makeNumInput(node.lineStep ?? 51, 0.5, 12, 140, (n) => { node.lineStep = n; }))
      );
      card3.append(mg);
    }

    if (!node.fill) node.fill = { type: 'solid', color: '#ffffff', alpha: 1 };
    makeFillEditor(card3, node.fill, { allowNone: false });

    if (!node.stroke) node.stroke = { enabled: false, width: 6.8, color: '#ffffff', alpha: 1, join: 'round' };
    card3.append(makeCheckbox('启用文字描边 (先描后填)', node.stroke.enabled, (v) => { node.stroke.enabled = v; renderInspectorUI(); }));
    if (node.stroke.enabled) {
      const stg = document.createElement('div');
      stg.className = 'cal-insp-grid';
      stg.append(
        makeField('描边宽度 (u)', makeNumInput(node.stroke.width ?? 6.8, 0.2, 0.5, 25, (n) => { node.stroke.width = n; })),
        makeField('描边颜色', makeColorAlphaControl(node.stroke.color || '#ffffff', node.stroke.alpha ?? 1, (c) => {
          node.stroke.color = c;
        }, (a) => {
          node.stroke.alpha = a;
        }))
      );
      card3.append(stg);
    }

    if (!node.shadow) node.shadow = { enabled: false, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 };
    makeShadowEditor(card3, node.shadow);
  } else if (node.type === 'line') {
    const g3 = document.createElement('div');
    g3.className = 'cal-insp-grid';
    g3.append(
      makeField('方向', makeSelect([['vertical', '竖线'], ['horizontal', '横线']], node.orientation || 'vertical', (v) => { node.orientation = v; })),
      makeField('粗细 Thickness', makeNumInput(node.thickness ?? 6, 0.5, 0.5, 30, (n) => { node.thickness = n; })),
      makeField('首端修剪 startTrim', makeNumInput(node.startTrim ?? 0, 0.5, -80, 80, (n) => { node.startTrim = n; })),
      makeField('尾端修剪 endTrim', makeNumInput(node.endTrim ?? 0, 0.5, -80, 80, (n) => { node.endTrim = n; }))
    );
    card3.append(g3);
    if (!node.fill) node.fill = { type: 'solid', color: '#ffce1a', alpha: 1 };
    makeFillEditor(card3, node.fill, { allowNone: false });
  } else if (node.type === 'image') {
    const otherNodes = flattenAllNodes()
      .filter((n) => n.id !== node.id)
      .map((n) => [n.id, `${n.name} (${n.id})`]);
    const g3 = document.createElement('div');
    g3.className = 'cal-insp-grid';
    g3.append(
      makeField('图片来源', makeSelect([['upload', '上传图片'], ['builtinIcon', '内置矢量图标']], node.sourceType || 'upload', (v) => { node.sourceType = v; renderInspectorUI(); })),
      makeField('适配模式', makeSelect([['fitBox', 'fitBox'], ['fixedHeight', 'fixedHeight'], ['matchTargetWidth', 'matchTargetWidth']], node.fitMode || 'fitBox', (v) => { node.fitMode = v; })),
      makeField('最大宽 maxW', makeNumInput(node.maxW ?? 300, 2, 10, 600, (n) => { node.maxW = n; })),
      makeField('最大高 maxH', makeNumInput(node.maxH ?? 180, 2, 10, 600, (n) => { node.maxH = n; })),
      makeField('缩放 Scale', makeNumInput(node.scale ?? 1, 0.02, 0.2, 2.5, (n) => { node.scale = n; })),
      makeField('互斥隐藏节点', makeSelect([['', '-- 无 --'], ...otherNodes], node.exclusiveNodeId || '', (v) => { node.exclusiveNodeId = v; }))
    );
    card3.append(g3);
    if (node.sourceType !== 'builtinIcon') {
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
        const dataUrl = await compressImageFileToDataUrl(f, 1024);
        pushSnapshot();
        const assetId = node.assetId || `asset_${Date.now().toString(36)}`;
        if (!calState.templateV2.assets) calState.templateV2.assets = {};
        calState.templateV2.assets[assetId] = dataUrl;
        node.assetId = assetId;
        await preloadTemplateAssets(calState.templateV2);
        setDirty(true);
        renderInspectorUI();
        renderCalCanvas();
      });
      card3.append(upBtn, upInp);
    }
  }
  container.appendChild(card3);

  // --- 卡 4：主页开关暴露 ---
  const card4 = makeCard('主页交互暴露');
  card4.append(
    makeField('主页快捷显隐开关文案 (可选)', makeTextInput(node.exposeToggle || '', (v) => { node.exposeToggle = v; }))
  );
  container.appendChild(card4);
}

// ============================================================================
// 7. 基准模板加载与表单同步
// ============================================================================

function renderBaseTemplateSelect() {
  const select = $('baseTemplateSelect');
  select.innerHTML = '';
  for (const tpl of getAllTemplates()) {
    const opt = document.createElement('option');
    opt.value = tpl.id;
    opt.textContent = `${tpl.name}${tpl.badge ? ` (${tpl.badge})` : ''}`;
    select.appendChild(opt);
  }
}

function syncTextInputsToUI() {
  const rs = calState.renderState;
  $('calTagInput').value = rs.tagText || '';
  $('calTimeInput').value = rs.time || '';
  $('calDateInput').value = rs.date || '';
  $('calWeekdayInput').value = rs.weekday || '';
  $('calLocationInput').value = rs.location || '';
  $('calRemarkInput').value = rs.remark || '';
  $('calVerifyInput').value = rs.verifyText || '';
  $('calCornerTitleInput').value = rs.cornerTitle || '';
  $('calCornerSubInput').value = rs.cornerSub || '';
  $('calCornerBadgeInput').value = rs.cornerBadge || '';
  $('calCodePrefixInput').value = rs.codePrefix || '';
  $('calCodeInput').value = rs.antiFakeCode || '';

  $('calShowLogoToggle').checked = Boolean(rs.showLogo);
  $('calShowCornerToggle').checked = rs.showCorner !== false;
  $('calShowVerifyToggle').checked = rs.showVerify !== false;
  $('calShowPatternToggle').checked = rs.showPattern !== false;
  $('calGlobalScaleInput').value = String(calState.templateV2?.globalScale ?? 1.0);
}

async function loadBaseTemplate(tplId) {
  const tpl = getTemplateById(tplId);
  calState.baseTemplateId = tpl.id;
  calState.templateV2 = migrateV1ToV2(tpl);
  calState.undoStack = [];
  calState.redoStack = [];
  updateUndoRedoButtons();

  const defs = calState.templateV2.defaults || {};
  const rs = calState.renderState;
  Object.assign(rs, DEFAULT_CAL_RENDER_STYLE);
  for (const k of [
    'tagText', 'verifyText', 'cornerTitle', 'cornerSub', 'cornerBadge', 'codePrefix',
    'scale', 'logoScale', 'cornerLogoScale', 'fontWeight', 'mainOpacity', 'verifyOpacity',
    'cornerOpacity', 'showPattern', 'patternOpacity', 'showLogo', 'showVerify', 'showCorner',
  ]) {
    if (defs[k] !== undefined) rs[k] = defs[k];
  }
  rs.logoImage = null;
  rs.cornerLogoImage = null;

  await preloadTemplateAssets(calState.templateV2);
  calState.selectedNodeId = calState.templateV2.roots[0]?.id || null;
  setDirty(false);
  syncTextInputsToUI();
  renderTreeUI();
  renderInspectorUI();
  renderCalCanvas();
  ensureCalFontsLoaded().then(() => renderCalCanvas());
}

function createDemoRefPhoto() {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1440;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.font = '600 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('演示底图（点击左上角上传原版模板样张）', c.width / 2, c.height * 0.45);
  const img = new Image();
  img.onload = () => {
    calState.refImage = img;
    $('calEmptyHint').style.display = 'none';
    renderCalCanvas();
    fitViewport();
  };
  img.src = c.toDataURL('image/jpeg', 0.9);
}

// ============================================================================
// 8. 导出 / 保存 / 专业画布交互绑定
// ============================================================================

function buildExportTemplatePayload(name, description, targetId) {
  const out = deepClone(calState.templateV2);
  out.schemaVersion = 2;
  out.id = targetId || `custom_${Date.now()}`;
  out.name = (name || out.name || '未命名精校模板').trim();
  out.description = (description || out.description || '通过 V2 精校工作台校准').trim();
  out.updatedAt = new Date().toISOString();
  const rs = calState.renderState;
  out.defaults = {
    ...(out.defaults || {}),
    tagText: rs.tagText,
    verifyText: rs.verifyText,
    cornerTitle: rs.cornerTitle,
    cornerSub: rs.cornerSub,
    cornerBadge: rs.cornerBadge,
    codePrefix: rs.codePrefix,
    scale: rs.scale,
    logoScale: rs.logoScale,
    cornerLogoScale: rs.cornerLogoScale,
    fontWeight: rs.fontWeight,
    mainOpacity: rs.mainOpacity,
    verifyOpacity: rs.verifyOpacity,
    cornerOpacity: rs.cornerOpacity,
    patternOpacity: rs.patternOpacity,
    showLogo: rs.showLogo,
    showVerify: rs.showVerify,
    showCorner: rs.showCorner,
    showPattern: rs.showPattern,
  };
  return out;
}

function getHitsAtPoint(cx, cy) {
  const hits = [];
  for (let i = calState.lastHitList.length - 1; i >= 0; i--) {
    const h = calState.lastHitList[i];
    const b = h.drawBox;
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) {
      hits.push(h);
    }
  }
  return hits;
}

function bindEvents() {
  $('undoBtn').addEventListener('click', performUndo);
  $('redoBtn').addEventListener('click', performRedo);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      calState.spacePressed = true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
      return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (!calState.selectedNodeId) return;

    const step = e.shiftKey ? 5 : 0.5;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const info = getNodeInfo(calState.selectedNodeId);
      if (!info) return;
      pushSnapshot();
      if (e.key === 'ArrowLeft') info.node.nudgeX = (info.node.nudgeX || 0) - step;
      if (e.key === 'ArrowRight') info.node.nudgeX = (info.node.nudgeX || 0) + step;
      if (e.key === 'ArrowUp') info.node.nudgeY = (info.node.nudgeY || 0) - step;
      if (e.key === 'ArrowDown') info.node.nudgeY = (info.node.nudgeY || 0) + step;
      setDirty(true);
      renderInspectorUI();
      renderCalCanvas();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelectedNode();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') calState.spacePressed = false;
  });

  // 顶部树选中节点操作条
  $('treeIndentBtn').addEventListener('click', () => {
    const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (!info || info.index <= 0) return;
    const prevSib = info.list[info.index - 1];
    if (!prevSib || (prevSib.type !== 'group' && prevSib.type !== 'box')) return;
    pushSnapshot();
    info.list.splice(info.index, 1);
    info.node.layoutMode = 'flow';
    prevSib.children.push(info.node);
    calState.collapsedTreeIds.delete(prevSib.id);
    setDirty(true);
    selectNode(info.node.id);
  });
  $('treeOutdentBtn').addEventListener('click', () => {
    const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (!info || info.depth <= 0 || !info.parentInfo) return;
    pushSnapshot();
    info.list.splice(info.index, 1);
    if (info.parentInfo.depth === 0) info.node.layoutMode = 'anchor';
    info.parentInfo.list.splice(info.parentInfo.index + 1, 0, info.node);
    setDirty(true);
    selectNode(info.node.id);
  });
  $('treeMoveUpBtn').addEventListener('click', () => {
    const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (!info || info.index <= 0) return;
    pushSnapshot();
    [info.list[info.index - 1], info.list[info.index]] = [info.list[info.index], info.list[info.index - 1]];
    setDirty(true);
    renderTreeUI();
    renderCalCanvas();
  });
  $('treeMoveDownBtn').addEventListener('click', () => {
    const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (!info || info.index >= info.list.length - 1) return;
    pushSnapshot();
    [info.list[info.index + 1], info.list[info.index]] = [info.list[info.index], info.list[info.index + 1]];
    setDirty(true);
    renderTreeUI();
    renderCalCanvas();
  });
  $('treeDupBtn').addEventListener('click', () => {
    const info = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (!info) return;
    pushSnapshot();
    const copy = reassignIds(deepClone(info.node));
    copy.name = `${info.node.name}-副本`;
    info.list.splice(info.index + 1, 0, copy);
    setDirty(true);
    selectNode(copy.id);
  });

  // 新增节点（限制最大嵌套深度 4 层）
  $('addNodeBtn').addEventListener('click', () => {
    const type = $('addNodeTypeSelect').value;
    const newNode = createNode(type);
    pushSnapshot();

    const selInfo = calState.selectedNodeId ? getNodeInfo(calState.selectedNodeId) : null;
    if (selInfo && (selInfo.node.type === 'group' || selInfo.node.type === 'box') && selInfo.depth < 3) {
      selInfo.node.children.push(newNode);
    } else if (selInfo && selInfo.parent) {
      selInfo.parent.children.splice(selInfo.index + 1, 0, newNode);
    } else {
      const root0 = calState.templateV2.roots[0];
      if (root0 && (root0.type === 'group' || root0.type === 'box')) {
        root0.children.push(newNode);
      } else {
        newNode.layoutMode = 'anchor';
        calState.templateV2.roots.push(newNode);
      }
    }

    setDirty(true);
    selectNode(newNode.id);
    showToast(`已新增 ${type} 节点`);
  });

  $('baseTemplateSelect').addEventListener('change', async (e) => {
    await loadBaseTemplate(e.target.value);
    showToast('已切换基准模板');
  });

  const triggerRef = () => $('refInput').click();
  $('pickRefBtn').addEventListener('click', triggerRef);
  $('sidePickRefBtn').addEventListener('click', triggerRef);
  $('loadDemoRefBtn').addEventListener('click', createDemoRefPhoto);
  $('refInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await fileToDataUrl(file);
      const rawImg = await loadImageFromSrc(url);
      const { img, downscaled, origW, origH } = await normalizeRefImageForCanvas(rawImg);
      calState.refImage = img;
      $('calEmptyHint').style.display = 'none';
      renderCalCanvas();
      fitViewport();
      if (downscaled) {
        showToast(`已加载样张（原图 ${origW}×${origH}，已等比适配至 ${img.naturalWidth}×${img.naturalHeight} 防显存溢出）`, 3600);
      } else {
        showToast(`已加载样张 (${img.naturalWidth}×${img.naturalHeight})`);
      }
    } catch (err) {
      showToast('样张读取失败，请更换 JPG/PNG 格式重试');
    }
    e.target.value = '';
  });

  $('compareModeTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-tab');
    if (!btn) return;
    document.querySelectorAll('#compareModeTabs .mode-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    calState.compareMode = btn.dataset.mode;
    renderCalCanvas();
  });
  $('overlayAlphaRange').addEventListener('input', (e) => {
    calState.overlayAlpha = parseFloat(e.target.value);
    $('overlayAlphaLabel').textContent = `${Math.round(calState.overlayAlpha * 100)}%`;
    renderCalCanvas();
  });
  const holdBtn = $('holdRefBtn');
  holdBtn.addEventListener('mousedown', () => { calState.tempHoldRef = true; renderCalCanvas(); });
  window.addEventListener('mouseup', () => {
    if (calState.tempHoldRef) { calState.tempHoldRef = false; renderCalCanvas(); }
  });

  $('zoomInBtn').addEventListener('click', () => zoomAt(calState.zoom * 1.25));
  $('zoomOutBtn').addEventListener('click', () => zoomAt(calState.zoom / 1.25));
  $('zoomFitBtn').addEventListener('click', fitViewport);
  $('zoom100Btn').addEventListener('click', () => zoomAt(1));
  $('zoom200Btn').addEventListener('click', () => zoomAt(2));
  $('focusBottomLeftBtn').addEventListener('click', () => focusCorner('bottom-left'));
  $('focusBottomRightBtn').addEventListener('click', () => focusCorner('bottom-right'));
  $('showGridToggle').addEventListener('change', (e) => { calState.showGrid = e.target.checked; renderCalCanvas(); });

  // 画布交互：平移视口 / 拖拽选中元素 nudge / Hover 预高亮 / 同点循环穿透拾取
  const vp = $('calViewport');
  let dragMode = null; // 'pan' | 'nudge'
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origPanX = 0;
  let origPanY = 0;
  let origNudgeX = 0;
  let origNudgeY = 0;
  let nudgeTargetNode = null;

  vp.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;

    const rect = vp.getBoundingClientRect();
    const cx = (e.clientX - rect.left - calState.panX) / calState.zoom;
    const cy = (e.clientY - rect.top - calState.panY) / calState.zoom;

    // 若未按 Space 且点中当前选中元素 drawBox，则直接拖拽元素 nudge
    const selHit = !calState.spacePressed && calState.selectedNodeId
      ? calState.lastHitList.find((h) => h.nodeId === calState.selectedNodeId)
      : null;

    if (
      selHit &&
      cx >= selHit.drawBox.x && cx <= selHit.drawBox.x + selHit.drawBox.w &&
      cy >= selHit.drawBox.y && cy <= selHit.drawBox.y + selHit.drawBox.h
    ) {
      const info = getNodeInfo(calState.selectedNodeId);
      if (info) {
        dragMode = 'nudge';
        nudgeTargetNode = info.node;
        origNudgeX = info.node.nudgeX || 0;
        origNudgeY = info.node.nudgeY || 0;
        vp.style.cursor = 'move';
        return;
      }
    }

    dragMode = 'pan';
    origPanX = calState.panX;
    origPanY = calState.panY;
    vp.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (dragMode === 'nudge' && nudgeTargetNode) {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
        moved = true;
        pushSnapshot();
      }
      if (moved) {
        calState.isNudging = true;
        const factor = calState.zoom * (calState.lastU || 1);
        nudgeTargetNode.nudgeX = Math.round((origNudgeX + dx / factor) * 2) / 2;
        nudgeTargetNode.nudgeY = Math.round((origNudgeY + dy / factor) * 2) / 2;
        setDirty(true);
        renderCalCanvas();
      }
      return;
    }

    if (dragMode === 'pan') {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      calState.panX = origPanX + dx;
      calState.panY = origPanY + dy;
      applyViewportTransform();
      return;
    }

    // 未拖拽时更新 Hover 预高亮与光标提示
    const rect = vp.getBoundingClientRect();
    if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
      const cx = (e.clientX - rect.left - calState.panX) / calState.zoom;
      const cy = (e.clientY - rect.top - calState.panY) / calState.zoom;
      const selHit = !calState.spacePressed && calState.selectedNodeId
        ? calState.lastHitList.find((h) => h.nodeId === calState.selectedNodeId)
        : null;
      const inSelected = Boolean(
        selHit && cx >= selHit.drawBox.x && cx <= selHit.drawBox.x + selHit.drawBox.w &&
        cy >= selHit.drawBox.y && cy <= selHit.drawBox.y + selHit.drawBox.h
      );
      vp.style.cursor = inSelected ? 'move' : '';
      const hits = getHitsAtPoint(cx, cy);
      const leaf = hits.find((h) => h.isLeaf) || hits[0] || null;
      const nextHover = leaf ? leaf.nodeId : null;
      if (nextHover !== calState.hoveredNodeId) {
        calState.hoveredNodeId = nextHover;
        renderCalCanvas();
      }
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (!dragMode) return;
    const prevMode = dragMode;
    dragMode = null;
    nudgeTargetNode = null;
    calState.isNudging = false;
    vp.classList.remove('dragging');
    vp.style.cursor = '';

    if (prevMode === 'nudge' && moved) {
      renderCalCanvas();
      renderInspectorUI();
      return;
    }

    if (!moved) {
      const rect = vp.getBoundingClientRect();
      const cx = (e.clientX - rect.left - calState.panX) / calState.zoom;
      const cy = (e.clientY - rect.top - calState.panY) / calState.zoom;
      const hits = getHitsAtPoint(cx, cy);
      if (hits.length === 0) {
        selectNode(null);
        return;
      }

      const sameSpot = calState.lastPickPoint &&
        Math.hypot(cx - calState.lastPickPoint.x, cy - calState.lastPickPoint.y) < 4;

      if (e.altKey || sameSpot) {
        const candidates = e.altKey ? hits : hits;
        calState.lastPickCycleIdx = sameSpot ? (calState.lastPickCycleIdx + 1) % candidates.length : 0;
        if (e.altKey && !sameSpot && candidates.length > 1 && candidates[0].nodeId === calState.selectedNodeId) {
          calState.lastPickCycleIdx = 1;
        }
        calState.lastPickPoint = { x: cx, y: cy };
        selectNode(candidates[calState.lastPickCycleIdx].nodeId);
      } else {
        calState.lastPickPoint = { x: cx, y: cy };
        calState.lastPickCycleIdx = 0;
        const leaf = hits.find((h) => h.isLeaf) || hits[0];
        selectNode(leaf.nodeId);
      }
    }
  });

  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = vp.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAt(calState.zoom * factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  // 顶部全局缩放（纳入 Undo）
  let gsPushed = false;
  $('calGlobalScaleInput').addEventListener('focus', () => { gsPushed = false; });
  $('calGlobalScaleInput').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v)) {
      if (!gsPushed) { pushSnapshot(); gsPushed = true; }
      calState.templateV2.globalScale = Math.max(0.4, Math.min(2, v));
      setDirty(true);
      renderCalCanvas();
    }
  });

  const bindToggle = (id, key) => {
    $(id).addEventListener('change', (e) => {
      calState.renderState[key] = e.target.checked;
      renderCalCanvas();
    });
  };
  bindToggle('calShowLogoToggle', 'showLogo');
  bindToggle('calShowCornerToggle', 'showCorner');
  bindToggle('calShowVerifyToggle', 'showVerify');
  bindToggle('calShowPatternToggle', 'showPattern');

  $('calPickLogoBtn').addEventListener('click', () => $('calLogoInput').click());
  $('calLogoInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const dataUrl = await compressImageFileToDataUrl(f, 1024);
    const img = await loadImageFromSrc(dataUrl);
    pushSnapshot();
    calState.renderState.logoImage = img;
    calState.renderState.showLogo = true;
    $('calShowLogoToggle').checked = true;
    const logoNode = findNodeInTree(calState.templateV2.roots, 'brand_logo') || findNodeInTree(calState.templateV2.roots, 'mw_brand_logo');
    if (logoNode) {
      if (!calState.templateV2.assets) calState.templateV2.assets = {};
      calState.templateV2.assets.asset_brand_logo = dataUrl;
      logoNode.assetId = 'asset_brand_logo';
    }
    setDirty(true);
    renderCalCanvas();
    e.target.value = '';
  });
  $('calClearLogoBtn').addEventListener('click', () => {
    pushSnapshot();
    calState.renderState.logoImage = null;
    calState.renderState.showLogo = false;
    $('calShowLogoToggle').checked = false;
    const logoNode = findNodeInTree(calState.templateV2?.roots, 'brand_logo') || findNodeInTree(calState.templateV2?.roots, 'mw_brand_logo');
    if (logoNode && logoNode.assetId) {
      if (calState.templateV2?.assets) delete calState.templateV2.assets[logoNode.assetId];
      logoNode.assetId = '';
    }
    setDirty(true);
    renderInspectorUI();
    renderCalCanvas();
  });

  $('calPickCornerLogoBtn').addEventListener('click', () => $('calCornerLogoInput').click());
  $('calCornerLogoInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const dataUrl = await compressImageFileToDataUrl(f, 1024);
    const img = await loadImageFromSrc(dataUrl);
    pushSnapshot();
    calState.renderState.cornerLogoImage = img;
    calState.renderState.showCorner = true;
    $('calShowCornerToggle').checked = true;
    const cNode = findNodeInTree(calState.templateV2.roots, 'corner_logo_img');
    if (cNode) {
      if (!calState.templateV2.assets) calState.templateV2.assets = {};
      calState.templateV2.assets.asset_corner_logo = dataUrl;
      cNode.assetId = 'asset_corner_logo';
    }
    setDirty(true);
    renderCalCanvas();
    e.target.value = '';
  });
  $('calClearCornerLogoBtn').addEventListener('click', () => {
    pushSnapshot();
    calState.renderState.cornerLogoImage = null;
    const cNode = findNodeInTree(calState.templateV2?.roots, 'corner_logo_img');
    if (cNode && cNode.assetId) {
      if (calState.templateV2?.assets) delete calState.templateV2.assets[cNode.assetId];
      cNode.assetId = '';
    }
    setDirty(true);
    renderInspectorUI();
    renderCalCanvas();
  });

  const bindRsText = (id, key) => {
    $(id).addEventListener('input', (e) => {
      calState.renderState[key] = e.target.value;
      renderCalCanvas();
      ensureCalFontsLoaded().then(() => renderCalCanvas());
    });
  };
  bindRsText('calTagInput', 'tagText');
  bindRsText('calTimeInput', 'time');
  bindRsText('calWeekdayInput', 'weekday');
  bindRsText('calLocationInput', 'location');
  bindRsText('calRemarkInput', 'remark');
  bindRsText('calVerifyInput', 'verifyText');
  bindRsText('calCornerTitleInput', 'cornerTitle');
  bindRsText('calCornerSubInput', 'cornerSub');
  bindRsText('calCornerBadgeInput', 'cornerBadge');
  bindRsText('calCodePrefixInput', 'codePrefix');
  bindRsText('calCodeInput', 'antiFakeCode');

  $('calDateInput').addEventListener('input', (e) => {
    calState.renderState.date = e.target.value;
    calState.renderState.weekday = getWeekdayLabel(e.target.value);
    $('calWeekdayInput').value = calState.renderState.weekday;
    renderCalCanvas();
  });
  $('calTwoLineDemoBtn').addEventListener('click', () => {
    calState.renderState.location = '北京市朝阳区建国门外大街甲1号国贸大厦A座28层会议室';
    $('calLocationInput').value = calState.renderState.location;
    renderCalCanvas();
  });

  $('importTplBtn').addEventListener('click', () => $('importTplInput').click());
  $('importTplInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const isV2 = parsed && typeof parsed === 'object' && parsed.schemaVersion === 2 && Array.isArray(parsed.roots);
      const isV1 = parsed && typeof parsed === 'object' && parsed.calibration;
      if (!isV2 && !isV1) throw new Error('无效的模板配置文件');

      const saved = saveCustomTemplate({
        ...parsed,
        id: parsed.id || `custom_${Date.now()}`,
        name: parsed.name || file.name.replace(/\.json$/i, ''),
      });
      const latest = saved.find((t) => t.id === (parsed.id || saved[0].id)) || saved[0];
      renderBaseTemplateSelect();
      await loadBaseTemplate(latest.id);
      $('baseTemplateSelect').value = latest.id;
      showToast(`已导入模板「${latest.name}」`);
    } catch (err) {
      showToast(`导入失败：${err.message}`);
    }
    e.target.value = '';
  });

  $('resetCalBtn').addEventListener('click', async () => {
    await loadBaseTemplate(calState.baseTemplateId);
    showToast('已重置为基准模板');
  });

  $('openSaveModalBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const isCustom = currentTpl.scope === 'custom';
    $('overwriteWrap').hidden = !isCustom;
    $('saveOverwriteCheck').checked = isCustom;
    $('saveTplName').value = isCustom ? currentTpl.name : `${currentTpl.name}-精校版`;
    $('saveTplDesc').value = isCustom ? currentTpl.description || '' : '通过 V2 精校工作台校准保存';
    $('saveTemplateModal').hidden = false;
  });
  $('closeSaveModalBtn').addEventListener('click', () => { $('saveTemplateModal').hidden = true; });
  $('saveTemplateForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const overwrite = currentTpl.scope === 'custom' && $('saveOverwriteCheck').checked;
    const payload = buildExportTemplatePayload(
      $('saveTplName').value,
      $('saveTplDesc').value,
      overwrite ? currentTpl.id : undefined
    );
    try {
      saveCustomTemplate(payload);
      calState.baseTemplateId = payload.id;
      renderBaseTemplateSelect();
      $('baseTemplateSelect').value = payload.id;
      setDirty(false);
      $('saveTemplateModal').hidden = true;
      showToast(`已保存 V2 模板「${payload.name}」，返回主页即可选用！`, 3200);
    } catch (err) {
      showToast(`保存失败：${err.message}`, 3800);
    }
  });

  $('exportCodeBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    $('exportTplName').value = currentTpl.scope === 'custom' ? currentTpl.name : `${currentTpl.name}-V2`;
    const payload = buildExportTemplatePayload($('exportTplName').value, 'V2 精校导出模板', currentTpl.id);
    $('exportCodeText').value = JSON.stringify(payload, null, 2);
    $('exportCodeModal').hidden = false;
  });
  $('exportTplName').addEventListener('input', () => {
    const payload = buildExportTemplatePayload($('exportTplName').value, 'V2 精校导出模板');
    $('exportCodeText').value = JSON.stringify(payload, null, 2);
  });
  $('closeExportCodeBtn').addEventListener('click', () => { $('exportCodeModal').hidden = true; });
  $('copyExportCodeBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('exportCodeText').value);
      showToast('已复制 JSON');
    } catch (_) {
      $('exportCodeText').select();
      document.execCommand('copy');
      showToast('已复制 JSON');
    }
  });
  $('downloadTplFileBtn').addEventListener('click', () => {
    const name = $('exportTplName').value.trim() || 'watercam-v2-template';
    const safeFileName = sanitizeFilename(name, 'watercam-v2-template');
    const payload = buildExportTemplatePayload(name, 'V2 精校导出模板');
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName}.watercam.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  $('downloadEncFileBtn').addEventListener('click', async () => {
    const pass = $('exportVaultPass').value.trim();
    if (!pass) { showToast('请先输入专属口令'); return; }
    const name = $('exportTplName').value.trim() || 'watercam-v2-template';
    const payload = buildExportTemplatePayload(name, '口令加密专属定制模板');
    payload.scope = 'vault';
    payload.badge = '专属';
    try {
      const { filename, jsonText } = await encryptTemplatePayload(payload, pass);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`已导出加密包 ${filename}`, 3500);
    } catch (err) {
      showToast(`加密导出失败：${err.message}`);
    }
  });

  $('openReplaceServerBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    $('serverTplName').value = currentTpl.name.replace(/-精校版$/, '') || currentTpl.name;
    $('serverTplId').value = currentTpl.id;
    $('replaceServerModal').hidden = false;
  });
  $('closeReplaceServerBtn').addEventListener('click', () => { $('replaceServerModal').hidden = true; });
  $('replaceServerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = $('serverVaultPass').value.trim();
    if (!pass) return;
    const tplName = $('serverTplName').value.trim();
    const targetId = $('serverTplId').value.trim() || calState.baseTemplateId;
    const payload = buildExportTemplatePayload(tplName, '口令加密专属定制模板', targetId);
    payload.scope = 'vault';
    payload.badge = '专属';
    try {
      const { filename, jsonText } = await encryptTemplatePayload(payload, pass);
      if (APP_CONFIG.publishVaultEndpoint) {
        const res = await fetch(APP_CONFIG.publishVaultEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename, content: jsonText }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        showToast(`已替换服务器模板 ${filename}`);
      } else {
        const blob = new Blob([jsonText], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(`已生成替换包 ${filename}`);
      }
      $('replaceServerModal').hidden = true;
      setDirty(false);
    } catch (err) {
      showToast(`替换失败：${err.message}`);
    }
  });
}

async function ensureCalFontsLoaded() {
  if (!document.fonts || !document.fonts.load) return;
  const rs = calState.renderState;
  const bodySample = `${rs.location || ''}${rs.remark || ''}${rs.date || ''}${rs.weekday || ''}${rs.verifyText || ''}${rs.cornerTitle || ''}${rs.cornerSub || ''}${rs.cornerBadge || ''}${rs.codePrefix || ''}${rs.antiFakeCode || ''}0123456789.`;
  try {
    await Promise.all([
      document.fonts.load('600 48px "WaterCamNum"', rs.time || '14:03'),
      document.fonts.load('900 40px "WaterCamTag"', rs.tagText || '打卡'),
      document.fonts.load(`${rs.fontWeight || 500} 36px "Inter"`, '0123456789.'),
      document.fonts.load('500 36px "Noto Sans"', '0123456789.'),
      document.fonts.load(`${rs.fontWeight || 500} 36px "Roboto"`, '0123456789.'),
      document.fonts.load('600 24px "Roboto Mono"', `${rs.antiFakeCode || ''}0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`),
      document.fonts.load(`${rs.fontWeight || 500} 36px "MiSans"`, bodySample),
      document.fonts.load('700 22px "MiSans"', `${rs.cornerSub || ''}${rs.cornerBadge || ''}`),
    ]);
    await document.fonts.ready;
  } catch (_) {}
}

async function init() {
  if ($('calVersionBadge')) {
    $('calVersionBadge').textContent = `v${APP_CONFIG.version}`;
  }
  renderBaseTemplateSelect();
  bindEvents();
  const urlTplId = new URLSearchParams(location.search).get('tpl');
  await loadBaseTemplate(urlTplId || 'classic_checkin');
  $('baseTemplateSelect').value = calState.baseTemplateId;
  createDemoRefPhoto();
  await ensureCalFontsLoaded();
  renderCalCanvas();
}

init();
