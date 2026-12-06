import { APP_CONFIG } from './config.js';
import {
  TEMPLATES,
  CUSTOM_TEMPLATES_KEY,
  DEFAULT_CALIBRATION,
  getAllTemplates,
  getTemplateById,
  saveCustomTemplate,
  deleteCustomTemplate,
  getWeekdayLabel,
  generateRandomCode,
  getVisualCharUnits,
  sliceByVisualUnits,
  preloadTemplateAssets,
  extractTemplateMeta,
} from './templates.js';
import { injectExifDateTime } from './exif.js';
import { unlockVaultTemplateByPassphrase, lockVaultTemplate, clearAllVaultTemplates } from './vault.js';

const STORAGE_KEY = 'watercam_state_v1';
const PRESETS_KEY = 'watercam_presets_v1';
const DISCLAIMER_KEY = 'watercam_disclaimer_accepted_v1';
const REQUESTS_KEY = 'watercam_template_requests_v1';
const LOGO_PRESETS = {};
const CORNER_LOGO_PRESETS = {};

const $ = (id) => document.getElementById(id);

/** 获取当前本地日期与时间 */
function getNowParts() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return { date, time, weekday: getWeekdayLabel(date) };
}

/** 集中状态管理 */
const nowParts = getNowParts();
const state = {
  templateId: TEMPLATES[0].id,
  date: nowParts.date,
  time: nowParts.time,
  weekday: nowParts.weekday,
  tagText: APP_CONFIG.defaults.tagText,
  location: APP_CONFIG.defaults.location,
  remark: APP_CONFIG.defaults.remark,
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
  syncExif: true,
  aspectMode: APP_CONFIG.defaultAspectMode || 'standard_auto',
  logoPreset: '',
  cornerLogoPreset: '',
  calibration: { ...DEFAULT_CALIBRATION },

  // 运行时非持久化图像对象
  photoImage: null,
  photoName: 'watercam',
  logoImage: null,
  cornerLogoImage: null,
};

let presets = [...APP_CONFIG.defaultPresets];
let toastTimer = null;
let applyTemplateToken = 0;

function sanitizeFilename(name, fallback = 'watercam') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .trim();
  return cleaned || fallback;
}

const DEFAULT_TEMPLATE_STYLE_STATE = {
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

function showToast(msg, duration = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), duration);
}

/** 读取/保存本地状态 */
function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const allowedKeys = [
        'templateId', 'tagText', 'location', 'remark', 'verifyText',
        'cornerTitle', 'cornerSub', 'cornerBadge', 'codePrefix',
        'scale', 'logoScale', 'cornerLogoScale', 'fontWeight',
        'mainOpacity', 'verifyOpacity', 'cornerOpacity',
        'showPattern', 'patternOpacity', 'showLogo', 'showVerify', 'showCorner', 'syncExif',
        'aspectMode', 'logoPreset', 'cornerLogoPreset',
      ];
      for (const k of allowedKeys) {
        if (parsed[k] !== undefined) state[k] = parsed[k];
      }
    }
    const rawPresets = localStorage.getItem(PRESETS_KEY);
    if (rawPresets) {
      const arr = JSON.parse(rawPresets);
      if (Array.isArray(arr) && arr.length) presets = arr;
    }
  } catch (err) {
    console.warn('读取本地缓存失败，使用默认配置:', err);
  }
}

