/**
 * WaterCam 模板渲染与布局内核 V2（纯渲染引擎，零 DOM 依赖）
 *
 * 三阶段确定性流水线：
 *   0. resolveEffectiveProps : 合并 runtimeBindings、互斥显隐、文本数据源与空态折叠
 *   1A. measureIntrinsic     : 自底向上内在尺寸测量
 *   1B. resolveDependentSizes: DAG 拓扑求解 matchTarget / stretch / fill（含环路检测）
 *   2. layoutAndPaint        : 自顶向下槽位分配、纯视觉 nudge 平移、HitBox 采集与分层绘制
 */

export const FONT_SANS =
  '"MiSans", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';

export const FONT_TAG =
  '"WaterCamTag", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';

export const FONT_NUM =
  '"WaterCamNum", "DIN Condensed", "Oswald", "Bahnschrift Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';

export const FONT_MONO =
  '"Roboto Mono", "JetBrains Mono", "SF Mono", "Consolas", "Menlo", monospace';

export const FONT_FAMILY_MAP = {
  misans: FONT_SANS,
  tag_heavy: FONT_TAG,
  time_num: FONT_NUM,
  inter: `"Inter", "PingFang SC", ${FONT_SANS}`,
  noto: `"Noto Sans", "PingFang SC", ${FONT_SANS}`,
  roboto: `"Roboto", ${FONT_SANS}`,
  roboto_mono: FONT_MONO,
  system: '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
};

// ============================================================================
// 1. 节点默认工厂与深拷贝工具
// ============================================================================

let _nodeUidCounter = 1;
export function generateNodeId(prefix = 'node') {
  return `${prefix}_${Date.now().toString(36)}_${(_nodeUidCounter++).toString(36)}`;
}

export function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(deepClone);
  const out = {};
  for (const k of Object.keys(obj)) {
    out[k] = deepClone(obj[k]);
  }
  return out;
}

export function createNode(type, overrides = {}) {
  const base = {
    id: overrides.id || generateNodeId(type),
    type,
    name: overrides.name || {
      group: '布局容器',
      box: '视觉底框',
      text: '文本元素',
      line: '装饰线',
      image: '图片/图标',
    }[type] || '节点',
    visible: true,
    opacity: 1.0,
    brightness: 1.0,
    collapseWhenEmpty: true,
    layoutMode: 'flow',
    anchor: {
      refTarget: 'canvas',
      point: 'bottom-left',
    },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    nudgeX: 0,
    nudgeY: 0,
    sizing: {
      widthMode: 'auto',
      heightMode: 'auto',
      fixedWidth: 0,
      fixedHeight: 0,
      matchTargetId: '',
      matchScale: 1.0,
      fallbackWidth: 138,
      fallbackHeight: 0,
    },
    runtimeBindings: {},
    exposeToggle: '',
  };

  let specific = {};
  if (type === 'group') {
    specific = {
      direction: 'column-up',
      gap: 0,
      alignItems: 'left',
      children: [],
    };
  } else if (type === 'box') {
    specific = {
      direction: 'row',
      gap: 12,
      alignItems: 'center',
      padding: { top: 8, right: 14, bottom: 8, left: 14 },
      radius: 12,
      fill: {
        type: 'solid',
        color: '#0f172a',
        alpha: 0.68,
        gradientAngle: 0,
        stops: [
          { pos: 0, color: '#ffffff', alpha: 0.64 },
          { pos: 1, color: '#e4f0fc', alpha: 0.72 },
        ],
      },
      border: { enabled: false, width: 2, color: '#ffffff', alpha: 0.62 },
      pattern: { type: 'none', intensity: 0.72, density: 5.4, lineWidth: 0.9, topGlowAlpha: 0.38 },
      shadow: { enabled: false, color: '#000000', alpha: 0.24, blur: 10, offsetX: 0, offsetY: 2.5 },
      children: [],
    };
  } else if (type === 'text') {
    specific = {
      bindField: 'static',
      textValue: '示例文本',
      prefix: '',
      suffix: '',
      fontFamily: 'misans',
      fontSize: 32,
      fontWeight: 500,
      scaleX: 1,
      scaleY: 1,
      tracking: 0,
      opticalVerticalCenter: false,
      refSampleText: '',
      monoCellRatio: 0.62,
      slotAlign: 'left',
      multiline: false,
      maxVisualUnitsPerLine: 19,
      maxLines: 2,
      lineStep: 42,
      canvasRightMargin: 60,
      specialFormat: 'none',
      dateDotStyle: 'square',
      dotSizeRatio: 0.135,
      codeLength: 14,
      fill: {
        type: 'solid',
        color: '#ffffff',
        alpha: 1,
        gradientAngle: 90,
        stops: [
          { pos: 0, color: '#1875f2', alpha: 1 },
          { pos: 0.52, color: '#0a3a82', alpha: 1 },
          { pos: 1, color: '#020a18', alpha: 1 },
        ],
      },
      stroke: { enabled: false, width: 6.8, color: '#ffffff', alpha: 1, join: 'round' },
      shadow: { enabled: false, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 },
    };
  } else if (type === 'line') {
    specific = {
      orientation: 'vertical',
      thickness: 6,
      startTrim: 0,
      endTrim: 0,
      visibleOnlyWithBothSiblings: false,
      radius: 0,
      fill: {
        type: 'solid',
        color: '#ffce1a',
        alpha: 1,
        gradientAngle: 0,
        stops: [],
      },
      shadow: { enabled: false, color: '#000000', alpha: 0.35, blur: 4, offsetX: 0, offsetY: 0 },
    };
  } else if (type === 'image') {
    specific = {
      sourceType: 'upload',
      builtinIconName: 'shield-check',
      assetId: '',
      fitMode: 'fitBox',
      maxW: 300,
      maxH: 180,
      scale: 1.0,
      tintColor: '#ffffff',
      tintAlpha: 1.0,
      exclusiveNodeId: '',
      shadow: { enabled: false, color: '#000000', alpha: 0.25, blur: 8, offsetX: 0, offsetY: 0 },
    };
  }

  return mergeDeep(mergeDeep(base, specific), overrides);
}

function mergeDeep(target, source) {
  const out = { ...target };
  for (const key of Object.keys(source || {})) {
    const sv = source[key];
    const tv = out[key];
    if (
      sv &&
      typeof sv === 'object' &&
      !Array.isArray(sv) &&
      tv &&
      typeof tv === 'object' &&
      !Array.isArray(tv)
    ) {
      out[key] = mergeDeep(tv, sv);
    } else if (sv !== undefined) {
      out[key] = Array.isArray(sv) ? deepClone(sv) : sv;
    }
  }
  return out;
}

// ============================================================================
// 2. 异步资源缓存协议 (AssetCache)
// ============================================================================

const _assetCache = new Map();
const _pendingLoads = new Map();
const MAX_ASSET_CACHE_SIZE = 64;

function setAssetCacheEntry(key, img) {
  if (_assetCache.has(key)) _assetCache.delete(key);
  _assetCache.set(key, img);
  while (_assetCache.size > MAX_ASSET_CACHE_SIZE) {
    const oldestKey = _assetCache.keys().next().value;
    _assetCache.delete(oldestKey);
  }
}

function buildAssetCacheKey(assetId, dataUrl) {
  const s = String(dataUrl || '');
  const len = s.length;
  const midStart = Math.max(0, Math.floor(len / 2) - 16);
  const head = s.slice(0, 32);
  const mid = s.slice(midStart, midStart + 32);
  const tail = s.slice(-32);
  return `${assetId || 'anon'}:${len}:${head}:${mid}:${tail}`;
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image constructor unavailable'));
      return;
    }
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode();
      } catch (_) {
        // decode() 在部分浏览器对 SVG/DataURL 可能抛错，onload 已足够
      }
      resolve(img);
    };
    img.onerror = (err) => reject(err || new Error('Image load failed'));
    img.src = dataUrl;
  });
}

