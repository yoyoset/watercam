import { APP_CONFIG } from './config.js';
import { encryptTemplatePayload } from './vault.js';
import {
  DEFAULT_CALIBRATION,
  getAllTemplates,
  getTemplateById,
  getWeekdayLabel,
  saveCustomTemplate,
  generateRandomCode,
} from './templates.js';

const $ = (id) => document.getElementById(id);

const LOGO_PRESETS = {};
const CORNER_LOGO_PRESETS = {};

/** 精校参数分组定义表（严格按：Logo → 时间胶囊从外到内 → 地址黄条 → 验证条 → 角标 → 全局边距） */
const PARAM_GROUPS = [
  {
    id: 'logo',
    title: '1. 品牌 Logo 大小与位置',
    open: true,
    items: [
      { key: 'logoScale', label: 'Logo 精细缩放', target: 'state', min: 0.3, max: 2.2, step: 0.005 },
      { key: 'logoOffsetX', label: 'Logo 左右位置 (X)', min: -100, max: 200, step: 0.5 },
      { key: 'logoOffsetY', label: 'Logo 上下位置 (Y)', min: -100, max: 100, step: 0.5 },
    ],
  },
  {
    id: 'capsule',
    title: '2. 时间胶囊（外框 → 黄框 → 打卡字 → 数字 → 右边距）',
    open: true,
    items: [
      // ① 胶囊外壳（先定外框位置、大小与左边距）
      { key: 'capsuleOffsetY', label: '① 胶囊整体上下位置 (Y · 不动 Logo)', min: -120, max: 120, step: 0.5 },
      { key: 'capsuleOffsetX', label: '① 胶囊整体左右位置 (X)', min: -120, max: 120, step: 0.5 },
      { key: 'capsuleH', label: '① 胶囊高度', min: 45, max: 130, step: 0.5 },
      { key: 'capsuleRadius', label: '① 胶囊圆角', min: 0, max: 40, step: 0.5 },
      { key: 'capsulePadLeft', label: '① 胶囊左边距', min: 0, max: 40, step: 0.5 },
      { key: 'capsuleBorderAlpha', label: '① 外圈白边透明度', min: 0, max: 1, step: 0.02 },
      // ② 黄色标签底框
      { key: 'tagBoxOffsetY', label: '② 黄标签框上下位置 (Y)', min: -30, max: 30, step: 0.5 },
      { key: 'tagBoxOffsetX', label: '② 黄标签框左右位置 (X)', min: -30, max: 30, step: 0.5 },
      { key: 'tagBoxH', label: '② 黄标签框高度', min: 30, max: 100, step: 0.5 },
      { key: 'tagPadX', label: '② 黄标签框左右内边距', min: 0, max: 30, step: 0.5 },
      // ③ 打卡标签文字
      { key: 'tagTextOffsetY', label: '③ 打卡字上下位置 (Y)', min: -25, max: 25, step: 0.5 },
      { key: 'tagTextOffsetX', label: '③ 打卡字左右位置 (X)', min: -25, max: 25, step: 0.5 },
      { key: 'tagFontSize', label: '③ 打卡字大小', min: 20, max: 70, step: 0.5 },
      { key: 'tagTracking', label: '③ 打卡字间距', min: -6, max: 16, step: 0.2 },
      { key: 'tagScaleX', label: '③ 打卡字横向宽度比', min: 0.7, max: 1.3, step: 0.01 },
      // ④ 时间数字
      { key: 'timeOffsetY', label: '④ 时间数字上下位置 (Y)', min: -25, max: 25, step: 0.5 },
      { key: 'timeOffsetX', label: '④ 时间数字左右位置 (X)', min: -25, max: 25, step: 0.5 },
      { key: 'timeFontSize', label: '④ 时间数字大小', min: 30, max: 90, step: 0.5 },
      { key: 'timeTracking', label: '④ 时间数字间距', min: -6, max: 16, step: 0.2 },
      { key: 'timeScaleX', label: '④ 时间数字横向比例', min: 0.7, max: 1.3, step: 0.01 },
      // ⑤ 收尾边距
      { key: 'gapTagTime', label: '⑤ 标签与时间间距', min: 0, max: 60, step: 0.5 },
      { key: 'capsulePadRight', label: '⑤ 胶囊右边距（收尾）', min: 0, max: 40, step: 0.5 },
    ],
  },
  {
    id: 'address',
    title: '3. 地址、日期与黄条（独立位置 / 字距 / 行距）',
    open: true,
    items: [
      { key: 'addrOffsetY', label: '地址与黄条上下位置 (Y · 不动胶囊)', min: -120, max: 120, step: 0.5 },
      { key: 'addrOffsetX', label: '地址与黄条左右位置 (X)', min: -120, max: 120, step: 0.5 },
      { key: 'barWidth', label: '左侧黄条宽度', min: 2, max: 20, step: 0.5 },
      { key: 'barOffsetY', label: '仅黄条顶部上下微调', min: -60, max: 60, step: 0.5 },
      { key: 'textStartXOffset', label: '文字距黄条左偏移', min: 10, max: 70, step: 0.5 },
      { key: 'locFontSize', label: '地址字号', min: 20, max: 70, step: 0.5 },
      { key: 'locTracking', label: '地址字间距', min: -4, max: 12, step: 0.2 },
      { key: 'locScaleX', label: '地址横向比例', min: 0.75, max: 1.25, step: 0.01 },
      { key: 'locLineStep', label: '地址行距', min: 28, max: 90, step: 0.5 },
      { key: 'dateFontSize', label: '日期星期字号', min: 20, max: 70, step: 0.5 },
      { key: 'dateTracking', label: '日期字间距', min: -4, max: 12, step: 0.2 },
      { key: 'dateScaleX', label: '日期横向比例（瘦高）', min: 0.70, max: 1.25, step: 0.01 },
      { key: 'weekdayGap', label: '日期与星期间距', min: 0, max: 35, step: 0.5 },
      { key: 'weekdayScaleX', label: '星期横向比例（瘦高）', min: 0.65, max: 1.25, step: 0.01 },
      { key: 'weekdayTracking', label: '星期字间距', min: -4, max: 12, step: 0.2 },
      { key: 'dateLineStep', label: '地址与日期间距', min: 30, max: 100, step: 0.5 },
      { key: 'fontWeight', label: '字体粗细 (300-700)', target: 'state', min: 300, max: 700, step: 100 },
      { key: 'mainOpacity', label: '文字透明度', target: 'state', min: 0.4, max: 1, step: 0.02 },
    ],
  },
  {
    id: 'verify',
    title: '4. 底部验证条（独立位置 / 字距）',
    open: false,
    items: [
      { key: 'verifyOffsetY', label: '验证条上下位置 (Y)', min: -120, max: 120, step: 0.5 },
      { key: 'verifyOffsetX', label: '验证条左右位置 (X)', min: -120, max: 120, step: 0.5 },
      { key: 'verifyFontSize', label: '验证条字号', min: 16, max: 55, step: 0.5 },
      { key: 'verifyTracking', label: '前半段字间距', min: -4, max: 10, step: 0.2 },
      { key: 'verifyScaleX', label: '前半段横向比例', min: 0.70, max: 1.25, step: 0.01 },
      { key: 'verifyPipeGapLeft', label: '竖线 | 左侧间距', min: 0, max: 30, step: 0.5 },
      { key: 'verifyPipeGapRight', label: '竖线 | 右侧间距', min: 0, max: 30, step: 0.5 },
      { key: 'verifyRightOffsetX', label: '后半段左右位置 (X)', min: -40, max: 40, step: 0.5 },
      { key: 'verifyRightTracking', label: '后半段字间距', min: -4, max: 10, step: 0.2 },
      { key: 'verifyRightScaleX', label: '后半段横向比例', min: 0.70, max: 1.25, step: 0.01 },
      { key: 'verifyIconSize', label: '盾牌图标大小', min: 14, max: 55, step: 0.5 },
      { key: 'verifyIconGap', label: '图标与文字间距', min: 0, max: 25, step: 0.5 },
      { key: 'verifyOpacity', label: '验证条透明度', target: 'state', min: 0.15, max: 1, step: 0.02 },
    ],
  },
  {
    id: 'corner',
    title: '5. 右下角角标与编号',
    open: false,
    items: [
      { key: 'cornerRightPad', label: '角标右边距', min: 0, max: 100, step: 0.5 },
      { key: 'cornerBottomPad', label: '角标底边距', min: 0, max: 100, step: 0.5 },
      { key: 'cornerOpacity', label: '角标整体透明度', target: 'state', min: 0.2, max: 1, step: 0.02 },
      { key: 'cornerLogoScale', label: '第1层 Logo 缩放', target: 'state', min: 0.3, max: 2.2, step: 0.005 },
      { key: 'cornerLogoOffsetX', label: '第1层 Logo 偏移 X', min: -80, max: 80, step: 0.5 },
      { key: 'cornerLogoOffsetY', label: '第1层 Logo 偏移 Y', min: -80, max: 80, step: 0.5 },
      { key: 'cornerTitleSize', label: '第1层文字字号', min: 14, max: 55, step: 0.5 },
      { key: 'cornerTitleScaleX', label: '第1层文字字宽比（瘦高）', min: 0.65, max: 1.15, step: 0.01 },
      { key: 'cornerTitleTracking', label: '第1层文字字间距', min: -4, max: 12, step: 0.2 },
      { key: 'cornerRow1Opacity', label: '第1层（Logo/标题）透明度', min: 0.2, max: 1, step: 0.02 },
      { key: 'cornerSubSize', label: '第2层相机字号', min: 12, max: 45, step: 0.5 },
      { key: 'cornerSubScaleX', label: '第2层相机字宽比（瘦高）', min: 0.65, max: 1.15, step: 0.01 },
      { key: 'cornerSubTracking', label: '第2层相机字间距', min: -4, max: 10, step: 0.2 },
      { key: 'cornerSubOffsetX', label: '第2层相机左右位置 (X)', min: -40, max: 40, step: 0.5 },
      { key: 'cornerSubOffsetY', label: '第2层相机上下位置 (Y)', min: -30, max: 30, step: 0.5 },
      { key: 'cornerBadgeSize', label: '第2层徽章字号', min: 10, max: 40, step: 0.5 },
      { key: 'cornerBadgeScaleX', label: '第2层徽章字宽比（瘦高）', min: 0.65, max: 1.15, step: 0.01 },
      { key: 'cornerBadgeTracking', label: '第2层徽章字间距', min: -4, max: 10, step: 0.2 },
      { key: 'cornerBadgeH', label: '第2层徽章高度', min: 14, max: 50, step: 0.5 },
      { key: 'cornerBadgePadX', label: '第2层徽章左右宽度 (内边距)', min: 0, max: 20, step: 0.5 },
      { key: 'cornerBadgeRadius', label: '第2层徽章圆角', min: 0, max: 10, step: 0.5 },
      { key: 'cornerBadgeOffsetX', label: '第2层徽章左右位置 (X)', min: -40, max: 40, step: 0.5 },
      { key: 'cornerBadgeOffsetY', label: '第2层徽章上下位置 (Y)', min: -30, max: 30, step: 0.5 },
      { key: 'cornerSubBadgeGap', label: '第2层左右间距', min: 0, max: 20, step: 0.5 },
      { key: 'cornerRow2Gap', label: '第1/2层行间距', min: 0, max: 30, step: 0.5 },
      { key: 'cornerRow2Opacity', label: '第2层（相机行）透明度', min: 0.2, max: 1, step: 0.02 },
      { key: 'cornerCodeSize', label: '第3层防伪编号字号', min: 8, max: 30, step: 0.5 },
      { key: 'cornerCodeScaleX', label: '第3层防伪字宽比（瘦高）', min: 0.65, max: 1.15, step: 0.01 },
      { key: 'cornerCodeTracking', label: '第3层防伪字间距', min: -2, max: 10, step: 0.2 },
      { key: 'cornerCodeGap', label: '第3层与第2层间距', min: 0, max: 25, step: 0.5 },
      { key: 'cornerRow3Opacity', label: '第3层（防伪行）透明度', min: 0.2, max: 1, step: 0.02 },
    ],
  },
  {
    id: 'global',
    title: '6. 全局基准与整体缩放（一般无需调整）',
    open: false,
    items: [
      { key: 'scale', label: '水印整体缩放', target: 'state', min: 0.5, max: 1.6, step: 0.005 },
      { key: 'padX', label: '全局基准左边距', min: 0, max: 120, step: 0.5 },
      { key: 'padBottom', label: '全局基准底边距', min: 0, max: 120, step: 0.5 },
      { key: 'capsuleGap', label: 'Logo 基准间距', min: 0, max: 100, step: 0.5 },
      { key: 'barGap', label: '黄条基准间距', min: 0, max: 70, step: 0.5 },
      { key: 'verifyGap', label: '验证条基准间距', min: 25, max: 95, step: 0.5 },
    ],
  },
];