function saveState() {
  try {
    const toSave = {
      templateId: state.templateId,
      tagText: state.tagText,
      location: state.location,
      remark: state.remark,
      verifyText: state.verifyText,
      cornerTitle: state.cornerTitle,
      cornerSub: state.cornerSub,
      cornerBadge: state.cornerBadge,
      codePrefix: state.codePrefix,
      scale: state.scale,
      logoScale: state.logoScale,
      cornerLogoScale: state.cornerLogoScale,
      fontWeight: state.fontWeight,
      mainOpacity: state.mainOpacity,
      verifyOpacity: state.verifyOpacity,
      cornerOpacity: state.cornerOpacity,
      showPattern: state.showPattern,
      patternOpacity: state.patternOpacity,
      showLogo: state.showLogo,
      showVerify: state.showVerify,
      showCorner: state.showCorner,
      syncExif: state.syncExif,
      aspectMode: state.aspectMode,
      logoPreset: state.logoPreset,
      cornerLogoPreset: state.cornerLogoPreset,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch (err) {
    console.warn('保存本地缓存失败:', err);
  }
}

function savePresets() {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch (err) {
    console.warn('保存常用地点失败:', err);
  }
}

/** 生成演示底图（方便用户无图时也能立刻预览水印效果） */
function createDemoPhoto() {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1440;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.45, '#475569');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // 装饰网格和柔和光斑
  ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
  ctx.beginPath();
  ctx.arc(260, 320, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.beginPath();
  ctx.arc(820, 660, 310, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.font = '600 42px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('演示底图（3:4 竖版）', c.width / 2, c.height * 0.42);
  ctx.font = '400 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('点击下方「从相册选图」或「拍照」替换为你的真实照片', c.width / 2, c.height * 0.47);

  const img = new Image();
  img.onload = () => {
    state.photoImage = img;
    state.photoName = 'demo';
    $('canvasStage').classList.add('has-image');
    $('emptyHint').style.display = 'none';
    renderPreview();
  };
  img.src = c.toDataURL('image/jpeg', 0.9);
}

/** 将任意比例的原图先统一为标准分辨率（默认竖/方图 768×1024，横图 1024×768） */
function normalizeToStandardSize(srcW, srcH, aspectMode = state.aspectMode) {
  const shortSide = APP_CONFIG.standardShortSide || 768;
  const longSide = APP_CONFIG.standardLongSide || 1024;
  const maxLongSide = APP_CONFIG.standardMaxLongSide || 1600;
  const safeSrcW = Math.max(1, Number(srcW) || shortSide);
  const safeSrcH = Math.max(1, Number(srcH) || longSide);

  if (aspectMode === 'portrait_3_4') {
    return { w: shortSide, h: longSide };
  }
  if (aspectMode === 'landscape_4_3') {
    return { w: longSide, h: shortSide };
  }
  if (aspectMode === 'original') {
    const minDim = Math.min(safeSrcW, safeSrcH);
    const ratio = shortSide / minDim;
    let w = Math.max(1, Math.round(safeSrcW * ratio));
    let h = Math.max(1, Math.round(safeSrcH * ratio));
    const maxDim = Math.max(w, h);
    if (maxDim > maxLongSide) {
      const capRatio = maxLongSide / maxDim;
      w = Math.max(1, Math.round(w * capRatio));
      h = Math.max(1, Math.round(h * capRatio));
    }
    // 防止极端细长图（如 100×5000）短边塌缩导致水印不可见
    const minEdgeGuard = 240;
    if (Math.min(w, h) < minEdgeGuard) {
      const boost = minEdgeGuard / Math.min(w, h);
      w = Math.min(maxLongSide * 2, Math.round(w * boost));
      h = Math.min(maxLongSide * 2, Math.round(h * boost));
    }
    return { w, h };
  }

  // standard_auto: 横图统一 1024×768，竖图/方图统一 768×1024
  return safeSrcW > safeSrcH
    ? { w: longSide, h: shortSide }
    : { w: shortSide, h: longSide };
}

/** 将底图居中裁剪铺满标准画布后，再叠加水印（预览与导出共用同一套标准尺寸） */
function drawComposition(canvas) {
  if (!state.photoImage) return false;
  const img = state.photoImage;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const { w, h } = normalizeToStandardSize(srcW, srcH);

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const coverScale = Math.max(w / srcW, h / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const dx = (w - drawW) / 2;
  const dy = (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  const tpl = getTemplateById(state.templateId);
  tpl.render(ctx, w, h, state, {
    onAssetLoaded: () => {
      if (state.photoImage) renderPreview();
    },
  });
  return true;
}

function renderPreview() {
  const canvas = $('previewCanvas');
  if (!state.photoImage) {
    canvas.width = 0;
    canvas.height = 0;
    return;
  }
  drawComposition(canvas);
}

/** 应用指定模板的约束与默认配置（公共模板不加载任何第三方 Logo） */
function applyTemplate(tpl, { silent = false, updateUrl = true } = {}) {
  const token = ++applyTemplateToken;
  state.templateId = tpl.id;
  state.customToggles = {};
  state.calibration = { ...DEFAULT_CALIBRATION, ...(tpl.calibration || {}) };
  if (tpl.defaults) {
    const {
      logoPreset,
      cornerLogoPreset,
      customLogoDataUrl,
      customCornerLogoDataUrl,
      ...restDefaults
    } = tpl.defaults;
    // 先复位通用样式/开关默认值，避免上一个模板的参数残留污染新模板
    Object.assign(state, DEFAULT_TEMPLATE_STYLE_STATE, restDefaults);
    if (customLogoDataUrl) {
      const img = new Image();
      img.onload = () => {
        if (token !== applyTemplateToken) return;
        state.logoImage = img;
        updateFieldVisibility();
        renderPreview();
      };
      img.src = customLogoDataUrl;
    } else if (logoPreset) {
      applyLogoPreset(logoPreset, { silent: true });
    } else {
      state.logoPreset = '';
      state.logoImage = null;
    }

    if (customCornerLogoDataUrl) {
      const img = new Image();
      img.onload = () => {
        if (token !== applyTemplateToken) return;
        state.cornerLogoImage = img;
        updateFieldVisibility();
        renderPreview();
      };
      img.src = customCornerLogoDataUrl;
    } else if (cornerLogoPreset) {
      applyCornerLogoPreset(cornerLogoPreset, { silent: true });
    } else {
      state.cornerLogoPreset = '';
      state.cornerLogoImage = null;
    }
    syncInputsFromState();
  }
  if (updateUrl && location.protocol.startsWith('http')) {
    try {
      const url = new URL(location.href);
      if (tpl.scope === 'personal') {
        url.searchParams.set('tpl', tpl.id);
      } else {
        url.searchParams.delete('tpl');
      }
      history.replaceState(null, '', url.toString());
    } catch (_) {}
  }
  saveState();
  renderTemplatesUI();
  updateFieldVisibility();
  syncLocationLimit({ notify: !silent });
  preloadTemplateAssets(tpl).then(() => renderPreview());
  ensureWatermarkFontsLoaded().then(() => {
    if (state.photoImage) renderPreview();
  });
  renderPreview();
  if (!silent) showToast(`已切换至「${tpl.name}」模板`);
}

/** 渲染模板选择卡片（区分通用模板、本地精校模板与个人定制模板） */
function renderTemplatesUI() {
  const grid = $('templateGrid');
  grid.innerHTML = '';

  const allTemplates = getAllTemplates();
  const groups = [
    { key: 'public', label: '通用模板（默认 · 无第三方 Logo）' },
    { key: 'custom', label: '本地精校模板（已校准保存）' },
    { key: 'vault', label: '专属定制模板（口令已解锁）' },
  ];

  for (const grp of groups) {
    const items = allTemplates.filter((t) => (t.scope || 'public') === grp.key);
    if (!items.length) continue;

    const header = document.createElement('div');
    header.className = 'template-group-label';
    header.textContent = grp.label;
    grid.appendChild(header);

    for (const tpl of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `template-item${tpl.id === state.templateId ? ' active' : ''}`;
      btn.innerHTML = `
        <div class="template-name">
          <span>${tpl.name}</span>
          ${tpl.badge ? `<span class="template-badge">${tpl.badge}</span>` : ''}
        </div>
        <div class="template-desc">${tpl.description || ''}</div>
      `;
      if (tpl.scope === 'custom') {
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;margin-top:6px;';
        const editLink = document.createElement('a');
        editLink.href = `./calibrate.html?tpl=${encodeURIComponent(tpl.id)}`;
        editLink.className = 'btn btn-sm';
        editLink.style.cssText = 'padding:2px 8px;font-size:11px;';
        editLink.textContent = '继续精校';
        editLink.addEventListener('click', (e) => e.stopPropagation());

        const delBtn = document.createElement('span');
        delBtn.className = 'btn btn-sm btn-ghost';
        delBtn.style.cssText = 'padding:2px 8px;font-size:11px;';
        delBtn.textContent = '删除';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteCustomTemplate(tpl.id);
          if (state.templateId === tpl.id) applyTemplate(TEMPLATES[0], { silent: true });
          else renderTemplatesUI();
          showToast(`已删除精校模板「${tpl.name}」`);
        });
        actions.append(editLink, delBtn);
        btn.appendChild(actions);
      } else if (tpl.scope === 'vault') {
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px;';
        const tag = document.createElement('span');
        tag.style.cssText = 'font-size:11px;color:var(--text-muted);';
        tag.textContent = tpl.remembered ? '已缓存在本机' : '仅本次有效';

        const lockBtn = document.createElement('span');
        lockBtn.className = 'btn btn-sm btn-ghost';
        lockBtn.style.cssText = 'padding:2px 8px;font-size:11px;';
        lockBtn.textContent = '锁定清除';
        lockBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          lockVaultTemplate(tpl.id);
          if (state.templateId === tpl.id) applyTemplate(TEMPLATES[0], { silent: true });
          else renderTemplatesUI();
          showToast(`已锁定并清除专属模板「${tpl.name}」`);
        });
        actions.append(tag, lockBtn);
        btn.appendChild(actions);
      }
      btn.addEventListener('click', () => applyTemplate(tpl));
      grid.appendChild(btn);
    }
  }

  const activeTpl = getTemplateById(state.templateId);
  const noticeEl = $('templateNotice');
  if (noticeEl) {
    if (activeTpl.notice) {
      noticeEl.textContent = activeTpl.notice;
      noticeEl.hidden = false;
    } else {
      noticeEl.textContent = '';
      noticeEl.hidden = true;
    }
  }
}

/** 渲染常用地点胶囊 */
function renderPresetsUI() {
  const bar = $('presetsBar');
  bar.innerHTML = '';
  presets.forEach((loc) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'preset-chip';
    chip.title = loc;
    chip.textContent = loc;
    chip.addEventListener('click', () => {
      state.location = loc;
      $('locationInput').value = loc;
      syncLocationLimit({ notify: true });
      saveState();
      renderPreview();
    });
    bar.appendChild(chip);
  });
}