export async function preloadTemplateAssets(templateV2) {
  const assets = templateV2?.assets || {};
  const entries = Object.entries(assets).filter(([, url]) => typeof url === 'string' && url.length > 0);
  await Promise.all(
    entries.map(async ([assetId, dataUrl]) => {
      const key = buildAssetCacheKey(assetId, dataUrl);
      if (_assetCache.has(key)) return _assetCache.get(key);
      if (_pendingLoads.has(key)) return _pendingLoads.get(key);
      const p = loadImageFromDataUrl(dataUrl)
        .then((img) => {
          setAssetCacheEntry(key, img);
          _pendingLoads.delete(key);
          return img;
        })
        .catch((err) => {
          _pendingLoads.delete(key);
          console.warn(`预解码资源 ${assetId} 失败:`, err);
          return null;
        });
      _pendingLoads.set(key, p);
      return p;
    })
  );
}

export function getCachedAssetImage(assetId, dataUrl, onLoaded) {
  if (!dataUrl) return null;
  const key = buildAssetCacheKey(assetId, dataUrl);
  if (_assetCache.has(key)) return _assetCache.get(key);
  if (!_pendingLoads.has(key) && typeof Image !== 'undefined') {
    const p = loadImageFromDataUrl(dataUrl)
      .then((img) => {
        setAssetCacheEntry(key, img);
        _pendingLoads.delete(key);
        if (typeof onLoaded === 'function') onLoaded(img);
        return img;
      })
      .catch(() => {
        _pendingLoads.delete(key);
        return null;
      });
    _pendingLoads.set(key, p);
  }
  return null;
}

// ============================================================================
// 3. 文本测量、格式化与绘制原语
// ============================================================================

export function getWeekdayLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const names = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return names[d.getDay()];
}

export function formatDotDate(dateStr, style = 'square') {
  if (!dateStr) return '';
  if (style === 'hyphen') return dateStr.replace(/\./g, '-');
  if (style === 'slash') return dateStr.replace(/[-.]/g, '/');
  if (style === 'cn') {
    const m = String(dateStr).match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
    if (m) return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
  }
  return dateStr.replace(/-/g, '.');
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function hexToRgba(color, alpha = 1) {
  if (!color) return `rgba(255,255,255,${alpha})`;
  if (color.startsWith('rgba') || color.startsWith('rgb')) {
    const nums = color.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      const a = nums.length >= 4 ? Number(nums[3]) * alpha : alpha;
      return `rgba(${nums[0]}, ${nums[1]}, ${nums[2]}, ${clamp(a, 0, 1)})`;
    }
    return color;
  }
  let hex = color.replace('#', '').trim();
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (hex.length !== 6) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

function buildFillStyle(ctx, fill, x, y, w, h) {
  if (!fill || fill.type === 'none') return null;
  if (fill.type === 'linearGradient' && Array.isArray(fill.stops) && fill.stops.length > 0) {
    const angleRad = ((fill.gradientAngle ?? 0) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const halfSpan = Math.abs(Math.cos(angleRad)) * (w / 2) + Math.abs(Math.sin(angleRad)) * (h / 2);
    const dx = Math.cos(angleRad) * halfSpan;
    const dy = Math.sin(angleRad) * halfSpan;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    for (const stop of fill.stops) {
      grad.addColorStop(clamp(stop.pos ?? 0, 0, 1), hexToRgba(stop.color || '#ffffff', stop.alpha ?? 1));
    }
    return grad;
  }
  return hexToRgba(fill.color || '#ffffff', fill.alpha ?? 1);
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function measureTrackedText(ctx, text, tracking = 0, scaleX = 1) {
  if (!text) return 0;
  if (!tracking) return ctx.measureText(text).width * scaleX;
  const chars = [...text];
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += tracking;
  }
  return total * scaleX;
}

function drawTrackedText(ctx, text, x, y, { tracking = 0, scaleX = 1, scaleY = 1, align = 'left', stroke = false, fill = null, ascent = 0, descent = 0 } = {}) {
  if (!text) return 0;
  const chars = [...text];
  const totalUnscaled = tracking
    ? chars.reduce((acc, ch, i) => acc + ctx.measureText(ch).width + (i < chars.length - 1 ? tracking : 0), 0)
    : ctx.measureText(text).width;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);
  ctx.textAlign = 'left';

  let startX = 0;
  if (align === 'right') startX = -totalUnscaled;
  else if (align === 'center') startX = -totalUnscaled / 2;

  if (!stroke && fill && fill.type === 'linearGradient') {
    const sy = Math.abs(scaleY) > 1e-6 ? scaleY : 1;
    const localAsc = ascent / sy;
    const localDesc = descent / sy;
    ctx.fillStyle = buildFillStyle(ctx, fill, startX, -localAsc, Math.max(1, totalUnscaled), Math.max(1, localAsc + localDesc));
  }

  if (!tracking) {
    if (stroke) ctx.strokeText(text, startX, 0);
    else ctx.fillText(text, startX, 0);
  } else {
    let dx = startX;
    for (let i = 0; i < chars.length; i++) {
      if (stroke) ctx.strokeText(chars[i], dx, 0);
      else ctx.fillText(chars[i], dx, 0);
      dx += ctx.measureText(chars[i]).width + tracking;
    }
  }
  ctx.restore();
  return totalUnscaled * scaleX;
}

function getMonospaceCellWidth(ctx, fontSize, ratio = 0.62) {
  return Math.max(ctx.measureText('W').width, ctx.measureText('0').width, fontSize * ratio);
}

function measureMonospaceCode(ctx, code, fontSize, tracking = 0, scaleX = 1, ratio = 0.62) {
  if (!code) return 0;
  const chars = [...code];
  const cellW = getMonospaceCellWidth(ctx, fontSize, ratio);
  const totalUnscaled = chars.length * cellW + Math.max(0, chars.length - 1) * tracking;
  return totalUnscaled * scaleX;
}

function drawMonospaceCode(ctx, code, x, y, fontSize, { tracking = 0, scaleX = 1, scaleY = 1, align = 'left', ratio = 0.62, stroke = false, fill = null, ascent = 0, descent = 0 } = {}) {
  if (!code) return 0;
  const chars = [...code];
  const cellW = getMonospaceCellWidth(ctx, fontSize, ratio);
  const totalUnscaled = chars.length * cellW + Math.max(0, chars.length - 1) * tracking;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);
  ctx.textAlign = 'left';

  let startX = 0;
  if (align === 'right') startX = -totalUnscaled;
  else if (align === 'center') startX = -totalUnscaled / 2;

  if (!stroke && fill && fill.type === 'linearGradient') {
    const sy = Math.abs(scaleY) > 1e-6 ? scaleY : 1;
    const localAsc = ascent / sy;
    const localDesc = descent / sy;
    ctx.fillStyle = buildFillStyle(ctx, fill, startX, -localAsc, Math.max(1, totalUnscaled), Math.max(1, localAsc + localDesc));
  }

  let dx = startX;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const charW = ctx.measureText(ch).width;
    if (stroke) ctx.strokeText(ch, dx + (cellW - charW) / 2, 0);
    else ctx.fillText(ch, dx + (cellW - charW) / 2, 0);
    dx += cellW + tracking;
  }

  ctx.restore();
  return totalUnscaled * scaleX;
}

function measureDotDate(ctx, dateStr, fontSize, { tracking = 0, scaleX = 1, dotStyle = 'square', dotSizeRatio = 0.135 } = {}) {
  if (!dateStr) return 0;
  if (dotStyle !== 'square' || !dateStr.includes('.')) {
    return measureTrackedText(ctx, dateStr, tracking, scaleX);
  }
  const parts = dateStr.split('.');
  const dotSize = Math.max(2, fontSize * dotSizeRatio);
  const dotAdvance = Math.max(dotSize * 1.95, ctx.measureText('.').width * scaleX) + tracking * scaleX;
  let w = 0;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]) w += measureTrackedText(ctx, parts[i], tracking, scaleX);
    if (i < parts.length - 1) w += dotAdvance;
  }
  return w;
}