/** 精校工作区状态（仅保存在内存，点击「保存为模板」时才持久化） */
const now = new Date();
const pad2 = (n) => String(n).padStart(2, '0');
const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

const calState = {
  baseTemplateId: 'classic_checkin',
  compareMode: 'overlay', // overlay | difference | rendered | reference
  tempHoldRef: false,
  overlayAlpha: 0.75,
  showGrid: false,
  dirty: false,

  // 视图变换
  zoom: 1,
  panX: 0,
  panY: 0,

  // 底图（原版模板样张）
  refImage: null,

  // 水印渲染状态
  renderState: {
    date: todayStr,
    time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    weekday: getWeekdayLabel(todayStr),
    tagText: APP_CONFIG.defaults.tagText,
    location: APP_CONFIG.defaults.location,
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
    logoPreset: '',
    cornerLogoPreset: '',
    customLogoDataUrl: '',
    customCornerLogoDataUrl: '',
    logoImage: null,
    cornerLogoImage: null,
    calibration: { ...DEFAULT_CALIBRATION },
  },
};

const paramInputsMap = new Map();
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

/** 离屏渲染缓存层 */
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

  // 1. 绘制原版底图
  if (mode !== 'rendered') {
    if (calState.refImage) {
      ctx.drawImage(calState.refImage, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
  }

  // 2. 渲染当前水印到透明离屏层并叠加
  if (mode !== 'reference') {
    const wCtx = watermarkLayer.getContext('2d');
    wCtx.clearRect(0, 0, w, h);
    const tpl = getTemplateById(calState.baseTemplateId);
    tpl.render(wCtx, w, h, calState.renderState);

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

  // 3. 辅助对齐参考线
  if (calState.showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) / 1000);
    const step = 100;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  $('imgSizeLabel').textContent = `${w} × ${h}`;
}

/** 更新画布 CSS 变换 */
function applyViewportTransform() {
  const canvas = $('calCanvas');
  canvas.style.transform = `translate(${calState.panX}px, ${calState.panY}px) scale(${calState.zoom})`;
  $('zoomLabel').textContent = `${Math.round(calState.zoom * 100)}%`;
}

/** 适配视口大小 */
function fitViewport() {
  const vp = $('calViewport');
  const canvas = $('calCanvas');
  const vw = vp.clientWidth || 800;
  const vh = vp.clientHeight || 600;
  const cw = canvas.width || 1080;
  const ch = canvas.height || 1440;
  const padding = 24;
  const scale = Math.min((vw - padding) / cw, (vh - padding) / ch, 1);
  calState.zoom = Math.max(0.2, scale);
  calState.panX = (vw - cw * calState.zoom) / 2;
  calState.panY = (vh - ch * calState.zoom) / 2;
  applyViewportTransform();
}

/** 快捷聚焦到左下或右下水印区域 */
function focusCorner(corner) {
  const vp = $('calViewport');
  const canvas = $('calCanvas');
  const vw = vp.clientWidth || 800;
  const vh = vp.clientHeight || 600;
  const cw = canvas.width || 1080;
  const ch = canvas.height || 1440;

  const targetZoom = Math.min(2.2, Math.max(1.2, vw / (cw * 0.6)));
  calState.zoom = targetZoom;

  if (corner === 'bottomLeft') {
    calState.panX = 24;
    calState.panY = vh - ch * targetZoom - 24;
  } else {
    calState.panX = vw - cw * targetZoom - 24;
    calState.panY = vh - ch * targetZoom - 24;
  }
  applyViewportTransform();
}

/** 生成演示底图 */
function createDemoRefPhoto() {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1440;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.5, '#475569');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  const img = new Image();
  img.onload = () => {
    calState.refImage = img;
    $('calEmptyHint').style.display = 'none';
    renderCalCanvas();
    fitViewport();
  };
  img.src = c.toDataURL('image/jpeg', 0.9);
}