function getLocationConstraints() {
  const tpl = getTemplateById(state.templateId);
  let maxLines = null;
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.type === 'text' && n.bindField === 'location' && n.multiline && n.maxLines > 0) {
        maxLines = n.maxLines;
        return;
      }
      if (Array.isArray(n.children)) walk(n.children);
    }
  };
  walk(tpl?.roots);
  return {
    maxUnits: tpl?.maxLocationChars ?? null,
    maxLines,
  };
}

function clampLocationLines(str, maxLines) {
  if (!maxLines || maxLines <= 0) return str;
  const lines = String(str || '').split(/\r?\n/);
  if (lines.length <= maxLines) return str;
  return lines.slice(0, maxLines).join('\n');
}

function syncLocationLimit({ notify = false } = {}) {
  const { maxUnits, maxLines } = getLocationConstraints();
  const input = $('locationInput');
  const counter = $('locationCounter');
  if (!input) return;

  let locVal = state.location || '';
  let changed = false;
  if (maxLines) {
    const lineClamped = clampLocationLines(locVal, maxLines);
    if (lineClamped !== locVal) {
      locVal = lineClamped;
      changed = true;
    }
  }

  if (maxUnits) {
    input.removeAttribute('maxlength');
    input.placeholder = `输入地点（最多${maxLines || 2}行共${maxUnits}字，2个英文算1字，回车或超行宽自动换行）`;
    const curUnits = getVisualCharUnits(locVal);
    if (curUnits > maxUnits + 1e-6) {
      locVal = sliceByVisualUnits(locVal, maxUnits);
      changed = true;
    }
    if (changed) {
      state.location = locVal;
      input.value = state.location;
      saveState();
      if (notify) showToast(`当前模板地址限 ${maxLines || 2} 行 ${maxUnits} 字以内，已自动截断`);
    }
    if (counter) {
      const used = getVisualCharUnits(state.location || '');
      const usedText = Number.isInteger(used) ? String(used) : used.toFixed(1);
      counter.textContent = `${usedText}/${maxUnits} 字（2英文=1字，最多${maxLines || 2}行）`;
      counter.classList.toggle('at-limit', used >= maxUnits);
    }
  } else {
    if (changed) {
      state.location = locVal;
      input.value = state.location;
      saveState();
    }
    input.removeAttribute('maxlength');
    input.placeholder = '输入省市区街道或地点名称（支持多行）';
    if (counter) {
      const used = getVisualCharUnits(state.location || '');
      const usedText = Number.isInteger(used) ? String(used) : used.toFixed(1);
      counter.textContent = `${usedText} 字（支持多行）`;
      counter.classList.remove('at-limit');
    }
  }
}