function drawDotDate(ctx, dateStr, x, y, fontSize, { tracking = 0, scaleX = 1, scaleY = 1, dotStyle = 'square', dotSizeRatio = 0.135, fill = null, ascent = 0, descent = 0 } = {}) {
  if (!dateStr) return 0;
  if (dotStyle !== 'square' || !dateStr.includes('.')) {
    return drawTrackedText(ctx, dateStr, x, y, { tracking, scaleX, scaleY, fill, ascent, descent });
  }
  const parts = dateStr.split('.');
  const dotSize = Math.max(2, fontSize * dotSizeRatio);
  const dotAdvance = Math.max(dotSize * 1.95, ctx.measureText('.').width * scaleX) + tracking * scaleX;
  let curX = x;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]) {
      curX += drawTrackedText(ctx, parts[i], curX, y, { tracking, scaleX, scaleY, fill, ascent, descent });
    }
    if (i < parts.length - 1) {
      const gapBefore = tracking * scaleX;
      const boxCenterX = curX + gapBefore + (dotAdvance - gapBefore) / 2;
      const dotX = boxCenterX - dotSize / 2;
      const dotY = y - dotSize * 1.05;
      ctx.fillRect(dotX, dotY, dotSize, dotSize);
      curX += dotAdvance;
    }
  }
  return curX - x;
}

function wrapText(ctx, text, maxWidth, tracking = 0, scaleX = 1, maxLines = 0) {
  if (!text) return { lines: [], truncated: false };
  const lines = [];
  let current = '';
  let truncated = false;
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      lines.push(current);
      current = '';
      if (maxLines > 0 && lines.length >= maxLines) {
        if (i < chars.length - 1) truncated = true;
        break;
      }
      continue;
    }
    const next = current + ch;
    if (measureTrackedText(ctx, next, tracking, scaleX) > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (maxLines > 0 && lines.length >= maxLines) {
        truncated = true;
        current = '';
        break;
      }
    } else {
      current = next;
    }
  }
  if (current) {
    if (maxLines <= 0 || lines.length < maxLines) {
      lines.push(current);
    } else {
      truncated = true;
    }
  }
  return { lines, truncated };
}