/** 加载图片（返回 Promise<Image>） */
function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** 读取文件为 DataURL（并对超大 Logo 做轻量控制以节省本地存储） */
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** 应用基准模板到精校工作区 */
async function loadBaseTemplate(tplId) {
  const tpl = getTemplateById(tplId);
  calState.baseTemplateId = tpl.id;
  const rs = calState.renderState;
  const d = tpl.defaults || {};

  rs.calibration = { ...DEFAULT_CALIBRATION, ...(tpl.calibration || {}) };
  rs.scale = d.scale ?? 1;
  rs.logoScale = d.logoScale ?? 1;
  rs.cornerLogoScale = d.cornerLogoScale ?? 1;
  rs.fontWeight = d.fontWeight ?? 500;
  rs.mainOpacity = d.mainOpacity ?? 0.96;
  rs.verifyOpacity = d.verifyOpacity ?? 0.52;
  rs.cornerOpacity = d.cornerOpacity ?? 0.92;
  rs.showPattern = d.showPattern ?? true;
  rs.patternOpacity = d.patternOpacity ?? 0.72;
  rs.showLogo = d.showLogo ?? false;
  rs.showVerify = d.showVerify ?? true;
  rs.showCorner = d.showCorner ?? true;

  if (d.tagText !== undefined) rs.tagText = d.tagText;
  if (d.location !== undefined) rs.location = d.location;
  if (d.verifyText !== undefined) rs.verifyText = d.verifyText;
  if (d.cornerTitle !== undefined) rs.cornerTitle = d.cornerTitle;
  if (d.cornerSub !== undefined) rs.cornerSub = d.cornerSub;
  if (d.cornerBadge !== undefined) rs.cornerBadge = d.cornerBadge;
  if (d.codePrefix !== undefined) rs.codePrefix = d.codePrefix;

  rs.logoPreset = d.logoPreset || '';
  rs.cornerLogoPreset = d.cornerLogoPreset || '';
  rs.customLogoDataUrl = d.customLogoDataUrl || '';
  rs.customCornerLogoDataUrl = d.customCornerLogoDataUrl || '';

  if (rs.customLogoDataUrl) {
    rs.logoImage = await loadImageFromSrc(rs.customLogoDataUrl).catch(() => null);
  } else if (rs.logoPreset && LOGO_PRESETS[rs.logoPreset]) {
    rs.logoImage = await loadImageFromSrc(LOGO_PRESETS[rs.logoPreset]).catch(() => null);
  } else {
    rs.logoImage = null;
  }

  if (rs.customCornerLogoDataUrl) {
    rs.cornerLogoImage = await loadImageFromSrc(rs.customCornerLogoDataUrl).catch(() => null);
  } else if (rs.cornerLogoPreset && CORNER_LOGO_PRESETS[rs.cornerLogoPreset]) {
    rs.cornerLogoImage = await loadImageFromSrc(CORNER_LOGO_PRESETS[rs.cornerLogoPreset]).catch(() => null);
  } else {
    rs.cornerLogoImage = null;
  }

  syncAllControls();
  setDirty(false);
  renderCalCanvas();
}