function updateFieldVisibility() {
  const tpl = getTemplateById(state.templateId);
  const meta = tpl?.meta || extractTemplateMeta(tpl);
  const fields = meta?.fields || [];
  const hasEmbeddedBrandLogo = Boolean(tpl?.assets && Object.keys(tpl.assets).some((k) => k.includes('brand_logo')));
  const hasEmbeddedCornerLogo = Boolean(tpl?.assets && Object.keys(tpl.assets).some((k) => k.includes('corner_logo')));
  const hasBrandLogo = Boolean(state.logoImage || hasEmbeddedBrandLogo);
  const hasCornerLogo = Boolean(state.cornerLogoImage || hasEmbeddedCornerLogo);
  $('remarkField').style.display = fields.includes('remark') ? 'flex' : 'none';
  $('logoScaleWrap').style.display = hasBrandLogo && state.showLogo ? 'flex' : 'none';
  $('cornerLogoScaleWrap').style.display = hasCornerLogo ? 'flex' : 'none';
  $('cornerTitleInput').disabled = hasCornerLogo;
  $('cornerTitleInput').placeholder = hasCornerLogo ? '已由角标 Logo 替代' : '';

  const customWrap = $('customExposeToggles');
  if (customWrap) {
    customWrap.innerHTML = '';
    const builtInKeys = new Set(['showLogo', 'showVerify', 'showCorner', 'showPattern']);
    const customToggles = (meta?.toggles || []).filter((t) => !t.stateKey || !builtInKeys.has(t.stateKey));
    if (!state.customToggles) state.customToggles = {};
    for (const t of customToggles) {
      const row = document.createElement('div');
      row.className = 'toggle-row';
      const lbl = document.createElement('span');
      lbl.textContent = t.label;
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = state.customToggles[t.nodeId] !== undefined ? Boolean(state.customToggles[t.nodeId]) : true;
      chk.addEventListener('change', (e) => {
        state.customToggles[t.nodeId] = e.target.checked;
        renderPreview();
      });
      row.append(lbl, chk);
      customWrap.appendChild(row);
    }
  }
}

/** 将 state 同步到表单控件 */
function syncInputsFromState() {
  if ($('aspectModeSelect')) {
    $('aspectModeSelect').value = state.aspectMode || 'standard_auto';
  }
  $('dateInput').value = state.date;
  $('timeInput').value = state.time;
  $('weekdayInput').value = state.weekday;
  $('tagInput').value = state.tagText;
  $('locationInput').value = state.location;
  $('remarkInput').value = state.remark;
  $('verifyInput').value = state.verifyText;
  $('cornerTitleInput').value = state.cornerTitle;
  $('cornerSubInput').value = state.cornerSub;
  $('cornerBadgeInput').value = state.cornerBadge;
  $('codePrefixInput').value = state.codePrefix;
  $('codeInput').value = state.antiFakeCode;
  syncLocationLimit();

  const syncRange = (rangeId, labelId, key) => {
    const el = $(rangeId);
    const min = parseFloat(el.min);
    const max = parseFloat(el.max);
    let val = Number(state[key]);
    if (!Number.isFinite(val)) val = parseFloat(el.defaultValue) || 1;
    if (Number.isFinite(min)) val = Math.max(min, val);
    if (Number.isFinite(max)) val = Math.min(max, val);
    state[key] = val;
    el.value = String(val);
    $(labelId).textContent = `${Math.round(val * 100)}%`;
  };

  $('fontWeightSelect').value = String(state.fontWeight);
  syncRange('scaleRange', 'scaleLabel', 'scale');
  syncRange('logoScaleRange', 'logoScaleLabel', 'logoScale');
  syncRange('cornerLogoScaleRange', 'cornerLogoScaleLabel', 'cornerLogoScale');
  syncRange('mainOpacityRange', 'mainOpacityLabel', 'mainOpacity');
  syncRange('verifyOpacityRange', 'verifyOpacityLabel', 'verifyOpacity');
  syncRange('cornerOpacityRange', 'cornerOpacityLabel', 'cornerOpacity');
  syncRange('patternOpacityRange', 'patternOpacityLabel', 'patternOpacity');

  $('showPatternToggle').checked = state.showPattern;
  $('showLogoToggle').checked = state.showLogo;
  $('showVerifyToggle').checked = state.showVerify;
  $('showCornerToggle').checked = state.showCorner;
  $('syncExifToggle').checked = state.syncExif;
  updateFieldVisibility();
}