/** 6 层钞票级椭圆扭索防伪底纹（1:1 保真迁移） */
function drawGuillochePattern(ctx, x, y, w, h, u, patternCfg) {
  const intensity = patternCfg?.intensity ?? 0.72;
  if (intensity <= 0 || !Number.isFinite(u) || u <= 1e-4 || w <= 0 || h <= 0) return;

  const density = Math.max(2, patternCfg?.density ?? 5.4);
  const baseLineW = patternCfg?.lineWidth ?? 0.9;
  const topGlowAlpha = patternCfg?.topGlowAlpha ?? 0.38;

  // 1. 内部虹彩/蓝紫半透明底光
  const sheen = ctx.createLinearGradient(x, y, x + w, y);
  sheen.addColorStop(0, `rgba(240, 246, 255, ${0.24 * intensity})`);
  sheen.addColorStop(0.32, `rgba(236, 230, 244, ${0.28 * intensity})`);
  sheen.addColorStop(0.55, `rgba(220, 206, 232, ${0.30 * intensity})`);
  sheen.addColorStop(0.78, `rgba(198, 224, 252, ${0.38 * intensity})`);
  sheen.addColorStop(1, `rgba(176, 214, 255, ${0.48 * intensity})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);

  // 2. 笔刷水平渐变
  const strokeGrad = ctx.createLinearGradient(x, y, x + w, y);
  strokeGrad.addColorStop(0, `rgba(116, 156, 220, ${0.58 * intensity})`);
  strokeGrad.addColorStop(0.42, `rgba(148, 138, 182, ${0.46 * intensity})`);
  strokeGrad.addColorStop(0.72, `rgba(104, 162, 232, ${0.60 * intensity})`);
  strokeGrad.addColorStop(1, `rgba(68, 142, 232, ${0.78 * intensity})`);

  ctx.lineWidth = Math.max(0.7, baseLineW * u);
  ctx.strokeStyle = strokeGrad;

  // 3. 左侧同心扁椭圆弧组
  const leftCx = x + w * 0.18;
  const leftCy = y + h * 0.5;
  for (let i = 1; i <= 14; i++) {
    ctx.beginPath();
    ctx.ellipse(leftCx, leftCy, (18 + i * 7.5) * u, (10 + i * 4.2) * u, -0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. 中间偏右核心椭圆花结
  const midCx = x + w * 0.56;
  const midCy = y + h * 0.44;
  ctx.save();
  ctx.strokeStyle = `rgba(138, 128, 178, ${0.42 * intensity})`;
  const ringCount = 14;
  for (let i = 0; i < ringCount; i++) {
    const angle = (i / ringCount) * Math.PI;
    ctx.beginPath();
    ctx.ellipse(midCx, midCy, 66 * u, 28 * u, angle, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let r = 1; r <= 6; r++) {
    ctx.beginPath();
    ctx.ellipse(midCx, midCy, (10 + r * 6.5) * u, (6 + r * 4.0) * u, 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 5. 全幅微弯竖向蓝线交叉弧网
  ctx.save();
  ctx.lineWidth = Math.max(0.75, (baseLineW + 0.1) * u);
  const fullBlue = ctx.createLinearGradient(x, y, x + w, y);
  fullBlue.addColorStop(0, `rgba(98, 152, 224, ${0.52 * intensity})`);
  fullBlue.addColorStop(0.45, `rgba(116, 154, 218, ${0.38 * intensity})`);
  fullBlue.addColorStop(0.75, `rgba(88, 152, 232, ${0.58 * intensity})`);
  fullBlue.addColorStop(1, `rgba(68, 138, 230, ${0.78 * intensity})`);
  ctx.strokeStyle = fullBlue;

  const rawSpacing = density * u;
  const maxSpan = w + 24 * u;
  const spacing = Math.max(rawSpacing, maxSpan / 400, 1);
  const startX = x - 8 * u;
  for (let gx = startX, iter = 0; gx <= x + w + 16 * u && iter < 420; gx += spacing, iter++) {
    ctx.beginPath();
    ctx.moveTo(gx - 3 * u, y - 4 * u);
    ctx.quadraticCurveTo(gx + 8 * u, y + h * 0.5, gx - 2 * u, y + h + 4 * u);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(gx + 2 * u, y - 4 * u);
    ctx.quadraticCurveTo(gx - 7 * u, y + h * 0.5, gx + 3 * u, y + h + 4 * u);
    ctx.stroke();
  }
  ctx.restore();

  // 6. 顶部玻璃感柔和白光高光带
  const topGlow = ctx.createLinearGradient(x, y, x, y + h * 0.42);
  topGlow.addColorStop(0, `rgba(255, 255, 255, ${topGlowAlpha * intensity})`);
  topGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(x, y, w, h * 0.42);
}

/** 绘制内置盾牌勾选矢量图标 */
function drawShieldIcon(ctx, cx, cy, size, color) {
  const w = size * 0.74;
  const h = size * 1.06;
  const top = cy - h / 2;
  const left = cx - w / 2;
  const right = left + w;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.105);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.quadraticCurveTo(cx + w * 0.24, top + h * 0.14, right, top + h * 0.18);
  ctx.lineTo(right, top + h * 0.50);
  ctx.bezierCurveTo(right, top + h * 0.78, cx + w * 0.22, top + h * 0.93, cx, top + h);
  ctx.bezierCurveTo(cx - w * 0.22, top + h * 0.93, left, top + h * 0.78, left, top + h * 0.50);
  ctx.lineTo(left, top + h * 0.18);
  ctx.quadraticCurveTo(cx - w * 0.24, top + h * 0.14, cx, top);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - w * 0.22, cy + h * 0.03);
  ctx.lineTo(cx - w * 0.03, cy + h * 0.20);
  ctx.lineTo(cx + w * 0.27, cy - h * 0.13);
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 4. 三阶段确定性渲染引擎
// ============================================================================

function splitVerifyText(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(.*?)\s*([|｜])\s*(.*)$/);
  if (!m) return { left: s, pipe: '', right: '' };
  return { left: m[1].trim(), pipe: m[2], right: m[3].trim() };
}

function setNestedProp(obj, path, val) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {};
    } else {
      cur[parts[i]] = { ...cur[parts[i]] };
    }
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = val;
}

function getNestedProp(obj, path) {
  const parts = path.split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function resolveTextContent(eff, runtimeState) {
  const field = eff.bindField || 'static';
  let body = '';
  if (field === 'static') {
    body = eff.textValue ?? '';
  } else if (field === 'time') {
    body = (runtimeState.time ?? eff.textValue ?? '09:00').trim();
  } else if (field === 'date') {
    const rawDate = runtimeState.date ?? eff.textValue ?? '';
    body = formatDotDate(rawDate, eff.dateDotStyle || 'square').trim();
  } else if (field === 'weekday') {
    body = (runtimeState.weekday || getWeekdayLabel(runtimeState.date) || eff.textValue || '').trim();
  } else if (field === 'verifyLeft') {
    body = splitVerifyText(runtimeState.verifyText ?? eff.textValue ?? '').left;
  } else if (field === 'verifyRight') {
    body = splitVerifyText(runtimeState.verifyText ?? eff.textValue ?? '').right;
  } else if (field === 'tagText') {
    // 兼容空字符串：如果 runtimeState.tagText 显式为 ''，应为空，不回退到默认 '打卡'
    const raw = runtimeState.tagText !== undefined ? runtimeState.tagText : (eff.textValue ?? '');
    body = String(raw).trim();
  } else {
    const raw = runtimeState[field] !== undefined ? runtimeState[field] : (eff.textValue ?? '');
    body = String(raw).trim();
  }

  if (!body) return '';
  return `${eff.prefix || ''}${body}${eff.suffix || ''}`;
}

/** Stage 0: 解析有效属性、运行时绑定、互斥显隐与数据源 */
function buildNodeCtxTree(roots, templateV2, runtimeState, options) {
  const byId = new Map();
  const rootCtxs = [];
  const allCtxs = [];

  function visit(node, parentCtx, depth) {
    const eff = deepClone(node);
    const bindings = eff.runtimeBindings || {};

    for (const [propPath, rule] of Object.entries(bindings)) {
      if (!rule || !rule.stateKey) continue;
      const stateVal = runtimeState[rule.stateKey];
      if (stateVal === undefined) continue;

      if (propPath === 'imageSource') {
        eff._runtimeImage = stateVal || null;
        continue;
      }

      if (rule.mode === 'multiply') {
        const baseVal = Number(getNestedProp(eff, propPath) ?? 1);
        let nextVal = baseVal * Number(stateVal);
        if (rule.min !== undefined) nextVal = Math.max(rule.min, nextVal);
        if (rule.max !== undefined) nextVal = Math.min(rule.max, nextVal);
        setNestedProp(eff, propPath, nextVal);
      } else {
        let nextVal = stateVal;
        if (typeof nextVal === 'number') {
          if (rule.min !== undefined) nextVal = Math.max(rule.min, nextVal);
          if (rule.max !== undefined) nextVal = Math.min(rule.max, nextVal);
        }
        setNestedProp(eff, propPath, nextVal);
      }
    }

    const nodeCtx = {
      node,
      eff,
      parent: parentCtx,
      depth,
      children: [],
      collapsed: eff.visible === false,
      forceHidden: false,
      slotW: 0,
      slotH: 0,
      ascent: 0,
      descent: 0,
      baselineOffset: 0,
      lines: [],
      resolvedText: '',
      resolvedImage: null,
      slotBox: { x: 0, y: 0, w: 0, h: 0 },
      drawBox: { x: 0, y: 0, w: 0, h: 0 },
    };

    if (eff.type === 'text') {
      nodeCtx.resolvedText = resolveTextContent(eff, runtimeState);
      if (eff.collapseWhenEmpty && !nodeCtx.resolvedText) {
        nodeCtx.collapsed = true;
      }
    } else if (eff.type === 'image') {
      if (eff.sourceType === 'builtinIcon') {
        nodeCtx.resolvedImage = { isBuiltin: true, name: eff.builtinIconName || 'shield-check' };
      } else {
        let img = eff._runtimeImage || null;
        if (!img && eff.assetId && templateV2.assets?.[eff.assetId]) {
          img = getCachedAssetImage(eff.assetId, templateV2.assets[eff.assetId], options?.onAssetLoaded);
        }
        nodeCtx.resolvedImage = img;
        if (!img && eff.collapseWhenEmpty) {
          nodeCtx.collapsed = true;
        }
      }
    }

    byId.set(eff.id, nodeCtx);
    allCtxs.push(nodeCtx);

    if (Array.isArray(eff.children)) {
      for (const child of eff.children) {
        nodeCtx.children.push(visit(child, nodeCtx, depth + 1));
      }
    }
    return nodeCtx;
  }

  for (const r of roots) {
    rootCtxs.push(visit(r, null, 0));
  }

  // 解析互斥显隐 exclusiveNodeId
  for (const nc of allCtxs) {
    if (nc.eff.type === 'image' && !nc.collapsed && nc.eff.exclusiveNodeId) {
      const target = byId.get(nc.eff.exclusiveNodeId);
      if (target) {
        target.forceHidden = true;
        target.collapsed = true;
      }
    }
  }

  return { rootCtxs, byId, allCtxs };
}

function getFontString(eff, fontSizePx) {
  const family = FONT_FAMILY_MAP[eff.fontFamily] || FONT_SANS;
  const weight = eff.fontWeight ?? 500;
  return `${weight} ${fontSizePx}px ${family}`;
}

function measureTextMetrics(ctx, eff, text, u, canvasWidth, maxWidthOverride = null, leftInsetPx = 0, warnings = null) {
  const fontSize = Math.max(1, (eff.fontSize ?? 32) * u);
  const tracking = (eff.tracking || 0) * u;
  const scaleX = Math.max(0.05, eff.scaleX ?? 1);
  const scaleY = Math.max(0.05, eff.scaleY ?? 1);

  ctx.save();
  ctx.font = getFontString(eff, fontSize);

  const sampleMetrics = ctx.measureText(text || '0');
  const rawAsc = sampleMetrics.actualBoundingBoxAscent;
  const rawDesc = sampleMetrics.actualBoundingBoxDescent;
  const hasAsc = typeof rawAsc === 'number' && !Number.isNaN(rawAsc) && rawAsc > 0;
  const hasDesc = typeof rawDesc === 'number' && !Number.isNaN(rawDesc);
  const ascent = (hasAsc ? rawAsc : fontSize * 0.78) * scaleY;
  // 注意：移动端对纯数字/紧凑黑体测出的 actualBoundingBoxDescent 可能为微小负数（字形底部略高于基线），
  // 不可用 rawDesc >= 0 过滤，否则会错误回退到 fontSize * 0.16 导致居中文字整体偏上
  const descent = (hasDesc ? rawDesc : fontSize * 0.16) * scaleY;

  if (eff.multiline) {
    const unitsLimit = Math.max(1, eff.maxVisualUnitsPerLine || 19);
    const idealMaxW =
      (unitsLimit + 0.2) * fontSize * scaleX + Math.max(0, unitsLimit - 1) * Math.max(0, tracking);
    const rightMarginPx = Math.max(0, (eff.canvasRightMargin ?? 60) * u);
    const canvasCapW = Math.max(fontSize, canvasWidth - leftInsetPx - rightMarginPx);
    const wrapLimitW = maxWidthOverride !== null ? Math.min(maxWidthOverride, idealMaxW) : Math.min(idealMaxW, canvasCapW);

    const wrapped = wrapText(ctx, text, wrapLimitW, tracking, scaleX, Math.max(0, eff.maxLines || 0));
    const lines = wrapped.lines;
    if (wrapped.truncated && Array.isArray(warnings)) {
      warnings.push(`多行文本「${eff.name || eff.id}」超出最大行数 (${eff.maxLines})，末尾内容已截断`);
    }
    let maxLineW = 0;
    for (const ln of lines) {
      maxLineW = Math.max(maxLineW, measureTrackedText(ctx, ln, tracking, scaleX));
    }
    const lineStep = Math.max(fontSize * 0.5, (eff.lineStep || (eff.fontSize ?? 32) * 1.3) * u);
    const slotH = lines.length > 0 ? Math.max(1, ascent + (lines.length - 1) * lineStep + descent) : 0;
    ctx.restore();
    return { slotW: maxLineW, slotH, ascent, descent, baselineOffset: ascent, lines };
  }

  let textW = 0;
  if (eff.sizing?.widthMode === 'monospaceGrid') {
    textW = measureMonospaceCode(ctx, text, fontSize, tracking, scaleX, eff.monoCellRatio ?? 0.62);
  } else if (eff.specialFormat === 'dotDate') {
    textW = measureDotDate(ctx, text, fontSize, {
      tracking,
      scaleX,
      dotStyle: eff.dateDotStyle || 'square',
      dotSizeRatio: eff.dotSizeRatio ?? 0.135,
    });
  } else {
    textW = measureTrackedText(ctx, text, tracking, scaleX);
  }

  let slotW = textW;
  if (eff.sizing?.widthMode === 'refSample' && eff.refSampleText) {
    const refW = measureTrackedText(ctx, eff.refSampleText, tracking, scaleX);
    slotW = Math.max(textW, refW);
  } else if (eff.sizing?.widthMode === 'fixed') {
    slotW = Math.max(0, (eff.sizing.fixedWidth ?? 0) * u);
  }

  let slotH = Math.max(1, ascent + descent);
  if (eff.sizing?.heightMode === 'fixed') {
    slotH = Math.max(0, (eff.sizing.fixedHeight ?? 0) * u);
  }

  ctx.restore();
  return { slotW, slotH, ascent, descent, baselineOffset: ascent, lines: [text] };
}

/** 仅计算容器汇总尺寸（供 Pass 1A 和 Pass 1B 增量重算共用） */
function recomputeContainerSize(nc, u) {
  const eff = nc.eff;
  const isBox = eff.type === 'box';
  const padT = isBox ? (eff.padding?.top || 0) * u : 0;
  const padR = isBox ? (eff.padding?.right || 0) * u : 0;
  const padB = isBox ? (eff.padding?.bottom || 0) * u : 0;
  const padL = isBox ? (eff.padding?.left || 0) * u : 0;

  // 处理 visibleOnlyWithBothSiblings 的装饰线
  const nonConditionalActive = nc.children.filter(
    (c) => !c.collapsed && !(c.eff.type === 'line' && c.eff.visibleOnlyWithBothSiblings)
  );
  for (let i = 0; i < nc.children.length; i++) {
    const ch = nc.children[i];
    if (ch.eff.type === 'line' && ch.eff.visibleOnlyWithBothSiblings) {
      const hasLeft = nc.children.slice(0, i).some((s) => !s.collapsed && s.eff.type !== 'line');
      const hasRight = nc.children.slice(i + 1).some((s) => !s.collapsed && s.eff.type !== 'line');
      ch.collapsed = ch.eff.visible === false || ch.forceHidden || !(hasLeft && hasRight);
    }
  }

  const active = nc.children.filter((c) => !c.collapsed);
  if (active.length === 0 && eff.collapseWhenEmpty) {
    nc.collapsed = true;
    nc.slotW = 0;
    nc.slotH = 0;
    return;
  }
  if (eff.visible !== false && !nc.forceHidden && (active.length > 0 || !eff.collapseWhenEmpty)) {
    nc.collapsed = false;
  }

  const isRow = eff.direction === 'row' || eff.direction === 'row-reverse';
  const gapPx = active.length > 1 ? (eff.gap || 0) * u * (active.length - 1) : 0;

  let contentW = 0;
  let contentH = 0;

  if (isRow) {
    let maxAsc = 0;
    let maxDesc = 0;
    let hasBaseline = false;
    for (const ch of active) {
      const m = ch.eff.margin || {};
      contentW += ((m.left || 0) + (m.right || 0)) * u + ch.slotW;
      if (eff.alignItems === 'baseline' && ch.eff.type === 'text') {
        hasBaseline = true;
        maxAsc = Math.max(maxAsc, ch.ascent + (m.top || 0) * u);
        maxDesc = Math.max(maxDesc, ch.descent + (m.bottom || 0) * u);
      } else {
        contentH = Math.max(contentH, ((m.top || 0) + (m.bottom || 0)) * u + ch.slotH);
      }
    }
    contentW += gapPx;
    if (hasBaseline) {
      contentH = Math.max(contentH, maxAsc + maxDesc);
      nc.ascent = maxAsc;
      nc.descent = maxDesc;
    }
  } else {
    for (const ch of active) {
      const m = ch.eff.margin || {};
      contentH += ((m.top || 0) + (m.bottom || 0)) * u + ch.slotH;
      contentW = Math.max(contentW, ((m.left || 0) + (m.right || 0)) * u + ch.slotW);
    }
    contentH += gapPx;
  }

  let slotW = contentW + padL + padR;
  let slotH = contentH + padT + padB;

  if (eff.sizing?.widthMode === 'fixed') {
    slotW = Math.max(0, (eff.sizing.fixedWidth ?? 0) * u);
  }
  if (eff.sizing?.heightMode === 'fixed') {
    slotH = Math.max(0, (eff.sizing.fixedHeight ?? 0) * u);
  }

  nc.slotW = Math.max(0, slotW);
  nc.slotH = Math.max(0, slotH);
}

/** Pass 1A: 自底向上内在尺寸测量 */
function measureIntrinsic(nc, ctx, u, canvasWidth, leftInsetPx = 0, warnings = null) {
  const eff = nc.eff;
  const selfLeft = (eff.margin?.left || 0) * u;
  const selfPadL = eff.type === 'box' ? (eff.padding?.left || 0) * u : 0;
  const childBaseInset = leftInsetPx + selfLeft + selfPadL;

  if (eff.type === 'group' || eff.type === 'box') {
    const isRow = eff.direction === 'row';
    const gapPx = (eff.gap || 0) * u;
    let runningRowX = 0;
    for (const ch of nc.children) {
      const chInset = isRow ? childBaseInset + runningRowX : childBaseInset;
      measureIntrinsic(ch, ctx, u, canvasWidth, chInset, warnings);
      if (isRow && !ch.collapsed) {
        const cm = ch.eff.margin || {};
        runningRowX += ((cm.left || 0) + (cm.right || 0)) * u + ch.slotW + gapPx;
      }
    }
    recomputeContainerSize(nc, u);
    return;
  }

  if (nc.collapsed) {
    nc.slotW = 0;
    nc.slotH = 0;
    return;
  }

  if (eff.type === 'text') {
    const m = measureTextMetrics(ctx, eff, nc.resolvedText, u, canvasWidth, null, leftInsetPx + selfLeft, warnings);
    nc.slotW = m.slotW;
    nc.slotH = m.slotH;
    nc.ascent = m.ascent;
    nc.descent = m.descent;
    nc.baselineOffset = m.baselineOffset;
    nc.lines = m.lines;
    return;
  }

  if (eff.type === 'line') {
    const thick = Math.max(0, (eff.thickness ?? 4) * u);
    if (eff.orientation === 'horizontal') {
      nc.slotW = eff.sizing?.widthMode === 'fixed' ? Math.max(0, (eff.sizing.fixedWidth ?? 0) * u) : 100 * u;
      nc.slotH = thick;
    } else {
      nc.slotW = thick;
      nc.slotH = eff.sizing?.heightMode === 'fixed' ? Math.max(0, (eff.sizing.fixedHeight ?? 0) * u) : 24 * u;
    }
    return;
  }

  if (eff.type === 'image') {
    const img = nc.resolvedImage;
    const sc = eff.scale ?? 1;
    if (!img) {
      nc.slotW = 0;
      nc.slotH = 0;
      nc.collapsed = true;
      return;
    }
    if (img.isBuiltin) {
      const s = (eff.maxW || 31) * u * sc;
      nc.slotW = s;
      nc.slotH = s;
      return;
    }
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    if (eff.fitMode === 'fixedHeight') {
      const dh = (eff.sizing?.fixedHeight || eff.maxH || 40) * u * sc;
      nc.slotH = dh;
      nc.slotW = (iw / ih) * dh;
    } else if (eff.fitMode === 'matchTargetWidth') {
      const dw = (eff.sizing?.fallbackWidth || 138) * u * (eff.sizing?.matchScale ?? 1) * sc;
      nc.slotW = dw;
      nc.slotH = (ih / iw) * dw;
    } else {
      const maxW = (eff.maxW || 300) * u * sc;
      const maxH = (eff.maxH || 180) * u * sc;
      const ratio = Math.min(maxW / iw, maxH / ih);
      nc.slotW = iw * ratio;
      nc.slotH = ih * ratio;
    }
  }
}

/** Pass 1B: 依赖求解 (matchTarget DAG 拓扑排序 + stretch + fill) */
function resolveDependentSizes(tree, ctx, u, canvasWidth, warnings) {
  const { rootCtxs, byId, allCtxs } = tree;

  // 1. 构建 matchTarget 依赖图并拓扑排序
  const deps = [];
  const depMap = new Map();
  for (const nc of allCtxs) {
    const s = nc.eff.sizing || {};
    const needsMatch =
      s.widthMode === 'matchTarget' ||
      s.heightMode === 'matchTarget' ||
      (nc.eff.type === 'image' && nc.eff.fitMode === 'matchTargetWidth');
    if (needsMatch && s.matchTargetId) {
      deps.push(nc);
      depMap.set(nc.eff.id, s.matchTargetId);
    }
  }

  // Kahn / DFS 环路检测
  const visited = new Set();
  const visiting = new Set();
  const sorted = [];

  function dfs(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      warnings.push(`检测到尺寸匹配循环依赖 (${id})，已自动断开并回退兜底尺寸`);
      return;
    }
    visiting.add(id);
    const targetId = depMap.get(id);
    if (targetId && depMap.has(targetId)) {
      dfs(targetId);
    }
    visiting.delete(id);
    visited.add(id);
    const node = byId.get(id);
    if (node) sorted.push(node);
  }

  for (const nc of deps) dfs(nc.eff.id);

  for (const nc of sorted) {
    if (nc.collapsed) continue;
    const s = nc.eff.sizing || {};
    const target = byId.get(s.matchTargetId);
    const matchScale = s.matchScale ?? 1;
    let changed = false;

    if (nc.eff.type === 'image' && nc.eff.fitMode === 'matchTargetWidth' && nc.resolvedImage && !nc.resolvedImage.isBuiltin) {
      const targetW = target && !target.collapsed && target.slotW > 0
        ? target.slotW
        : (s.fallbackWidth || 138) * u;
      const sc = nc.eff.scale ?? 1;
      const iw = nc.resolvedImage.naturalWidth || nc.resolvedImage.width || 1;
      const ih = nc.resolvedImage.naturalHeight || nc.resolvedImage.height || 1;
      nc.slotW = targetW * matchScale * sc;
      nc.slotH = (ih / iw) * nc.slotW;
      changed = true;
    } else {
      if (s.widthMode === 'matchTarget') {
        const tw = target && !target.collapsed && target.slotW > 0 ? target.slotW : (s.fallbackWidth || 0) * u;
        nc.slotW = tw * matchScale;
        changed = true;
      }
      if (s.heightMode === 'matchTarget') {
        const th = target && !target.collapsed && target.slotH > 0 ? target.slotH : (s.fallbackHeight || 0) * u;
        nc.slotH = th * matchScale;
        changed = true;
      }
    }

    if (changed) {
      let p = nc.parent;
      while (p) {
        recomputeContainerSize(p, u);
        p = p.parent;
      }
    }
  }

  // 2. 自顶向下求解 fill 与 stretch
  function applyStretchAndFill(nc) {
    if (nc.collapsed) return;
    const eff = nc.eff;
    if (eff.type !== 'group' && eff.type !== 'box') return;

    const isBox = eff.type === 'box';
    const padL = isBox ? (eff.padding?.left || 0) * u : 0;
    const padR = isBox ? (eff.padding?.right || 0) * u : 0;
    const padT = isBox ? (eff.padding?.top || 0) * u : 0;
    const padB = isBox ? (eff.padding?.bottom || 0) * u : 0;
    const contentW = Math.max(0, nc.slotW - padL - padR);
    const contentH = Math.max(0, nc.slotH - padT - padB);
    const isRow = eff.direction === 'row' || eff.direction === 'row-reverse';

    let needRecompute = false;
    for (const ch of nc.children) {
      if (ch.collapsed) continue;
      const m = ch.eff.margin || {};
      const cs = ch.eff.sizing || {};

      if (ch.eff.type === 'text' && ch.eff.multiline && cs.widthMode === 'fill') {
        const availW = Math.max(20, contentW - ((m.left || 0) + (m.right || 0)) * u);
        const measured = measureTextMetrics(ctx, ch.eff, ch.resolvedText, u, canvasWidth, availW);
        ch.slotW = availW;
        ch.slotH = measured.slotH;
        ch.ascent = measured.ascent;
        ch.descent = measured.descent;
        ch.lines = measured.lines;
        needRecompute = true;
      } else if (ch.eff.type === 'line') {
        if (ch.eff.orientation === 'vertical' && (cs.heightMode === 'stretch' || (isRow && eff.alignItems === 'stretch'))) {
          const trimStart = (ch.eff.startTrim || 0) * u;
          const trimEnd = (ch.eff.endTrim || 0) * u;
          ch.slotH = Math.max(4 * u, contentH - ((m.top || 0) + (m.bottom || 0)) * u - trimStart - trimEnd);
        } else if (ch.eff.orientation === 'horizontal' && (cs.widthMode === 'stretch' || cs.widthMode === 'fill' || (!isRow && eff.alignItems === 'stretch'))) {
          const trimStart = (ch.eff.startTrim || 0) * u;
          const trimEnd = (ch.eff.endTrim || 0) * u;
          ch.slotW = Math.max(4 * u, contentW - ((m.left || 0) + (m.right || 0)) * u - trimStart - trimEnd);
        }
      } else {
        if (cs.widthMode === 'fill' || (!isRow && (cs.widthMode === 'stretch' || eff.alignItems === 'stretch'))) {
          ch.slotW = Math.max(0, contentW - ((m.left || 0) + (m.right || 0)) * u);
        }
        if (isRow && (cs.heightMode === 'stretch' || eff.alignItems === 'stretch')) {
          ch.slotH = Math.max(0, contentH - ((m.top || 0) + (m.bottom || 0)) * u);
        }
      }

      applyStretchAndFill(ch);
    }

    if (needRecompute) {
      recomputeContainerSize(nc, u);
      let p = nc.parent;
      while (p) {
        recomputeContainerSize(p, u);
        p = p.parent;
      }
    }
  }

  for (const r of rootCtxs) {
    applyStretchAndFill(r);
  }
}

/** Pass 2: 坐标分配与绘制 */
function computeAnchorPosition(nc, canvasW, canvasH, u) {
  const point = nc.eff.anchor?.point || 'bottom-left';
  const m = nc.eff.margin || {};
  const ml = (m.left || 0) * u;
  const mr = (m.right || 0) * u;
  const mt = (m.top || 0) * u;
  const mb = (m.bottom || 0) * u;

  let x = ml;
  let y = mt;
  if (point === 'bottom-left') {
    x = ml;
    y = canvasH - mb - nc.slotH;
  } else if (point === 'bottom-right') {
    x = canvasW - mr - nc.slotW;
    y = canvasH - mb - nc.slotH;
  } else if (point === 'bottom-center') {
    x = (canvasW - nc.slotW) / 2 + ml - mr;
    y = canvasH - mb - nc.slotH;
  } else if (point === 'top-left') {
    x = ml;
    y = mt;
  } else if (point === 'top-right') {
    x = canvasW - mr - nc.slotW;
    y = mt;
  } else if (point === 'top-center') {
    x = (canvasW - nc.slotW) / 2 + ml - mr;
    y = mt;
  } else if (point === 'center') {
    x = (canvasW - nc.slotW) / 2 + ml - mr;
    y = (canvasH - nc.slotH) / 2 + mt - mb;
  }
  return { x, y };
}

function layoutChildren(nc, u) {
  const eff = nc.eff;
  if (eff.type !== 'group' && eff.type !== 'box') return;

  const isBox = eff.type === 'box';
  const padT = isBox ? (eff.padding?.top || 0) * u : 0;
  const padR = isBox ? (eff.padding?.right || 0) * u : 0;
  const padB = isBox ? (eff.padding?.bottom || 0) * u : 0;
  const padL = isBox ? (eff.padding?.left || 0) * u : 0;

  const contentX = nc.slotBox.x + padL;
  const contentY = nc.slotBox.y + padT;
  const contentW = Math.max(0, nc.slotW - padL - padR);
  const contentH = Math.max(0, nc.slotH - padT - padB);
  const gap = (eff.gap || 0) * u;
  const align = eff.alignItems || 'left';
  const dir = eff.direction || 'column-up';

  const active = nc.children.filter((c) => !c.collapsed);
  if (active.length === 0) return;

  if (dir === 'column-up') {
    let curY = contentY + contentH;
    for (let i = 0; i < active.length; i++) {
      const ch = active[i];
      const m = ch.eff.margin || {};
      const cy = curY - (m.bottom || 0) * u - ch.slotH;
      let cx = contentX + (m.left || 0) * u;
      if (align === 'center') cx = contentX + (contentW - ch.slotW) / 2 + ((m.left || 0) - (m.right || 0)) * u;
      else if (align === 'right') cx = contentX + contentW - (m.right || 0) * u - ch.slotW;
      ch.slotBox = { x: cx, y: cy, w: ch.slotW, h: ch.slotH };
      curY = cy - (m.top || 0) * u - gap;
      layoutChildren(ch, u);
    }
  } else if (dir === 'column-down') {
    let curY = contentY;
    for (let i = 0; i < active.length; i++) {
      const ch = active[i];
      const m = ch.eff.margin || {};
      const cy = curY + (m.top || 0) * u;
      let cx = contentX + (m.left || 0) * u;
      if (align === 'center') cx = contentX + (contentW - ch.slotW) / 2 + ((m.left || 0) - (m.right || 0)) * u;
      else if (align === 'right') cx = contentX + contentW - (m.right || 0) * u - ch.slotW;
      ch.slotBox = { x: cx, y: cy, w: ch.slotW, h: ch.slotH };
      curY = cy + ch.slotH + (m.bottom || 0) * u + gap;
      layoutChildren(ch, u);
    }
  } else if (dir === 'row' || dir === 'row-reverse') {
    const isRev = dir === 'row-reverse';
    let curX = isRev ? contentX + contentW : contentX;
    let sharedBaselineY = contentY + contentH / 2;
    if (align === 'baseline') {
      const maxAsc = nc.ascent || 0;
      sharedBaselineY = contentY + maxAsc;
    }

    for (let i = 0; i < active.length; i++) {
      const ch = active[i];
      const m = ch.eff.margin || {};
      const cx = isRev
        ? curX - (m.right || 0) * u - ch.slotW
        : curX + (m.left || 0) * u;

      let cy = contentY + (m.top || 0) * u;
      if (align === 'center') {
        cy = contentY + (contentH - ch.slotH) / 2 + ((m.top || 0) - (m.bottom || 0)) * u;
      } else if (align === 'bottom') {
        cy = contentY + contentH - (m.bottom || 0) * u - ch.slotH;
      } else if (align === 'baseline') {
        if (ch.eff.type === 'text') {
          cy = sharedBaselineY - ch.ascent;
        } else {
          cy = contentY + contentH - (m.bottom || 0) * u - ch.slotH;
        }
      }

      if (ch.eff.type === 'line' && ch.eff.orientation === 'vertical' && (ch.eff.startTrim || 0) !== 0) {
        cy += (ch.eff.startTrim || 0) * u;
      }

      ch.slotBox = { x: cx, y: cy, w: ch.slotW, h: ch.slotH };
      curX = isRev
        ? cx - (m.left || 0) * u - gap
        : cx + ch.slotW + (m.right || 0) * u + gap;
      layoutChildren(ch, u);
    }
  }
}

function applyShadow(ctx, shadow, u, opacityFactor = 1) {
  if (!shadow || !shadow.enabled) return;
  ctx.shadowColor = hexToRgba(shadow.color || '#000000', (shadow.alpha ?? 0.35) * opacityFactor);
  ctx.shadowBlur = (shadow.blur || 0) * u;
  ctx.shadowOffsetX = (shadow.offsetX || 0) * u;
  ctx.shadowOffsetY = (shadow.offsetY || 0) * u;
}

function applyNodePaintState(ctx, alpha, brightness) {
  ctx.globalAlpha = alpha;
  if (Math.abs(brightness - 1) > 0.001 && 'filter' in ctx) {
    ctx.filter = `brightness(${brightness})`;
  }
}

function paintNode(ctx, nc, u, hitList, parentAlpha = 1, parentBrightness = 1) {
  if (nc.collapsed) return;
  const eff = nc.eff;
  const x = nc.slotBox.x + (eff.nudgeX || 0) * u;
  const y = nc.slotBox.y + (eff.nudgeY || 0) * u;
  const w = nc.slotBox.w;
  const h = nc.slotBox.h;
  nc.drawBox = { x, y, w, h };

  const nodeAlpha = clamp(parentAlpha * (eff.opacity ?? 1), 0, 1);
  const nodeBrightness = clamp(parentBrightness * (eff.brightness ?? 1), 0.1, 3);
  const isLeaf = eff.type !== 'group' && eff.type !== 'box';

  hitList.push({
    nodeId: eff.id,
    name: eff.name,
    type: eff.type,
    slotBox: { ...nc.slotBox },
    drawBox: { ...nc.drawBox },
    depth: nc.depth,
    isLeaf,
  });

  if (eff.type === 'group') {
    for (const ch of nc.children) {
      paintNode(ctx, ch, u, hitList, nodeAlpha, nodeBrightness);
    }
    return;
  }

  if (eff.type === 'box') {
    const r = Math.min((eff.radius || 0) * u, w / 2, h / 2);

    // ① save -> 外阴影 + 圆角底色填充 -> restore
    if (eff.fill && eff.fill.type !== 'none') {
      ctx.save();
      applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
      applyShadow(ctx, eff.shadow, u, 1);
      roundRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = buildFillStyle(ctx, eff.fill, x, y, w, h);
      ctx.fill();
      ctx.restore();
    }

    // ② save -> 圆角 clip -> pattern(guilloche) -> restore
    if (eff.pattern && eff.pattern.type === 'guilloche' && eff.pattern.intensity > 0) {
      ctx.save();
      applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
      roundRectPath(ctx, x, y, w, h, r);
      ctx.clip();
      drawGuillochePattern(ctx, x, y, w, h, u, eff.pattern);
      ctx.restore();
    }

    // ③ save -> 圆角边框描边 -> restore
    if (eff.border && eff.border.enabled && eff.border.width > 0) {
      ctx.save();
      applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
      roundRectPath(ctx, x, y, w, h, r);
      ctx.lineWidth = eff.border.width * u;
      ctx.strokeStyle = hexToRgba(eff.border.color || '#ffffff', eff.border.alpha ?? 0.62);
      ctx.stroke();
      ctx.restore();
    }

    // ④ 递归绘制 children（若显式开启 clipChildren，如固定宽度信息卡，则按圆角裁剪防单行溢框）
    if (eff.clipChildren) {
      ctx.save();
      roundRectPath(ctx, x, y, w, h, r);
      ctx.clip();
      for (const ch of nc.children) {
        paintNode(ctx, ch, u, hitList, nodeAlpha, nodeBrightness);
      }
      ctx.restore();
    } else {
      for (const ch of nc.children) {
        paintNode(ctx, ch, u, hitList, nodeAlpha, nodeBrightness);
      }
    }
    return;
  }

  if (eff.type === 'line') {
    ctx.save();
    applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
    applyShadow(ctx, eff.shadow, u, 1);
    const fillStyle = buildFillStyle(ctx, eff.fill, x, y, w, h);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      if ((eff.radius || 0) > 0) {
        roundRectPath(ctx, x, y, w, h, eff.radius * u);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, w, h);
      }
    }
    ctx.restore();
    return;
  }

  if (eff.type === 'image') {
    const img = nc.resolvedImage;
    if (!img) return;
    ctx.save();
    applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
    applyShadow(ctx, eff.shadow, u, 1);
    if (img.isBuiltin) {
      if (img.name === 'shield-check') {
        const tint = hexToRgba(eff.tintColor || '#ffffff', eff.tintAlpha ?? 1);
        drawShieldIcon(ctx, x + w * 0.44, y + h / 2, w, tint);
      }
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.restore();
    return;
  }

  if (eff.type === 'text') {
    const text = nc.resolvedText;
    if (!text) return;
    const fontSize = (eff.fontSize || 32) * u;
    const tracking = (eff.tracking || 0) * u;
    const scaleX = eff.scaleX ?? 1;
    const scaleY = eff.scaleY ?? 1;

    ctx.save();
    applyNodePaintState(ctx, nodeAlpha, nodeBrightness);
    ctx.font = getFontString(eff, fontSize);
    ctx.textBaseline = 'alphabetic';
    applyShadow(ctx, eff.shadow, u, 1);

    const fillStyle = buildFillStyle(ctx, eff.fill, x, y, w, h);
    ctx.fillStyle = fillStyle || '#ffffff';

    if (eff.multiline) {
      const lineStep = (eff.lineStep || eff.fontSize * 1.3) * u;
      let baselineY = y + nc.ascent;
      for (const ln of nc.lines) {
        if (eff.stroke && eff.stroke.enabled) {
          ctx.save();
          ctx.lineJoin = eff.stroke.join || 'round';
          ctx.lineWidth = (eff.stroke.width || 2) * u;
          ctx.strokeStyle = hexToRgba(eff.stroke.color || '#ffffff', eff.stroke.alpha ?? 1);
          drawTrackedText(ctx, ln, x, baselineY, { tracking, scaleX, scaleY, stroke: true });
          ctx.restore();
        }
        drawTrackedText(ctx, ln, x, baselineY, { tracking, scaleX, scaleY, fill: eff.fill, ascent: nc.ascent, descent: nc.descent });
        baselineY += lineStep;
      }
      ctx.restore();
      return;
    }

    // 单行槽位对齐
    const contentW = eff.sizing?.widthMode === 'monospaceGrid'
      ? measureMonospaceCode(ctx, text, fontSize, tracking, scaleX, eff.monoCellRatio ?? 0.62)
      : eff.specialFormat === 'dotDate'
        ? measureDotDate(ctx, text, fontSize, { tracking, scaleX, dotStyle: eff.dateDotStyle || 'square', dotSizeRatio: eff.dotSizeRatio ?? 0.135 })
        : measureTrackedText(ctx, text, tracking, scaleX);

    let drawX = x;
    if (eff.slotAlign === 'center') drawX = x + (w - contentW) / 2;
    else if (eff.slotAlign === 'right') drawX = x + w - contentW;

    let baselineY = y + nc.ascent;
    if (eff.opticalVerticalCenter) {
      baselineY = y + h / 2 + (nc.ascent - nc.descent) / 2;
    }

    // 渐变 fill 需要对当前文字垂直范围做局部对齐（如时间胶囊蓝黑渐变）
    if (eff.fill && eff.fill.type === 'linearGradient') {
      ctx.fillStyle = buildFillStyle(ctx, eff.fill, drawX, baselineY - nc.ascent, contentW, Math.max(1, nc.ascent + nc.descent));
    }

    // 双遍描边：先整行 strokeText，再整行 fillText
    if (eff.stroke && eff.stroke.enabled) {
      ctx.save();
      ctx.lineJoin = eff.stroke.join || 'round';
      ctx.lineWidth = (eff.stroke.width || 2) * u;
      ctx.strokeStyle = hexToRgba(eff.stroke.color || '#ffffff', eff.stroke.alpha ?? 1);
      if (eff.sizing?.widthMode === 'monospaceGrid') {
        drawMonospaceCode(ctx, text, drawX, baselineY, fontSize, { tracking, scaleX, scaleY, ratio: eff.monoCellRatio ?? 0.62, stroke: true });
      } else {
        drawTrackedText(ctx, text, drawX, baselineY, { tracking, scaleX, scaleY, stroke: true });
      }
      ctx.restore();
    }

    if (eff.sizing?.widthMode === 'monospaceGrid') {
      drawMonospaceCode(ctx, text, drawX, baselineY, fontSize, { tracking, scaleX, scaleY, ratio: eff.monoCellRatio ?? 0.62, fill: eff.fill, ascent: nc.ascent, descent: nc.descent });
    } else if (eff.specialFormat === 'dotDate') {
      drawDotDate(ctx, text, drawX, baselineY, fontSize, {
        tracking,
        scaleX,
        scaleY,
        dotStyle: eff.dateDotStyle || 'square',
        dotSizeRatio: eff.dotSizeRatio ?? 0.135,
        fill: eff.fill,
        ascent: nc.ascent,
        descent: nc.descent,
      });
    } else {
      drawTrackedText(ctx, text, drawX, baselineY, { tracking, scaleX, scaleY, fill: eff.fill, ascent: nc.ascent, descent: nc.descent });
    }

    ctx.restore();
  }
}

/**
 * 渲染 V2 场景树
 * @returns {{ hitList: Array, warnings: Array, u: number }}
 */
export function renderSceneGraph(ctx, width, height, templateV2, runtimeState = {}, options = {}) {
  const safeW = Math.max(1, Number(width) || 1);
  const safeH = Math.max(1, Number(height) || 1);
  const rtScale = Number.isFinite(Number(runtimeState.scale)) && Number(runtimeState.scale) > 0 ? Number(runtimeState.scale) : 1;
  const gScale = Number.isFinite(Number(templateV2?.globalScale)) && Number(templateV2.globalScale) > 0 ? Number(templateV2.globalScale) : 1;
  const u = (Math.min(safeW, safeH) / 1000) * rtScale * gScale;
  const warnings = [];
  const hitList = [];

  if (!templateV2 || !Array.isArray(templateV2.roots)) {
    return { hitList, warnings, u };
  }

  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Stage 0: 预处理
  const tree = buildNodeCtxTree(templateV2.roots, templateV2, runtimeState, options);

  // Pass 1A: 内在尺寸测量
  for (const r of tree.rootCtxs) {
    const isLeftAnchor = !r.eff.anchor?.point || r.eff.anchor.point.includes('left');
    measureIntrinsic(r, ctx, u, safeW, isLeftAnchor ? 0 : 0, warnings);
  }

  // Pass 1B: DAG 拓扑求解与 stretch/fill
  resolveDependentSizes(tree, ctx, u, safeW, warnings);

  // Pass 2: 坐标分配与绘制
  for (const r of tree.rootCtxs) {
    if (r.collapsed) continue;
    const pos = computeAnchorPosition(r, safeW, safeH, u);
    r.slotBox = { x: pos.x, y: pos.y, w: r.slotW, h: r.slotH };
    layoutChildren(r, u);
    paintNode(ctx, r, u, hitList, 1);
  }

  ctx.restore();
  return { hitList, warnings, u };
}