/** 构建右侧动态精校参数分组 */
function buildParamGroupsUI() {
  const container = $('calParamsContainer');
  container.innerHTML = '';
  paramInputsMap.clear();

  for (const grp of PARAM_GROUPS) {
    const details = document.createElement('details');
    details.className = 'card cal-group';
    if (grp.open) details.open = true;

    const summary = document.createElement('summary');
    summary.className = 'cal-group-summary';
    summary.innerHTML = `<span>${grp.title}</span><span class="cal-group-tip">展开/收起</span>`;
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'cal-group-body';

    for (const item of grp.items) {
      const row = document.createElement('div');
      row.className = 'cal-param-row';

      const head = document.createElement('div');
      head.className = 'cal-param-head';
      head.innerHTML = `<span>${item.label}</span>`;
      row.appendChild(head);

      const ctrl = document.createElement('div');
      ctrl.className = 'cal-param-controls';

      const range = document.createElement('input');
      range.type = 'range';
      range.min = String(item.min);
      range.max = String(item.max);
      range.step = String(item.step);

      const stepper = document.createElement('div');
      stepper.className = 'cal-stepper';

      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'cal-step-btn';
      minusBtn.textContent = '-';

      const numInput = document.createElement('input');
      numInput.type = 'number';
      numInput.className = 'cal-num-input';
      numInput.step = String(item.step);

      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'cal-step-btn';
      plusBtn.textContent = '+';

      const getVal = () =>
        item.target === 'state' ? calState.renderState[item.key] : calState.renderState.calibration[item.key];

      const setVal = (raw) => {
        const parsed = parseFloat(raw);
        if (Number.isNaN(parsed)) return;
        const rounded = Math.round(parsed * 1000) / 1000;
        if (item.target === 'state') {
          calState.renderState[item.key] = rounded;
        } else {
          calState.renderState.calibration[item.key] = rounded;
        }
        range.value = String(Math.max(item.min, Math.min(item.max, rounded)));
        numInput.value = String(rounded);
        setDirty(true);
        renderCalCanvas();
      };

      range.addEventListener('input', (e) => setVal(e.target.value));
      numInput.addEventListener('change', (e) => setVal(e.target.value));
      minusBtn.addEventListener('click', () => setVal((getVal() ?? 0) - item.step));
      plusBtn.addEventListener('click', () => setVal((getVal() ?? 0) + item.step));

      stepper.append(minusBtn, numInput, plusBtn);
      ctrl.append(range, stepper);
      row.appendChild(ctrl);
      body.appendChild(row);

      paramInputsMap.set(item.key, { item, range, numInput });
    }

    details.appendChild(body);
    container.appendChild(details);
  }
}