/** 加载内置预设图片（共用品牌 Logo 与角标第 1 层预设） */
function applyImagePreset({ presets, presetKey, imageProp, presetProp, toggleProp, toggleId, toastPrefix }, { silent = false } = {}) {
  const entry = presets[presetKey];
  if (!entry) return;
  const img = new Image();
  img.onload = () => {
    state[imageProp] = img;
    state[presetProp] = presetKey;
    state[toggleProp] = true;
    $(toggleId).checked = true;
    updateFieldVisibility();
    saveState();
    renderPreview();
    if (!silent) showToast(`${toastPrefix}「${entry.label}」Logo`);
  };
  img.onerror = () => {
    if (!silent) showToast('内置 Logo 加载失败，请刷新重试');
  };
  img.src = entry.src;
}

function applyLogoPreset(presetKey, opts) {
  applyImagePreset({
    presets: LOGO_PRESETS,
    presetKey,
    imageProp: 'logoImage',
    presetProp: 'logoPreset',
    toggleProp: 'showLogo',
    toggleId: 'showLogoToggle',
    toastPrefix: '已选用品牌',
  }, opts);
}

function applyCornerLogoPreset(presetKey, opts) {
  applyImagePreset({
    presets: CORNER_LOGO_PRESETS,
    presetKey,
    imageProp: 'cornerLogoImage',
    presetProp: 'cornerLogoPreset',
    toggleProp: 'showCorner',
    toggleId: 'showCornerToggle',
    toastPrefix: '已切换角标第 1 层为',
  }, opts);
}

/** 加载用户选择的图片文件 */
function loadImageFile(file, onLoaded) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    onLoaded(img, file.name);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast('图片读取失败，请更换 JPG/PNG 格式重试');
  };
  img.src = url;
}

/** 预加载当前水印文本所需的自定义与分片字体（确保 Canvas 渲染不回退系统圆角字体） */
async function ensureWatermarkFontsLoaded() {
  if (!document.fonts || !document.fonts.load) return;
  const bodySample = `${state.location || ''}${state.remark || ''}${state.date || ''}${state.weekday || ''}${state.verifyText || ''}${state.cornerTitle || ''}${state.cornerSub || ''}${state.cornerBadge || ''}${state.codePrefix || ''}${state.antiFakeCode || ''}0123456789.`;
  try {
    await Promise.all([
      document.fonts.load('600 48px "WaterCamNum"', state.time || '14:03'),
      document.fonts.load('900 40px "WaterCamTag"', state.tagText || '打卡'),
      document.fonts.load(`${state.fontWeight || 500} 36px "Inter"`, '0123456789.'),
      document.fonts.load('500 36px "Noto Sans"', '0123456789.'),
      document.fonts.load(`${state.fontWeight || 500} 36px "Roboto"`, '0123456789.'),
      document.fonts.load('600 24px "Roboto Mono"', `${state.antiFakeCode || ''}0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`),
      document.fonts.load(`${state.fontWeight || 500} 36px "MiSans"`, bodySample),
      document.fonts.load('700 22px "MiSans"', `${state.cornerSub || ''}${state.cornerBadge || ''}`),
    ]);
  } catch (_) {}
}

/** 刷新底部 14 位随机编码并同步到输入框 */
function refreshAntiFakeCode() {
  state.antiFakeCode = generateRandomCode(14);
  const codeEl = $('codeInput');
  if (codeEl) codeEl.value = state.antiFakeCode;
}

/** 导出高清带水印图片 */
async function exportWatermarkedImage() {
  if (!state.photoImage) {
    showToast('请先选择一张照片或加载演示底图');
    return;
  }

  const tpl = getTemplateById(state.templateId);
  await Promise.all([
    ensureWatermarkFontsLoaded(),
    preloadTemplateAssets(tpl),
  ]);

  const exportCanvas = document.createElement('canvas');
  drawComposition(exportCanvas);

  const blob = await new Promise((resolve) =>
    exportCanvas.toBlob(resolve, 'image/jpeg', APP_CONFIG.exportQuality)
  );
  if (!blob) {
    showToast('导出失败：浏览器未能生成图片数据');
    return;
  }

  let finalBlob = blob;
  let exifNote = '已清除原图 EXIF';
  if (state.syncExif) {
    try {
      finalBlob = await injectExifDateTime(blob, state.date, state.time);
      exifNote = '已同步自定义时间到 EXIF';
    } catch (err) {
      console.error('EXIF 写入失败:', err);
      exifNote = 'EXIF 写入失败，已导出无 EXIF 图片';
    }
  }

  const cleanTime = sanitizeFilename((state.time || '0000').replace(/:/g, ''), '0000');
  const cleanDate = sanitizeFilename(state.date || 'date', 'date');
  const cleanName = sanitizeFilename(state.photoName, 'watercam');
  const filename = `${cleanName}_${cleanDate}_${cleanTime}.jpg`;
  const url = URL.createObjectURL(finalBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast(`导出成功（${exportCanvas.width}×${exportCanvas.height}，${exifNote}）`, 3200);

  // 导出完成后自动换新编号，避免连续出图撞码
  refreshAntiFakeCode();
  renderPreview();
}

/** 绑定事件 */
function bindEvents() {
  // 选图 / 拍照 / 演示图
  $('pickPhotoBtn').addEventListener('click', () => $('photoInput').click());
  $('takePhotoBtn').addEventListener('click', () => $('cameraInput').click());
  $('loadDemoBtn').addEventListener('click', createDemoPhoto);

  const onPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadImageFile(file, (img, name) => {
      state.photoImage = img;
      state.photoName = name.replace(/\.[^.]+$/, '') || 'photo';
      refreshAntiFakeCode();
      $('canvasStage').classList.add('has-image');
      $('emptyHint').style.display = 'none';
      renderPreview();
      const tpl = getTemplateById(state.templateId);
      Promise.all([ensureWatermarkFontsLoaded(), preloadTemplateAssets(tpl)]).then(() => {
        if (state.photoImage) renderPreview();
      });
      showToast(`已加载照片（${img.naturalWidth}×${img.naturalHeight}）`);
    });
    e.target.value = '';
  };
  $('photoInput').addEventListener('change', onPhotoChange);
  $('cameraInput').addEventListener('change', onPhotoChange);

  // 导出
  $('exportBtn').addEventListener('click', exportWatermarkedImage);

  // 导入本地模板文件 (.json)
  $('importLocalTplBtn').addEventListener('click', () => $('importLocalTplInput').click());
  $('importLocalTplInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const isV2 = parsed && typeof parsed === 'object' && parsed.schemaVersion === 2 && Array.isArray(parsed.roots);
      const isV1 = parsed && typeof parsed === 'object' && parsed.calibration;
      if (!isV2 && !isV1) {
        throw new Error('无效的模板配置文件');
      }
      const id = parsed.id || `custom_${Date.now()}`;
      const saved = saveCustomTemplate({
        ...parsed,
        id,
        name: parsed.name || file.name.replace(/\.json$/i, ''),
      });
      const tpl = saved.find((t) => t.id === id) || saved[0];
      applyTemplate(tpl);
      showToast(`已导入并切换至模板「${tpl.name}」`);
    } catch (err) {
      showToast(`导入失败：${err.message}`);
    }
    e.target.value = '';
  });

  // 当前时间
  $('nowBtn').addEventListener('click', () => {
    const now = getNowParts();
    state.date = now.date;
    state.time = now.time;
    state.weekday = now.weekday;
    syncInputsFromState();
    renderPreview();
  });

  // 表单字段实时更新
  $('dateInput').addEventListener('input', (e) => {
    state.date = e.target.value;
    state.weekday = getWeekdayLabel(state.date);
    $('weekdayInput').value = state.weekday;
    renderPreview();
  });

  const bindText = (id, key, persist = true) => {
    $(id).addEventListener('input', (e) => {
      state[key] = e.target.value;
      if (persist) saveState();
      renderPreview();
      ensureWatermarkFontsLoaded().then(() => {
        if (state.photoImage) renderPreview();
      });
    });
  };

  bindText('timeInput', 'time', false);
  bindText('weekdayInput', 'weekday', false);
  bindText('tagInput', 'tagText');

  // 地点输入支持按模板限制字数（兼容中文输入法合成）
  let locComposing = false;
  const locEl = $('locationInput');
  const applyLocationInput = () => {
    const { maxUnits, maxLines } = getLocationConstraints();
    let val = locEl.value;
    if (maxLines) {
      const clampedLines = clampLocationLines(val, maxLines);
      if (clampedLines !== val) {
        val = clampedLines;
        locEl.value = val;
      }
    }
    if (maxUnits && getVisualCharUnits(val) > maxUnits + 1e-6) {
      val = sliceByVisualUnits(val, maxUnits);
      locEl.value = val;
    }
    state.location = val;
    syncLocationLimit();
    saveState();
    renderPreview();
    ensureWatermarkFontsLoaded().then(() => {
      if (state.photoImage) renderPreview();
    });
  };
  locEl.addEventListener('compositionstart', () => { locComposing = true; });
  locEl.addEventListener('compositionend', () => {
    locComposing = false;
    applyLocationInput();
  });
  locEl.addEventListener('input', () => {
    if (!locComposing) applyLocationInput();
  });

  bindText('remarkInput', 'remark');
  bindText('verifyInput', 'verifyText');
  bindText('cornerTitleInput', 'cornerTitle');
  bindText('cornerSubInput', 'cornerSub');
  bindText('cornerBadgeInput', 'cornerBadge');
  bindText('codePrefixInput', 'codePrefix');
  bindText('codeInput', 'antiFakeCode', false);

  // 保存常用地点
  $('savePresetBtn').addEventListener('click', () => {
    const loc = state.location.trim();
    if (!loc) return;
    presets = [loc, ...presets.filter((p) => p !== loc)].slice(0, 8);
    savePresets();
    renderPresetsUI();
    showToast('已保存到常用地点');
  });

  // 字体粗细与滑块微调
  $('fontWeightSelect').addEventListener('change', (e) => {
    state.fontWeight = parseInt(e.target.value, 10) || 500;
    saveState();
    renderPreview();
  });

  const bindRange = (id, labelId, key) => {
    $(id).addEventListener('input', (e) => {
      state[key] = parseFloat(e.target.value);
      $(labelId).textContent = `${Math.round(state[key] * 100)}%`;
      saveState();
      renderPreview();
    });
  };
  bindRange('scaleRange', 'scaleLabel', 'scale');
  bindRange('logoScaleRange', 'logoScaleLabel', 'logoScale');
  bindRange('cornerLogoScaleRange', 'cornerLogoScaleLabel', 'cornerLogoScale');
  bindRange('mainOpacityRange', 'mainOpacityLabel', 'mainOpacity');
  bindRange('verifyOpacityRange', 'verifyOpacityLabel', 'verifyOpacity');
  bindRange('cornerOpacityRange', 'cornerOpacityLabel', 'cornerOpacity');
  bindRange('patternOpacityRange', 'patternOpacityLabel', 'patternOpacity');

  // 开关
  const bindToggle = (id, key) => {
    $(id).addEventListener('change', (e) => {
      state[key] = e.target.checked;
      saveState();
      updateFieldVisibility();
      renderPreview();
    });
  };
  bindToggle('showPatternToggle', 'showPattern');
  bindToggle('showLogoToggle', 'showLogo');
  bindToggle('showVerifyToggle', 'showVerify');
  bindToggle('showCornerToggle', 'showCorner');
  bindToggle('syncExifToggle', 'syncExif');

  // 自定义品牌 Logo（左下胶囊上方）
  $('pickLogoBtn').addEventListener('click', () => $('logoInput').click());
  $('logoInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadImageFile(file, (img) => {
      state.logoImage = img;
      state.logoPreset = '';
      state.showLogo = true;
      $('showLogoToggle').checked = true;
      updateFieldVisibility();
      saveState();
      renderPreview();
      showToast('已加载自定义 Logo');
    });
    e.target.value = '';
  });

  $('clearLogoBtn').addEventListener('click', () => {
    state.logoImage = null;
    state.logoPreset = '';
    state.showLogo = false;
    $('showLogoToggle').checked = false;
    updateFieldVisibility();
    saveState();
    renderPreview();
  });

  // 右下角自定义角标 Logo（替换文字角标）
  $('pickCornerLogoBtn').addEventListener('click', () => $('cornerLogoInput').click());
  $('cornerLogoInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadImageFile(file, (img) => {
      state.cornerLogoImage = img;
      state.cornerLogoPreset = '';
      state.showCorner = true;
      $('showCornerToggle').checked = true;
      updateFieldVisibility();
      saveState();
      renderPreview();
      showToast('已替换右下角角标为自定义 Logo');
    });
    e.target.value = '';
  });

  $('clearCornerLogoBtn').addEventListener('click', () => {
    state.cornerLogoImage = null;
    state.cornerLogoPreset = '';
    updateFieldVisibility();
    saveState();
    renderPreview();
    showToast('已恢复右下角文字角标');
  });

  // 口令解锁专属定制模板
  const handleVaultUnlock = async () => {
    const passInput = $('vaultPassInput');
    const remember = Boolean($('vaultRememberCheck')?.checked);
    const pass = passInput.value.trim();
    if (!pass) {
      showToast('请输入专属模板口令');
      passInput.focus();
      return;
    }
    const btn = $('vaultUnlockBtn');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '解密中...';
    try {
      const tpl = await unlockVaultTemplateByPassphrase(pass, { remember });
      passInput.value = '';
      applyTemplate(tpl, { silent: true });
      if (tpl._storageQuotaWarning) {
        showToast(`已解锁「${tpl.name}」（${tpl._storageQuotaWarning}）`, 4200);
      } else {
        showToast(`已解锁「${tpl.name}」（${tpl.remembered ? '已缓存本机' : '仅本次页面有效'}）`, 3200);
      }
    } catch (err) {
      showToast(err.message || '口令无效或解锁失败', 3200);
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  };
  $('vaultUnlockBtn').addEventListener('click', handleVaultUnlock);
  $('vaultPassInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleVaultUnlock();
    }
  });

  $('aspectModeSelect')?.addEventListener('change', (e) => {
    state.aspectMode = e.target.value;
    saveState();
    renderPreview();
  });

  // 清除本地精校模板、专属模板缓存与表单状态
  $('clearLocalCacheBtn').addEventListener('click', () => {
    try {
      localStorage.removeItem(CUSTOM_TEMPLATES_KEY);
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    clearAllVaultTemplates();
    applyTemplate(TEMPLATES[0], { silent: true });
    showToast('已清除本地精校与专属模板缓存', 2800);
  });

  // 换编号
  $('regenCodeBtn').addEventListener('click', () => {
    state.antiFakeCode = generateRandomCode(14);
    $('codeInput').value = state.antiFakeCode;
    renderPreview();
  });

  // 免责声明弹窗
  const openDisclaimer = () => { $('disclaimerModal').hidden = false; };
  $('openDisclaimerBtn').addEventListener('click', openDisclaimer);
  $('footerDisclaimerLink').addEventListener('click', openDisclaimer);
  $('acceptDisclaimerBtn').addEventListener('click', () => {
    try {
      localStorage.setItem(DISCLAIMER_KEY, '1');
    } catch (err) {
      console.warn('写入免责声明确认状态失败:', err);
    }
    $('disclaimerModal').hidden = true;
  });

  // 定制需求弹窗
  const openRequest = () => { $('requestModal').hidden = false; };
  const closeRequest = () => { $('requestModal').hidden = true; };
  $('openRequestBtn').addEventListener('click', openRequest);
  $('inlineRequestBtn').addEventListener('click', openRequest);
  $('footerRequestLink').addEventListener('click', openRequest);
  $('closeRequestBtn').addEventListener('click', closeRequest);

  let sampleDataUrl = '';
  $('reqSampleInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      sampleDataUrl = '';
      $('reqSamplePreview').style.display = 'none';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      sampleDataUrl = String(reader.result || '');
      $('reqSamplePreview').src = sampleDataUrl;
      $('reqSamplePreview').style.display = 'block';
    };
    reader.readAsDataURL(file);
  });

  $('requestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      styleName: $('reqName').value.trim(),
      email: $('reqEmail').value.trim(),
      note: $('reqNote').value.trim(),
      hasSample: Boolean(sampleDataUrl),
      createdAt: new Date().toISOString(),
    };

    if (APP_CONFIG.requestEndpoint) {
      try {
        const res = await fetch(APP_CONFIG.requestEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, sampleDataUrl }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        showToast('需求已提交！模板上线后我们会邮件通知你', 3400);
        $('requestForm').reset();
        $('reqSamplePreview').style.display = 'none';
        sampleDataUrl = '';
        closeRequest();
      } catch (err) {
        showToast(`提交失败（${err.message}），请稍后重试或直接发邮件至 ${APP_CONFIG.contactEmail}`, 4000);
      }
      return;
    }

    // 未配置后端接口时：明确告知用户处于本地演示模式，不假装后台成功
    try {
      const existing = JSON.parse(localStorage.getItem(REQUESTS_KEY) || '[]');
      existing.unshift(payload);
      localStorage.setItem(REQUESTS_KEY, JSON.stringify(existing.slice(0, 20)));
    } catch (_) {}

    showToast(`当前未接后端接口：需求已暂存本地（可在 config.js 配置 requestEndpoint 接收真实提交）`, 4200);
    closeRequest();
  });
}