/** 将工作区状态同步到全部表单控件 */
function syncAllControls() {
  const rs = calState.renderState;
  $('calTagInput').value = rs.tagText;
  $('calTimeInput').value = rs.time;
  $('calDateInput').value = rs.date;
  $('calWeekdayInput').value = rs.weekday;
  $('calLocationInput').value = rs.location;
  $('calVerifyInput').value = rs.verifyText;
  $('calCornerTitleInput').value = rs.cornerTitle;
  $('calCornerSubInput').value = rs.cornerSub;
  $('calCornerBadgeInput').value = rs.cornerBadge;
  $('calCodePrefixInput').value = rs.codePrefix;
  $('calCodeInput').value = rs.antiFakeCode;

  $('calShowLogoToggle').checked = rs.showLogo;
  $('calShowCornerToggle').checked = rs.showCorner;
  $('calShowVerifyToggle').checked = rs.showVerify;
  $('calShowPatternToggle').checked = rs.showPattern;
  $('calDateFontSelect').value = rs.calibration.dateFont || 'inter';
  $('calDateDotStyleSelect').value = rs.calibration.dateDotStyle || 'square';

  for (const [key, { item, range, numInput }] of paramInputsMap.entries()) {
    const val = item.target === 'state' ? rs[key] : rs.calibration[key];
    range.value = String(Math.max(item.min, Math.min(item.max, val)));
    numInput.value = String(val);
  }
}

/** 刷新基准模板下拉框 */
function renderBaseTemplateSelect() {
  const sel = $('baseTemplateSelect');
  const current = calState.baseTemplateId;
  const list = getAllTemplates().filter((t) => t.id !== 'minimal_work');
  sel.innerHTML = '';
  for (const tpl of list) {
    const opt = document.createElement('option');
    opt.value = tpl.id;
    opt.textContent = `${tpl.name} (${tpl.badge || '模板'})`;
    sel.appendChild(opt);
  }
  sel.value = list.some((t) => t.id === current) ? current : list[0]?.id || 'classic_checkin';
}