/** 注册 PWA Service Worker */
function registerSW() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker 注册失败:', err);
    });
  }
}

function init() {
  loadSavedState();

  // 入口路由约束：若 URL 指定 ?tpl=<id> 则落到该模板；否则默认首页不自动暴露个人/第三方 Logo
  const urlTplId = new URLSearchParams(location.search).get('tpl');
  const urlTpl = urlTplId ? getAllTemplates().find((t) => t.id === urlTplId) : null;
  if (urlTpl) {
    applyTemplate(urlTpl, { silent: true, updateUrl: false });
  } else {
    const savedTpl = getTemplateById(state.templateId);
    if (savedTpl.scope === 'personal' || state.logoPreset || state.cornerLogoPreset) {
      applyTemplate(TEMPLATES[0], { silent: true, updateUrl: false });
    } else if (savedTpl.scope === 'custom' || savedTpl.scope === 'vault') {
      applyTemplate(savedTpl, { silent: true, updateUrl: false });
    }
  }

  renderTemplatesUI();
  renderPresetsUI();
  syncInputsFromState();
  bindEvents();
  if ($('appVersionBadge')) {
    $('appVersionBadge').textContent = `v${APP_CONFIG.version}`;
  }
  registerSW();

  // 首次访问弹出免责声明
  if (!localStorage.getItem(DISCLAIMER_KEY)) {
    $('disclaimerModal').hidden = false;
  }

  // 默认加载演示底图，用户打开就能直观看到水印效果
  createDemoPhoto();

  // 确保自定义时间数字、标签字体与 MiSans 分片字体加载完成后立即重绘预览
  ensureWatermarkFontsLoaded().then(() => {
    if (state.photoImage) renderPreview();
  });
}

init();