function bindEvents() {
  // 上传客人原版模板样张（左侧工具栏与右侧第一步按钮共用）
  $('pickRefBtn').addEventListener('click', () => $('refInput').click());
  $('sidePickRefBtn').addEventListener('click', () => $('refInput').click());
  $('loadDemoRefBtn').addEventListener('click', createDemoRefPhoto);
  $('refInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      calState.refImage = img;
      $('calEmptyHint').style.display = 'none';
      renderCalCanvas();
      fitViewport();
      showToast(`已加载原版样张（${img.naturalWidth}×${img.naturalHeight}）`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('原版样张读取失败，请更换 JPG/PNG 图片');
    };
    img.src = url;
    e.target.value = '';
  });

  // 对比模式切换
  $('compareModeTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-tab');
    if (!btn) return;
    calState.compareMode = btn.dataset.mode;
    document.querySelectorAll('.mode-tab').forEach((b) => b.classList.toggle('active', b === btn));
    renderCalCanvas();
  });

  // 叠加透明度
  $('overlayAlphaRange').addEventListener('input', (e) => {
    calState.overlayAlpha = parseFloat(e.target.value);
    $('overlayAlphaLabel').textContent = `${Math.round(calState.overlayAlpha * 100)}%`;
    renderCalCanvas();
  });

  // 按住看原图
  const holdStart = () => {
    calState.tempHoldRef = true;
    renderCalCanvas();
  };
  const holdEnd = () => {
    if (!calState.tempHoldRef) return;
    calState.tempHoldRef = false;
    renderCalCanvas();
  };
  const holdBtn = $('holdRefBtn');
  holdBtn.addEventListener('pointerdown', holdStart);
  holdBtn.addEventListener('pointerup', holdEnd);
  holdBtn.addEventListener('pointerleave', holdEnd);
  holdBtn.addEventListener('pointercancel', holdEnd);

  // 网格开关
  $('showGridToggle').addEventListener('change', (e) => {
    calState.showGrid = e.target.checked;
    renderCalCanvas();
  });

  // 画布缩放与快捷视角
  const setZoom = (nextZoom) => {
    const vp = $('calViewport');
    const cx = vp.clientWidth / 2;
    const cy = vp.clientHeight / 2;
    const clamped = Math.max(0.2, Math.min(5, nextZoom));
    const ratio = clamped / calState.zoom;
    calState.panX = cx - (cx - calState.panX) * ratio;
    calState.panY = cy - (cy - calState.panY) * ratio;
    calState.zoom = clamped;
    applyViewportTransform();
  };
  $('zoomInBtn').addEventListener('click', () => setZoom(calState.zoom * 1.25));
  $('zoomOutBtn').addEventListener('click', () => setZoom(calState.zoom / 1.25));
  $('zoomFitBtn').addEventListener('click', fitViewport);
  $('zoom100Btn').addEventListener('click', () => setZoom(1));
  $('zoom200Btn').addEventListener('click', () => setZoom(2));
  $('focusBottomLeftBtn').addEventListener('click', () => focusCorner('bottomLeft'));
  $('focusBottomRightBtn').addEventListener('click', () => focusCorner('bottomRight'));

  // 鼠标滚轮缩放 + 拖拽平移
  const vp = $('calViewport');
  vp.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.2, Math.min(5, calState.zoom * factor));
      const ratio = nextZoom / calState.zoom;
      calState.panX = mx - (mx - calState.panX) * ratio;
      calState.panY = my - (my - calState.panY) * ratio;
      calState.zoom = nextZoom;
      applyViewportTransform();
    },
    { passive: false }
  );

  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  vp.addEventListener('pointerdown', (e) => {
    isPanning = true;
    panStartX = e.clientX - calState.panX;
    panStartY = e.clientY - calState.panY;
    vp.classList.add('dragging');
    vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener('pointermove', (e) => {
    if (!isPanning) return;
    calState.panX = e.clientX - panStartX;
    calState.panY = e.clientY - panStartY;
    applyViewportTransform();
  });
  const stopPan = () => {
    isPanning = false;
    vp.classList.remove('dragging');
  };
  vp.addEventListener('pointerup', stopPan);
  vp.addEventListener('pointercancel', stopPan);

  // 切换基准模板
  $('baseTemplateSelect').addEventListener('change', (e) => {
    loadBaseTemplate(e.target.value);
  });

  // 切换日期分隔点样式（方点 / 圆点）
  $('calDateDotStyleSelect').addEventListener('change', (e) => {
    calState.renderState.calibration.dateDotStyle = e.target.value;
    setDirty(true);
    renderCalCanvas();
  });

  // 切换日期数字字体
  $('calDateFontSelect').addEventListener('change', async (e) => {
    calState.renderState.calibration.dateFont = e.target.value;
    setDirty(true);
    await ensureCalFontsLoaded();
    renderCalCanvas();
  });

  // 文案实时联动
  const bindText = (id, key) => {
    $(id).addEventListener('input', (e) => {
      calState.renderState[key] = e.target.value;
      renderCalCanvas();
    });
  };
  bindText('calTagInput', 'tagText');
  bindText('calTimeInput', 'time');
  bindText('calWeekdayInput', 'weekday');
  bindText('calLocationInput', 'location');
  $('calTwoLineDemoBtn')?.addEventListener('click', () => {
    const demoLoc = '广东省深圳市南山区深南大道9988号\n高新科技园南区研发大楼A座';
    calState.renderState.location = demoLoc;
    $('calLocationInput').value = demoLoc;
    renderCalCanvas();
    showToast('已填入双行地址示例，可在第3组调「地址行距」');
  });
  bindText('calVerifyInput', 'verifyText');
  bindText('calCornerTitleInput', 'cornerTitle');
  bindText('calCornerSubInput', 'cornerSub');
  bindText('calCornerBadgeInput', 'cornerBadge');
  bindText('calCodePrefixInput', 'codePrefix');
  bindText('calCodeInput', 'antiFakeCode');

  $('calDateInput').addEventListener('input', (e) => {
    calState.renderState.date = e.target.value;
    calState.renderState.weekday = getWeekdayLabel(e.target.value);
    $('calWeekdayInput').value = calState.renderState.weekday;
    renderCalCanvas();
  });

  // 开关
  const bindCheck = (id, key) => {
    $(id).addEventListener('change', (e) => {
      calState.renderState[key] = e.target.checked;
      setDirty(true);
      renderCalCanvas();
    });
  };
  bindCheck('calShowLogoToggle', 'showLogo');
  bindCheck('calShowCornerToggle', 'showCorner');
  bindCheck('calShowVerifyToggle', 'showVerify');
  bindCheck('calShowPatternToggle', 'showPattern');

  // 顶部 Logo 上传/清除
  $('calPickLogoBtn').addEventListener('click', () => $('calLogoInput').click());
  $('calLogoInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    const img = await loadImageFromSrc(dataUrl);
    calState.renderState.logoImage = img;
    calState.renderState.logoPreset = '';
    calState.renderState.customLogoDataUrl = dataUrl;
    calState.renderState.showLogo = true;
    $('calShowLogoToggle').checked = true;
    setDirty(true);
    renderCalCanvas();
    e.target.value = '';
  });
  $('calClearLogoBtn').addEventListener('click', () => {
    calState.renderState.logoImage = null;
    calState.renderState.logoPreset = '';
    calState.renderState.customLogoDataUrl = '';
    calState.renderState.showLogo = false;
    $('calShowLogoToggle').checked = false;
    setDirty(true);
    renderCalCanvas();
  });

  // 角标 Logo 上传/清除
  $('calPickCornerLogoBtn').addEventListener('click', () => $('calCornerLogoInput').click());
  $('calCornerLogoInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    const img = await loadImageFromSrc(dataUrl);
    calState.renderState.cornerLogoImage = img;
    calState.renderState.cornerLogoPreset = '';
    calState.renderState.customCornerLogoDataUrl = dataUrl;
    calState.renderState.showCorner = true;
    $('calShowCornerToggle').checked = true;
    setDirty(true);
    renderCalCanvas();
    e.target.value = '';
  });
  $('calClearCornerLogoBtn').addEventListener('click', () => {
    calState.renderState.cornerLogoImage = null;
    calState.renderState.cornerLogoPreset = '';
    calState.renderState.customCornerLogoDataUrl = '';
    setDirty(true);
    renderCalCanvas();
  });

  /** 构造当前精校模板完整配置对象（用于保存到本地或导出为 .json 文件） */
  function buildCurrentTemplatePayload(name, description, id) {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const rs = calState.renderState;
    return {
      id: id || `custom_${Date.now()}`,
      name: (name || `${currentTpl.name}-精校版`).trim(),
      description: (description || '通过模板精校工作台校准保存').trim(),
      baseTemplateId: currentTpl.baseTemplateId || currentTpl.id,
      defaults: {
        scale: rs.scale,
        logoScale: rs.logoScale,
        cornerLogoScale: rs.cornerLogoScale,
        fontWeight: rs.fontWeight,
        mainOpacity: rs.mainOpacity,
        verifyOpacity: rs.verifyOpacity,
        cornerOpacity: rs.cornerOpacity,
        showPattern: rs.showPattern,
        patternOpacity: rs.patternOpacity,
        showLogo: rs.showLogo,
        showVerify: rs.showVerify,
        showCorner: rs.showCorner,
        tagText: rs.tagText,
        verifyText: rs.verifyText,
        cornerTitle: rs.cornerTitle,
        cornerSub: rs.cornerSub,
        cornerBadge: rs.cornerBadge,
        codePrefix: rs.codePrefix,
        logoPreset: rs.logoPreset,
        cornerLogoPreset: rs.cornerLogoPreset,
        customLogoDataUrl: rs.customLogoDataUrl,
        customCornerLogoDataUrl: rs.customCornerLogoDataUrl,
      },
      calibration: { ...rs.calibration },
    };
  }

  // 导入本地模板文件 (.json) 继续精校
  $('importTplBtn').addEventListener('click', () => $('importTplInput').click());
  $('importTplInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.calibration) {
        throw new Error('无效的模板配置文件');
      }
      const saved = saveCustomTemplate({
        ...parsed,
        id: parsed.id || `custom_${Date.now()}`,
        name: parsed.name || file.name.replace(/\.json$/i, ''),
      });
      const latest = saved.find((t) => t.id === (parsed.id || saved[0].id)) || saved[0];
      renderBaseTemplateSelect();
      await loadBaseTemplate(latest.id);
      $('baseTemplateSelect').value = latest.id;
      showToast(`已导入模板「${latest.name}」，可继续精校`);
    } catch (err) {
      showToast(`导入失败：${err.message}`);
    }
    e.target.value = '';
  });

  // 重置参数
  $('resetCalBtn').addEventListener('click', () => {
    loadBaseTemplate(calState.baseTemplateId);
    showToast('已重置为基准模板参数');
  });

  // 导出模板文件 / 配置
  $('exportCodeBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    $('exportTplName').value = currentTpl.scope === 'custom' ? currentTpl.name : `${currentTpl.name}-精校模板`;
    const payload = buildCurrentTemplatePayload($('exportTplName').value, '精校导出模板文件');
    $('exportCodeText').value = JSON.stringify(payload, null, 2);
    $('exportCodeModal').hidden = false;
  });
  $('exportTplName').addEventListener('input', () => {
    const payload = buildCurrentTemplatePayload($('exportTplName').value, '精校导出模板文件');
    $('exportCodeText').value = JSON.stringify(payload, null, 2);
  });
  $('closeExportCodeBtn').addEventListener('click', () => {
    $('exportCodeModal').hidden = true;
  });
  $('copyExportCodeBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('exportCodeText').value);
      showToast('已复制精校配置 JSON');
    } catch (_) {
      $('exportCodeText').select();
      document.execCommand('copy');
      showToast('已复制精校配置');
    }
  });
  $('downloadTplFileBtn').addEventListener('click', () => {
    const name = $('exportTplName').value.trim() || 'watercam-template';
    const payload = buildCurrentTemplatePayload(name, '精校导出模板文件');
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.watercam.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`已下载模板文件 ${name}.watercam.json`);
  });
  $('downloadEncFileBtn').addEventListener('click', async () => {
    const pass = $('exportVaultPass').value.trim();
    if (!pass) {
      showToast('请先输入专属口令再加密导出');
      $('exportVaultPass').focus();
      return;
    }
    const name = $('exportTplName').value.trim() || 'watercam-template';
    const payload = buildCurrentTemplatePayload(name, '口令加密专属定制模板');
    payload.scope = 'vault';
    payload.badge = '专属';
    payload.notice = '当前为口令解锁的专属定制模板，仅在本地浏览器内存中解密使用。';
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
      showToast(`已导出加密包 ${filename}，放入 vault/ 目录部署即可`, 4200);
    } catch (err) {
      showToast(`加密导出失败：${err.message}`);
    }
  });

  // 保存为模板弹窗（只有点确认保存才真正写入本地模板库）
  $('openSaveModalBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const isCustom = currentTpl.scope === 'custom';
    $('overwriteWrap').hidden = !isCustom;
    $('saveOverwriteCheck').checked = isCustom;
    $('saveTplName').value = isCustom ? currentTpl.name : `${currentTpl.name}-精校版`;
    $('saveTplDesc').value = isCustom ? currentTpl.description || '' : '通过模板精校工作台校准保存';
    $('saveTemplateModal').hidden = false;
  });
  $('closeSaveModalBtn').addEventListener('click', () => {
    $('saveTemplateModal').hidden = true;
  });

  $('saveTemplateForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const overwrite = currentTpl.scope === 'custom' && $('saveOverwriteCheck').checked;
    const tplPayload = buildCurrentTemplatePayload(
      $('saveTplName').value,
      $('saveTplDesc').value,
      overwrite ? currentTpl.id : undefined
    );

    try {
      saveCustomTemplate(tplPayload);
      calState.baseTemplateId = tplPayload.id;
      renderBaseTemplateSelect();
      setDirty(false);
      $('saveTemplateModal').hidden = true;
      showToast(`已保存模板「${tplPayload.name}」，返回主页即可选用！`, 3400);
    } catch (err) {
      showToast(`保存失败：可能上传的 Logo 图片过大（${err.message}）`, 3800);
    }
  });

  // 替换到服务器弹窗
  $('openReplaceServerBtn').addEventListener('click', () => {
    const currentTpl = getTemplateById(calState.baseTemplateId);
    $('serverTplName').value = currentTpl.name.replace(/-精校版$/, '') || currentTpl.name;
    $('replaceServerDesc').textContent = APP_CONFIG.publishVaultEndpoint
      ? '输入专属口令后将直接加密并提交替换线上服务器模板。'
      : '当前为纯静态托管（未配置 publishVaultEndpoint），确认后将生成加密替换包 (.enc) 下载，放入项目 vault/ 目录重新部署即可覆盖线上。';
    $('replaceServerModal').hidden = false;
  });
  $('closeReplaceServerBtn').addEventListener('click', () => {
    $('replaceServerModal').hidden = true;
  });
  $('replaceServerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = $('serverVaultPass').value.trim();
    if (!pass) {
      showToast('请输入专属口令');
      $('serverVaultPass').focus();
      return;
    }
    const currentTpl = getTemplateById(calState.baseTemplateId);
    const tplName = $('serverTplName').value.trim() || currentTpl.name;
    const targetId = currentTpl.scope === 'vault' ? currentTpl.id : 'jinri_watermark';
    const payload = buildCurrentTemplatePayload(tplName, '口令解锁的专属定制模板（精校版）', targetId);
    payload.scope = 'vault';
    payload.badge = '专属';
    payload.notice = '当前为口令解锁的专属定制模板，仅在本地浏览器内存中解密使用。';

    const btn = $('submitReplaceServerBtn');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '处理中...';
    try {
      const { filename, jsonText } = await encryptTemplatePayload(payload, pass);
      if (APP_CONFIG.publishVaultEndpoint) {
        const res = await fetch(APP_CONFIG.publishVaultEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename, content: jsonText }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        $('replaceServerModal').hidden = true;
        setDirty(false);
        showToast(`已成功替换服务器模板 ${filename}`, 3800);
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
        $('replaceServerModal').hidden = true;
        setDirty(false);
        showToast(`已生成替换包 ${filename}（放入 vault/ 目录并部署即可替换线上）`, 4500);
      }
    } catch (err) {
      showToast(`替换失败：${err.message}`, 4000);
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  });
}

/** 确保精校画布所需自定义字体（数字/标签/MiSans）加载完成 */
async function ensureCalFontsLoaded() {
  if (!document.fonts || !document.fonts.load) return;
  const rs = calState.renderState;
  const sample = `${rs.location || ''}${rs.date || ''}${rs.weekday || ''}${rs.verifyText || ''}0123456789.`;
  try {
    await Promise.all([
      document.fonts.load('600 48px "WaterCamNum"', rs.time || '14:03'),
      document.fonts.load('900 40px "WaterCamTag"', rs.tagText || '打卡'),
      document.fonts.load(`${rs.fontWeight || 500} 36px "Inter"`, '0123456789.'),
      document.fonts.load('500 36px "Noto Sans"', '0123456789.'),
      document.fonts.load(`${rs.fontWeight || 500} 36px "Roboto"`, '0123456789.'),
      document.fonts.load('600 24px "Roboto Mono"', `${rs.antiFakeCode || ''}0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`),
      document.fonts.load(`${rs.fontWeight || 500} 36px "MiSans"`, sample),
    ]);
  } catch (_) {}
}

async function init() {
  buildParamGroupsUI();
  renderBaseTemplateSelect();
  bindEvents();

  // 如果 URL 指定 ?tpl=xxx，则自动以该模板为基准开始精校
  const urlTplId = new URLSearchParams(location.search).get('tpl');
  await loadBaseTemplate(urlTplId || 'classic_checkin');
  createDemoRefPhoto();
  await ensureCalFontsLoaded();
  renderCalCanvas();
}

init();
