/** 计算字符串视觉全角字数（中文/全角计1，英文/数字/半角计0.5，换行符不计） */
export function getVisualCharUnits(str) {
  let units = 0;
  for (const ch of String(str || '')) {
    if (ch === '\n' || ch === '\r') continue;
    units += ch.charCodeAt(0) <= 0x7f ? 0.5 : 1;
  }
  return units;
}

/** 按视觉全角字数上限安全截断（保留换行符） */
export function sliceByVisualUnits(str, maxUnits) {
  let units = 0;
  let out = '';
  for (const ch of String(str || '')) {
    if (ch === '\n' || ch === '\r') {
      out += ch;
      continue;
    }
    const cost = ch.charCodeAt(0) <= 0x7f ? 0.5 : 1;
    if (units + cost > maxUnits + 1e-6) break;
    units += cost;
    out += ch;
  }
  return out;
}

/**
 * 声明式水印模板库与高分辨率 Canvas 渲染引擎
 * 扩展新模板只需在 TEMPLATES 数组中新增一项配置与 render 函数即可
 */
import { getUnlockedVaultRawTemplates } from './vault.js';

const FONT_SANS =
  '"MiSans", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';
const FONT_DATE_MAP = {
  inter: `"Inter", "PingFang SC", ${FONT_SANS}`,
  noto: `"Noto Sans", "PingFang SC", ${FONT_SANS}`,
  roboto: `"Roboto", ${FONT_SANS}`,
  misans: FONT_SANS,
  system: '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
};
const FONT_TAG =
  '"WaterCamTag", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const FONT_NUM =
  '"WaterCamNum", "DIN Condensed", "Oswald", "Bahnschrift Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
const FONT_MONO =
  '"Roboto Mono", "JetBrains Mono", "SF Mono", "Consolas", "Menlo", monospace';

/** 工具：绘制圆角矩形路径 */
function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 工具：按最大宽度自动换行（兼容中英文混合，支持字间距与横向缩放） */
function wrapText(ctx, text, maxWidth, tracking = 0, scaleX = 1) {
  if (!text) return [];
  const lines = [];
  let current = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const next = current + ch;
    if (measureTrackedText(ctx, next, tracking, scaleX) > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** 工具：测量带字间距与横向缩放的文本宽度 */
function measureTrackedText(ctx, text, tracking = 0, scaleX = 1) {
  if (!text) return 0;
  if (!tracking) return ctx.measureText(text).width * scaleX;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += tracking;
  }
  return total * scaleX;
}

/** 工具：绘制带字间距与横向缩放的文本（支持 left / right / center 对齐及描边） */
function drawTrackedText(ctx, text, x, y, { tracking = 0, scaleX = 1, align = 'left', stroke = false } = {}) {
  if (!text) return 0;
  const totalUnscaled = tracking
    ? [...text].reduce((acc, ch, i, arr) => acc + ctx.measureText(ch).width + (i < arr.length - 1 ? tracking : 0), 0)
    : ctx.measureText(text).width;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, 1);
  ctx.textAlign = 'left';

  let startX = 0;
  if (align === 'right') startX = -totalUnscaled;
  else if (align === 'center') startX = -totalUnscaled / 2;

  if (!tracking) {
    if (stroke) ctx.strokeText(text, startX, 0);
    else ctx.fillText(text, startX, 0);
  } else {
    let dx = startX;
    const chars = [...text];
    for (let i = 0; i < chars.length; i++) {
      if (stroke) ctx.strokeText(chars[i], dx, 0);
      else ctx.fillText(chars[i], dx, 0);
      dx += ctx.measureText(chars[i]).width + tracking;
    }
  }
  ctx.restore();
  return totalUnscaled * scaleX;
}

/** 工具：计算等宽防伪码的固定单元格宽度（确保 1/i/j 与 W/M/0 等字符占宽完全一致） */
function getMonospaceCellWidth(ctx, fontSize) {
  return Math.max(ctx.measureText('W').width, ctx.measureText('0').width, fontSize * 0.62);
}

/** 工具：测量等宽防伪码总宽度 */
function measureMonospaceCode(ctx, code, fontSize, tracking = 0, scaleX = 1) {
  if (!code) return 0;
  const chars = [...code];
  const cellW = getMonospaceCellWidth(ctx, fontSize);
  const totalUnscaled = chars.length * cellW + Math.max(0, chars.length - 1) * tracking;
  return totalUnscaled * scaleX;
}

/** 工具：按固定步进栅格绘制等宽防伪码（每个字符在等宽格内居中） */
function drawMonospaceCode(ctx, code, x, y, fontSize, { tracking = 0, scaleX = 1, align = 'left' } = {}) {
  if (!code) return 0;
  const chars = [...code];
  const cellW = getMonospaceCellWidth(ctx, fontSize);
  const totalUnscaled = chars.length * cellW + Math.max(0, chars.length - 1) * tracking;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, 1);
  ctx.textAlign = 'left';

  let startX = 0;
  if (align === 'right') startX = -totalUnscaled;
  else if (align === 'center') startX = -totalUnscaled / 2;

  let dx = startX;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const charW = ctx.measureText(ch).width;
    ctx.fillText(ch, dx + (cellW - charW) / 2, 0);
    dx += cellW + tracking;
  }

  ctx.restore();
  return totalUnscaled * scaleX;
}

/**
 * 绘制点分日期（支持方点 square / 原字体圆点 round），默认全部使用方点
 */
function drawDotDate(ctx, dateStr, x, y, fontSize, { tracking = 0, scaleX = 1, dotStyle = 'square' } = {}) {
  if (!dateStr) return 0;
  if (dotStyle === 'round' || !dateStr.includes('.')) {
    return drawTrackedText(ctx, dateStr, x, y, { tracking, scaleX });
  }
  const parts = dateStr.split('.');
  const dotSize = Math.max(2, fontSize * 0.135);
  const dotAdvance = Math.max(dotSize * 1.95, ctx.measureText('.').width * scaleX) + tracking * scaleX;
  let curX = x;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]) {
      curX += drawTrackedText(ctx, parts[i], curX, y, { tracking, scaleX });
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

/** 默认模板精校参数（与经典打卡风 1:1 保持一致） */
export const DEFAULT_CALIBRATION = {
  // 全局边距
  padX: 19.5,
  padBottom: 25,
  // 品牌 Logo
  logoMaxW: 385,
  logoMaxH: 190,
  logoOffsetX: 2,
  logoOffsetY: 0,
  capsuleGap: 31,
  // 时间胶囊与标签
  capsuleOffsetX: 0,
  capsuleOffsetY: 0,
  capsuleH: 79.5,
  capsuleRadius: 13,
  capsulePadLeft: 10,
  capsulePadRight: 15,
  capsuleBorderAlpha: 0.62,
  gapTagTime: 19,
  tagBoxOffsetX: 0,
  tagBoxOffsetY: 0,
  tagFontSize: 40.5,
  tagScaleX: 1,
  tagTracking: 0,
  tagPadX: 7.5,
  tagBoxH: 61.5,
  tagTextOffsetX: 0,
  tagTextOffsetY: 0,
  timeOffsetX: 0,
  timeOffsetY: 0,
  timeFontSize: 55.5,
  timeScaleX: 0.96,
  timeTracking: 2.0,
  // 地址、日期与黄条
  addrOffsetX: 0,
  addrOffsetY: 0,
  barOffsetY: 0,
  barGap: 23.5,
  barWidth: 7,
  textStartXOffset: 31,
  locFontSize: 40.5,
  locScaleX: 0.95,
  locTracking: 0,
  locLineStep: 51,
  dateFont: 'inter',
  dateDotStyle: 'square',
  dateFontSize: 40.5,
  dateScaleX: 0.95,
  dateTracking: 0,
  weekdayGap: 10,
  weekdayScaleX: 0.95,
  weekdayTracking: 0,
  dateLineStep: 65,
  // 底部验证条
  verifyOffsetX: 0,
  verifyOffsetY: 0,
  verifyGap: 56,
  verifyFontSize: 30.5,
  verifyScaleX: 0.95,
  verifyTracking: 0,
  verifyPipeGapLeft: 8,
  verifyPipeGapRight: 8,
  verifyRightScaleX: 0.95,
  verifyRightTracking: 0,
  verifyRightOffsetX: 0,
  verifyIconSize: 31,
  verifyIconGap: 7,
  // 右下角角标（第1层Logo/文字 · 第2层相机/徽章 · 第3层防伪编号）
  cornerRightPad: 15,
  cornerBottomPad: 12.5,
  cornerCodeSize: 13,
  cornerCodeScaleX: 1,
  cornerCodeTracking: 0,
  cornerCodeGap: 7,
  cornerRow3Opacity: 1,
  cornerSubSize: 23,
  cornerSubScaleX: 1,
  cornerSubTracking: 0,
  cornerSubOffsetX: 0,
  cornerSubOffsetY: 0,
  cornerBadgeSize: 18.8,
  cornerBadgeScaleX: 0.84,
  cornerBadgeTracking: 0,
  cornerBadgeH: 26,
  cornerBadgePadX: 3.5,
  cornerBadgeRadius: 2,
  cornerBadgeOffsetX: 0,
  cornerBadgeOffsetY: 0,
  cornerSubBadgeGap: 5,
  cornerRow2Gap: 7,
  cornerRow2Opacity: 1,
  cornerTitleSize: 27,
  cornerTitleScaleX: 1,
  cornerTitleTracking: 0,
  cornerRow1Opacity: 1,
  cornerLogoOffsetX: 0,
  cornerLogoOffsetY: 4,
};

/** 工具：绘制钞票/证件级椭圆扭索防伪底纹（左同心椭圆弧 → 中淡紫旋转椭圆花结 → 右天蓝交叉弧网） */
function drawGuillochePattern(ctx, x, y, w, h, u, intensity = 0.72) {
  if (intensity <= 0) return;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 12 * u);
  ctx.clip();

  // 1. 内部虹彩/蓝紫半透明底光（保持左侧通透不发糊）
  const sheen = ctx.createLinearGradient(x, y, x + w, y);
  sheen.addColorStop(0, `rgba(240, 246, 255, ${0.24 * intensity})`);
  sheen.addColorStop(0.32, `rgba(236, 230, 244, ${0.28 * intensity})`);
  sheen.addColorStop(0.55, `rgba(220, 206, 232, ${0.30 * intensity})`);
  sheen.addColorStop(0.78, `rgba(198, 224, 252, ${0.38 * intensity})`);
  sheen.addColorStop(1, `rgba(176, 214, 255, ${0.48 * intensity})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);

  // 2. 笔刷水平渐变（左蓝紫 → 中淡紫 → 右清透天蓝，保证左侧网纹同样清晰）
  const strokeGrad = ctx.createLinearGradient(x, y, x + w, y);
  strokeGrad.addColorStop(0, `rgba(116, 156, 220, ${0.58 * intensity})`);
  strokeGrad.addColorStop(0.42, `rgba(148, 138, 182, ${0.46 * intensity})`);
  strokeGrad.addColorStop(0.72, `rgba(104, 162, 232, ${0.60 * intensity})`);
  strokeGrad.addColorStop(1, `rgba(68, 142, 232, ${0.78 * intensity})`);

  ctx.lineWidth = Math.max(0.7, 0.9 * u);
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

  // 5. 全幅微弯竖向蓝线交叉弧网（从左到右均清晰可见）
  ctx.save();
  ctx.lineWidth = Math.max(0.75, 1.0 * u);
  const fullBlue = ctx.createLinearGradient(x, y, x + w, y);
  fullBlue.addColorStop(0, `rgba(98, 152, 224, ${0.52 * intensity})`);
  fullBlue.addColorStop(0.45, `rgba(116, 154, 218, ${0.38 * intensity})`);
  fullBlue.addColorStop(0.75, `rgba(88, 152, 232, ${0.58 * intensity})`);
  fullBlue.addColorStop(1, `rgba(68, 138, 230, ${0.78 * intensity})`);
  ctx.strokeStyle = fullBlue;

  const spacing = 5.4 * u;
  const startX = x - 8 * u;
  for (let gx = startX; gx <= x + w + 16 * u; gx += spacing) {
    // 主竖向微弯蓝弧（向右微凸）
    ctx.beginPath();
    ctx.moveTo(gx - 3 * u, y - 4 * u);
    ctx.quadraticCurveTo(gx + 8 * u, y + h * 0.5, gx - 2 * u, y + h + 4 * u);
    ctx.stroke();

    // 淡副竖向微弯弧（向左微凸，形成柔和菱形细网）
    ctx.beginPath();
    ctx.moveTo(gx + 2 * u, y - 4 * u);
    ctx.quadraticCurveTo(gx - 7 * u, y + h * 0.5, gx + 3 * u, y + h + 4 * u);
    ctx.stroke();
  }
  ctx.restore();

  // 6. 顶部玻璃感柔和白光高光带
  const topGlow = ctx.createLinearGradient(x, y, x, y + h * 0.42);
  topGlow.addColorStop(0, `rgba(255, 255, 255, ${0.38 * intensity})`);
  topGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(x, y, w, h * 0.42);

  ctx.restore();
}

/** 工具：绘制盾牌勾选图标（顶部带微弯弧度，底部圆润收尖） */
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

  // 盾牌轮廓：顶部中央小圆峰 + 两侧微弯下凹弧接到肩角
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

  // 内部对勾
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.22, cy + h * 0.03);
  ctx.lineTo(cx - w * 0.03, cy + h * 0.20);
  ctx.lineTo(cx + w * 0.27, cy - h * 0.13);
  ctx.stroke();
  ctx.restore();
}

/** 工具：计算中文星期 */
export function getWeekdayLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const names = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return names[d.getDay()];
}

/** 工具：安全随机整数 [0, max) */
function randomInt(max) {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

/** 工具：生成 14 位等宽防伪编码（全大写字母+数字，强制包含 1、I、J 并随机洗牌） */
export function generateRandomCode(len = 14) {
  const digits = '0123456789';
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const allChars = digits + upper;
  const required = ['1', 'I', 'J'];

  if (len <= 0) return '';

  const picked = [];
  for (const ch of required) {
    if (picked.length < len) picked.push(ch);
  }

  // 除强制的 '1' 外，额外保证至少 2~3 个数字，使数字分布更均衡
  const extraDigitsCount = Math.min(len - picked.length, 2 + randomInt(2));
  for (let k = 0; k < extraDigitsCount; k++) {
    picked.push(digits[randomInt(digits.length)]);
  }

  // 其余位从大写字母+数字池中随机抽取
  while (picked.length < len) {
    picked.push(allChars[randomInt(allChars.length)]);
  }

  // Fisher-Yates 洗牌打乱顺序
  for (let i = picked.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = picked[i];
    picked[i] = picked[j];
    picked[j] = tmp;
  }

  return picked.join('');
}

/** 格式化日期为 YYYY.MM.DD */
function formatDotDate(dateStr) {
  if (!dateStr) return '';
  return dateStr.replace(/-/g, '.');
}

/**
 * 模板列表定义
 */
function renderClassicCheckin(ctx, width, height, state) {
      const cal = { ...DEFAULT_CALIBRATION, ...(state.calibration || {}) };
      const baseUnit = (Math.min(width, height) / 1000) * (state.scale || 1);
      const u = baseUnit;
      const padX = cal.padX * u;
      const padBottom = cal.padBottom * u;

      ctx.save();
      ctx.textBaseline = 'alphabetic';

      // --- 1. 左下角主水印（自底向上排布，防止多行地址溢出） ---
      let cursorY = height - padBottom;

      // 1.1 底部验证条（独立 XY 偏移不影响上方区块）
      if (state.showVerify && state.verifyText.trim()) {
        const vFontSize = cal.verifyFontSize * u;
        const vScaleX = cal.verifyScaleX;
        const vTracking = cal.verifyTracking * u;
        const iconSize = cal.verifyIconSize * u;
        const vAlpha = Math.max(0.15, Math.min(1, state.verifyOpacity ?? 0.62));
        const vx = padX + (cal.verifyOffsetX || 0) * u;
        const vy = cursorY + (cal.verifyOffsetY || 0) * u;
        ctx.save();
        ctx.font = `400 ${vFontSize}px ${FONT_SANS}`;
        ctx.fillStyle = `rgba(255, 255, 255, ${vAlpha})`;
        ctx.shadowColor = `rgba(0, 0, 0, ${0.35 * vAlpha})`;
        ctx.shadowBlur = 5 * u;
        ctx.shadowOffsetY = 1 * u;

        const baselineY = vy - 2 * u;
        const iconCy = baselineY - vFontSize * 0.35;
        drawShieldIcon(ctx, vx + iconSize * 0.44, iconCy, iconSize, `rgba(255,255,255,${vAlpha})`);
        const rawVerify = state.verifyText.trim();
        const textStartX = vx + iconSize + cal.verifyIconGap * u;
        const pipeMatch = rawVerify.match(/^(.*?)\s*([|｜])\s*(.*)$/);
        if (pipeMatch) {
          const leftPart = pipeMatch[1].trim();
          const pipeChar = pipeMatch[2];
          const rightPart = pipeMatch[3].trim();
          let curX = textStartX;
          if (leftPart) {
            curX += drawTrackedText(ctx, leftPart, curX, baselineY, {
              tracking: vTracking,
              scaleX: vScaleX,
            });
          }
          curX += (cal.verifyPipeGapLeft ?? 8) * u;
          curX += drawTrackedText(ctx, pipeChar, curX, baselineY, {
            tracking: 0,
            scaleX: vScaleX,
          });
          curX += (cal.verifyPipeGapRight ?? 8) * u + (cal.verifyRightOffsetX ?? 0) * u;
          if (rightPart) {
            const rightScaleX = cal.verifyRightScaleX ?? vScaleX;
            const rightTracking = (cal.verifyRightTracking ?? cal.verifyTracking ?? 0) * u;
            drawTrackedText(ctx, rightPart, curX, baselineY, {
              tracking: rightTracking,
              scaleX: rightScaleX,
            });
          }
        } else {
          drawTrackedText(ctx, rawVerify, textStartX, baselineY, {
            tracking: vTracking,
            scaleX: vScaleX,
          });
        }
        ctx.restore();

        cursorY -= cal.verifyGap * u;
      }

      // 1.2 中间地址 + 日期星期 + 左侧黄色竖线（独立 XY 偏移不影响胶囊与 Logo）
      const locScaleX = cal.locScaleX;
      const locTracking = cal.locTracking * u;
      const locFontSize = cal.locFontSize * u;
      const dateScaleX = cal.dateScaleX;
      const dateTracking = cal.dateTracking * u;
      const dateFontSize = cal.dateFontSize * u;
      const textWeight = state.fontWeight || 500;
      const mainAlpha = Math.max(0.3, Math.min(1, state.mainOpacity ?? 0.96));
      const locLineStep = cal.locLineStep * u;
      const dateLineStep = cal.dateLineStep * u;
      const addrBaseX = padX + (cal.addrOffsetX || 0) * u;
      const textStartX = addrBaseX + cal.textStartXOffset * u;
      const maxLocWidth = Math.min(
        width - textStartX - 60 * u,
        19.2 * locFontSize * locScaleX + 18 * Math.max(0, locTracking)
      );

      const dateDisplay = `${formatDotDate(state.date)} ${state.weekday || getWeekdayLabel(state.date)}`.trim();

      ctx.save();
      ctx.font = `${textWeight} ${locFontSize}px ${FONT_SANS}`;
      const locLines = wrapText(ctx, state.location.trim(), maxLocWidth, locTracking, locScaleX);

      if (locLines.length > 0 || dateDisplay) {
        const baseBarBottomY = cursorY;
        const baseDateBaselineY = baseBarBottomY - 10 * u;
        let baseTopBaselineY = baseDateBaselineY;
        if (locLines.length > 0) {
          const lastLocBaselineY = dateDisplay ? baseDateBaselineY - dateLineStep : baseDateBaselineY;
          baseTopBaselineY = lastLocBaselineY - (locLines.length - 1) * locLineStep;
        }
        const baseBarTopY = baseTopBaselineY - locFontSize * 0.86 - 8.5 * u;

        // 应用地址区块独立上下偏移（不影响 cursorY 给上方胶囊的基准）
        const ay = (cal.addrOffsetY || 0) * u;
        const barBottomY = baseBarBottomY + ay;
        const dateBaselineY = baseDateBaselineY + ay;
        const topBaselineY = baseTopBaselineY + ay;
        const barTopY = baseBarTopY + ay + (cal.barOffsetY || 0) * u;
        const barH = Math.max(24 * u, barBottomY - barTopY);

        // 左侧亮黄色竖线（直角直线）
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 4 * u;
        ctx.fillStyle = `rgba(255, 206, 26, ${mainAlpha})`;
        ctx.fillRect(addrBaseX, barTopY, cal.barWidth * u, barH);
        ctx.restore();

        // 绘制地址与日期文字
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 8 * u;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2 * u;
        ctx.fillStyle = `rgba(255, 255, 255, ${mainAlpha})`;

        if (locLines.length > 0) {
          ctx.font = `${textWeight} ${locFontSize}px ${FONT_SANS}`;
          let lineY = topBaselineY;
          for (const line of locLines) {
            drawTrackedText(ctx, line, textStartX, lineY, {
              tracking: locTracking,
              scaleX: locScaleX,
            });
            lineY += locLineStep;
          }
        }

        const datePart = formatDotDate(state.date);
        const weekdayPart = (state.weekday || getWeekdayLabel(state.date) || '').trim();
        if (datePart || weekdayPart) {
          const dateFamily = FONT_DATE_MAP[cal.dateFont] || FONT_DATE_MAP.inter;
          ctx.font = `${textWeight} ${dateFontSize}px ${dateFamily}`;
          let curX = textStartX;
          if (datePart) {
            const dW = drawDotDate(ctx, datePart, curX, dateBaselineY, dateFontSize, {
              tracking: dateTracking,
              scaleX: dateScaleX,
              dotStyle: cal.dateDotStyle || 'square',
            });
            curX += dW + (cal.weekdayGap ?? 10) * u;
          }
          if (weekdayPart) {
            const wScaleX = cal.weekdayScaleX ?? dateScaleX;
            const wTracking = (cal.weekdayTracking ?? cal.dateTracking ?? 0) * u;
            drawTrackedText(ctx, weekdayPart, curX, dateBaselineY, {
              tracking: wTracking,
              scaleX: wScaleX,
            });
          }
        }

        cursorY = baseBarTopY - cal.barGap * u;
      }
      ctx.restore();

      // 1.3 顶部打卡时间胶囊（独立 XY 偏移不影响上方 Logo）
      const tagText = (state.tagText || '打卡').trim();
      const timeText = (state.time || '09:00').trim();

      const tagFontSize = cal.tagFontSize * u;
      const tagTracking = cal.tagTracking * u;
      const tagScaleX = cal.tagScaleX;
      const timeFontSize = cal.timeFontSize * u;
      const capsulePadLeft = cal.capsulePadLeft * u;
      const capsulePadRight = cal.capsulePadRight * u;
      const tagPadX = cal.tagPadX * u;
      const tagBoxH = cal.tagBoxH * u;
      const capsuleH = cal.capsuleH * u;

      ctx.save();
      ctx.font = `900 ${tagFontSize}px ${FONT_TAG}`;
      const tagTextW = tagText ? measureTrackedText(ctx, tagText, tagTracking, tagScaleX) : 0;
      const tagBoxW = tagText ? tagTextW + tagPadX * 2 : 0;

      ctx.font = `600 ${timeFontSize}px ${FONT_NUM}`;
      const numScaleX = cal.timeScaleX;
      const numTracking = cal.timeTracking * u;
      const timeTextW = measureTrackedText(ctx, timeText, numTracking, numScaleX);
      // 时间区域采用固定参考宽度（以 "00:00" 为基准），避免 11:11 等窄数字导致胶囊缩窄
      const refTimeW = measureTrackedText(ctx, '00:00', numTracking, numScaleX);
      const timeSlotW = Math.max(timeTextW, refTimeW);

      const gapTagTime = tagText ? cal.gapTagTime * u : 0;
      const capsuleW = capsulePadLeft + tagBoxW + gapTagTime + timeSlotW + capsulePadRight;
      const baseCapsuleY = cursorY - capsuleH;
      const capsuleX = padX + (cal.capsuleOffsetX || 0) * u;
      const capsuleY = baseCapsuleY + (cal.capsuleOffsetY || 0) * u;

      // 胶囊半透明磨砂底（边缘偏亮白、中间偏通透）+ 防伪扭索波浪底纹 + 外圈高光描边
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
      ctx.shadowBlur = 10 * u;
      ctx.shadowOffsetY = 2.5 * u;
      const capGrad = ctx.createLinearGradient(capsuleX, capsuleY, capsuleX + capsuleW, capsuleY);
      capGrad.addColorStop(0, 'rgba(255, 255, 255, 0.64)');
      capGrad.addColorStop(0.45, 'rgba(232, 226, 236, 0.36)');
      capGrad.addColorStop(0.78, 'rgba(228, 240, 252, 0.50)');
      capGrad.addColorStop(1, 'rgba(242, 248, 255, 0.72)');
      roundRectPath(ctx, capsuleX, capsuleY, capsuleW, capsuleH, cal.capsuleRadius * u);
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.restore();

      // 叠加蓝紫防伪波浪网纹
      if (state.showPattern !== false) {
        drawGuillochePattern(ctx, capsuleX, capsuleY, capsuleW, capsuleH, u, state.patternOpacity ?? 0.72);
      }

      // 胶囊细亮白半透明边框
      ctx.save();
      roundRectPath(ctx, capsuleX, capsuleY, capsuleW, capsuleH, cal.capsuleRadius * u);
      ctx.lineWidth = 2.4 * u;
      ctx.strokeStyle = `rgba(255, 255, 255, ${cal.capsuleBorderAlpha ?? 0.62})`;
      ctx.stroke();
      ctx.restore();

      // 左侧黄色标签（纯色 #fdc336 + 支持独立 XY 偏移与文字 XY 偏移）
      if (tagText) {
        const tx = capsuleX + capsulePadLeft + (cal.tagBoxOffsetX || 0) * u;
        const ty = capsuleY + (capsuleH - tagBoxH) / 2 + (cal.tagBoxOffsetY || 0) * u;
        roundRectPath(ctx, tx, ty, tagBoxW, tagBoxH, 3.5 * u);
        ctx.fillStyle = '#fdc336';
        ctx.fill();

        ctx.font = `900 ${tagFontSize}px ${FONT_TAG}`;
        ctx.fillStyle = '#0f172a';
        ctx.textBaseline = 'alphabetic';
        const tagMetrics = ctx.measureText(tagText);
        const tagAsc = tagMetrics.actualBoundingBoxAscent;
        const tagDesc = tagMetrics.actualBoundingBoxDescent;
        const tagDrawY =
          (typeof tagAsc === 'number' && typeof tagDesc === 'number' && tagAsc > 0
            ? ty + tagBoxH / 2 + (tagAsc - tagDesc) / 2
            : ty + tagBoxH / 2 + tagFontSize * 0.36) +
          (cal.tagTextOffsetY || 0) * u;
        drawTrackedText(ctx, tagText, tx + tagPadX + (cal.tagTextOffsetX || 0) * u, tagDrawY, {
          tracking: tagTracking,
          scaleX: tagScaleX,
        });
      }

      // 右侧上亮蓝下藏青黑垂直渐变 + 粗白描边窄高时间数字（在固定时间槽内水平居中，支持独立 XY 偏移）
      const timeX =
        capsuleX +
        capsulePadLeft +
        tagBoxW +
        gapTagTime +
        (timeSlotW - timeTextW) / 2 +
        (cal.timeOffsetX || 0) * u;
      const timeCenterY = capsuleY + capsuleH / 2 + (cal.timeOffsetY || 0) * u;
      ctx.save();
      ctx.translate(timeX, timeCenterY);
      ctx.scale(numScaleX, 1);
      ctx.font = `600 ${timeFontSize}px ${FONT_NUM}`;
      ctx.textBaseline = 'alphabetic';
      const refMetrics = ctx.measureText('0');
      const numAsc = refMetrics.actualBoundingBoxAscent || timeFontSize * 0.78;
      const numDesc = refMetrics.actualBoundingBoxDescent || 0;
      const numDrawY = (numAsc - numDesc) / 2;

      ctx.lineJoin = 'round';
      ctx.lineWidth = 6.8 * u;
      ctx.strokeStyle = '#ffffff';

      const timeGrad = ctx.createLinearGradient(0, numDrawY - numAsc, 0, numDrawY + numDesc);
      timeGrad.addColorStop(0, '#1875f2');
      timeGrad.addColorStop(0.52, '#0a3a82');
      timeGrad.addColorStop(1, '#020a18');
      ctx.fillStyle = timeGrad;

      // 先统一描白边再填充渐变，避免相邻字符白边遮挡前一字符本体
      let dx = 0;
      for (let i = 0; i < timeText.length; i++) {
        ctx.strokeText(timeText[i], dx, numDrawY);
        dx += ctx.measureText(timeText[i]).width + numTracking;
      }
      dx = 0;
      for (let i = 0; i < timeText.length; i++) {
        ctx.fillText(timeText[i], dx, numDrawY);
        dx += ctx.measureText(timeText[i]).width + numTracking;
      }
      ctx.restore();
      ctx.restore();

      cursorY = baseCapsuleY - cal.capsuleGap * u;

      // 1.4 可选自定义品牌 Logo（位于胶囊正上方）
      if (state.logoImage && state.showLogo) {
        const maxLogoW = cal.logoMaxW * u * (state.logoScale || 1);
        const maxLogoH = cal.logoMaxH * u * (state.logoScale || 1);
        const ratio = Math.min(maxLogoW / state.logoImage.width, maxLogoH / state.logoImage.height);
        const drawW = state.logoImage.width * ratio;
        const drawH = state.logoImage.height * ratio;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        ctx.shadowBlur = 8 * u;
        ctx.drawImage(
          state.logoImage,
          padX + cal.logoOffsetX * u,
          cursorY - drawH + cal.logoOffsetY * u,
          drawW,
          drawH
        );
        ctx.restore();
      }

      // --- 2. 右下角角标模块（支持文字或自定义 PNG Logo 替换） ---
      if (state.showCorner) {
        const rightX = width - cal.cornerRightPad * u;
        let cornerY = height - cal.cornerBottomPad * u;
        const cornerAlpha = Math.max(0.2, Math.min(1, state.cornerOpacity ?? 0.92));

        ctx.save();
        ctx.globalAlpha = cornerAlpha;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 6 * u;
        ctx.shadowOffsetY = 1.5 * u;

        // 2.1 第 3 层：底部防伪编号小字（编码部分采用等宽字体 + 固定栅格绘制，确保所有字母数字宽度一致）
        const prefixText = (state.codePrefix || '').trim();
        const codeText = (state.antiFakeCode || '').trim();
        if (prefixText || codeText) {
          const codeSize = cal.cornerCodeSize * u;
          const codeScaleX = cal.cornerCodeScaleX ?? 1;
          const codeTracking = cal.cornerCodeTracking * u;
          const row3Alpha = Math.max(0.1, Math.min(1, cal.cornerRow3Opacity ?? 1));
          const anchorX = rightX - 2 * u;

          ctx.save();
          ctx.globalAlpha = cornerAlpha * row3Alpha;
          ctx.fillStyle = '#ffffff';

          let codeDrawnW = 0;
          if (codeText) {
            ctx.font = `600 ${codeSize}px ${FONT_MONO}`;
            codeDrawnW = drawMonospaceCode(ctx, codeText, anchorX, cornerY, codeSize, {
              tracking: codeTracking,
              scaleX: codeScaleX,
              align: 'right',
            });
          }

          if (prefixText) {
            ctx.font = `600 ${codeSize}px ${FONT_SANS}`;
            const gapW = codeText
              ? (ctx.measureText(' ').width + codeTracking) * codeScaleX
              : 0;
            drawTrackedText(ctx, prefixText, anchorX - codeDrawnW - gapW, cornerY, {
              tracking: codeTracking,
              scaleX: codeScaleX,
              align: 'right',
            });
          }

          ctx.restore();
          cornerY -= codeSize + cal.cornerCodeGap * u;
        }

        // 2.2 第 2 层：左侧文字（如“相机”）与右侧徽章（如“真实可验”）各自独立绘制
        const subSize = cal.cornerSubSize * u;
        const subScaleX = cal.cornerSubScaleX ?? 1;
        const subTracking = cal.cornerSubTracking * u;
        const badgeFontSize = cal.cornerBadgeSize * u;
        const badgeScaleX = cal.cornerBadgeScaleX ?? 0.84;
        const badgeTracking = cal.cornerBadgeTracking * u;
        const badgeRadius = (cal.cornerBadgeRadius ?? 2) * u;
        const badgeText = (state.cornerBadge || '').trim();
        const subText = (state.cornerSub || '').trim();
        let row2TotalW = 0;

        if (badgeText || subText) {
          let badgeW = 0;
          let subW = 0;
          const badgeH = cal.cornerBadgeH * u;
          const subBadgeGap = cal.cornerSubBadgeGap * u;
          const row2Alpha = Math.max(0.1, Math.min(1, cal.cornerRow2Opacity ?? 1));

          ctx.save();
          ctx.globalAlpha = cornerAlpha * row2Alpha;

          // 独立绘制右侧硬朗直角徽章（瘦高字形 + 独立宽度与 XY 偏移）
          if (badgeText) {
            ctx.font = `600 ${badgeFontSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans", sans-serif`;
            const badgeTextW = measureTrackedText(ctx, badgeText, badgeTracking, badgeScaleX);
            const badgePadX = (cal.cornerBadgePadX ?? 3.5) * u;
            badgeW = badgeTextW + badgePadX * 2;
            const bx = rightX - badgeW + (cal.cornerBadgeOffsetX ?? 0) * u;
            const by = cornerY - badgeH + 3 * u + (cal.cornerBadgeOffsetY ?? 0) * u;

            ctx.save();
            ctx.shadowBlur = 4 * u;
            roundRectPath(ctx, bx, by, badgeW, badgeH, badgeRadius);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.fillStyle = '#1f2937';
            ctx.textBaseline = 'alphabetic';
            const bMetrics = ctx.measureText(badgeText);
            const bAsc = bMetrics.actualBoundingBoxAscent;
            const bDesc = bMetrics.actualBoundingBoxDescent;
            const bDrawY =
              typeof bAsc === 'number' && typeof bDesc === 'number' && bAsc > 0
                ? by + badgeH / 2 + (bAsc - bDesc) / 2
                : by + badgeH / 2 + badgeFontSize * 0.36;
            drawTrackedText(ctx, badgeText, bx + badgeW / 2, bDrawY, {
              tracking: badgeTracking,
              align: 'center',
              scaleX: badgeScaleX,
            });
            ctx.restore();
          }

          // 独立绘制左侧文字（如“相机”，支持独立 XY 偏移）
          if (subText) {
            ctx.font = `700 ${subSize}px ${FONT_SANS}`;
            subW = measureTrackedText(ctx, subText, subTracking, subScaleX);
            ctx.fillStyle = '#ffffff';
            drawTrackedText(
              ctx,
              subText,
              rightX - (badgeW ? badgeW + subBadgeGap : 0) + (cal.cornerSubOffsetX ?? 0) * u,
              cornerY - 1 * u + (cal.cornerSubOffsetY ?? 0) * u,
              {
                tracking: subTracking,
                scaleX: subScaleX,
                align: 'right',
              }
            );
          }

          ctx.restore();

          row2TotalW = subW + badgeW + (subW > 0 && badgeW > 0 ? subBadgeGap : 0);
          cornerY -= Math.max(subSize, badgeH) + cal.cornerRow2Gap * u;
        }

        // 2.3 第 1 层：顶部主标题（Logo 图片或文字二选一，左右与第 2 层精确齐平）
        const row1Alpha = Math.max(0.1, Math.min(1, cal.cornerRow1Opacity ?? 1));
        ctx.save();
        ctx.globalAlpha = cornerAlpha * row1Alpha;
        if (state.cornerLogoImage) {
          const cScale = state.cornerLogoScale || 1;
          const targetW = (row2TotalW > 0 ? row2TotalW : 138 * u) * cScale;
          const drawW = targetW;
          const drawH = (state.cornerLogoImage.height / state.cornerLogoImage.width) * drawW;
          ctx.drawImage(
            state.cornerLogoImage,
            rightX - drawW + cal.cornerLogoOffsetX * u,
            cornerY - drawH + cal.cornerLogoOffsetY * u,
            drawW,
            drawH
          );
        } else {
          const titleText = (state.cornerTitle || '').trim();
          if (titleText) {
            const titleSize = cal.cornerTitleSize * u;
            const titleScaleX = cal.cornerTitleScaleX ?? 1;
            ctx.font = `800 ${titleSize}px ${FONT_SANS}`;
            ctx.fillStyle = '#ffffff';
            drawTrackedText(ctx, titleText, rightX, cornerY, {
              tracking: cal.cornerTitleTracking * u,
              scaleX: titleScaleX,
              align: 'right',
            });
          }
        }
        ctx.restore();

        ctx.restore();
      }

      ctx.restore();
}

export const TEMPLATES = [
  {
    id: 'classic_checkin',
    name: '经典打卡风',
    badge: '通用',
    scope: 'public',
    owner: '通用标准模板',
    description: '黄标蓝字时间胶囊 + 黄色竖线地址日期，纯净无第三方 Logo，支持自由上传自有图标',
    maxLocationChars: 38,
    fields: ['tagText', 'time', 'date', 'weekday', 'location', 'verifyText', 'corner'],
    assets: {
      logoPresets: [],
      cornerLogoPresets: [],
    },
    defaults: {
      verifyText: '时间水印相机已记录 | 时间地点已同步',
      cornerTitle: '时间水印',
      cornerSub: '相机',
      cornerBadge: '真实记录',
      logoPreset: '',
      cornerLogoPreset: '',
      showLogo: false,
      fontWeight: 500,
      scale: 1,
      logoScale: 1,
      cornerLogoScale: 1,
      showVerify: true,
      showCorner: true,
    },
    render: renderClassicCheckin,
  },

  {
    id: 'minimal_work',
    name: '极简外勤卡',
    badge: '通用',
    scope: 'public',
    owner: '通用标准模板',
    description: '深色磨砂信息卡，适合工程巡检、外勤记录与多行备注',
    fields: ['tagText', 'time', 'date', 'weekday', 'location', 'remark', 'corner'],
    assets: {
      logoPresets: [],
      cornerLogoPresets: [],
    },
    defaults: {
      logoPreset: '',
      cornerLogoPreset: '',
      showLogo: false,
      fontWeight: 500,
      scale: 1,
      logoScale: 1,
      cornerLogoScale: 1,
      showCorner: true,
    },
    render(ctx, width, height, state) {
      const u = (Math.min(width, height) / 1000) * (state.scale || 1);
      const padX = 28 * u;
      const padBottom = 28 * u;

      ctx.save();
      const cardMaxW = Math.min(width - padX * 2, 680 * u);
      const innerPad = 24 * u;
      const contentW = cardMaxW - innerPad * 2;

      const timeFontSize = 62 * u;
      const dateFontSize = 26 * u;
      const locFontSize = 28 * u;
      const remarkFontSize = 24 * u;

      ctx.font = `500 ${locFontSize}px ${FONT_SANS}`;
      const locLines = wrapText(ctx, state.location.trim(), contentW);
      ctx.font = `400 ${remarkFontSize}px ${FONT_SANS}`;
      const remarkLines = state.remark.trim()
        ? wrapText(ctx, `备注：${state.remark.trim()}`, contentW)
        : [];

      const headerH = timeFontSize + 10 * u;
      const locH = locLines.length * (locFontSize + 10 * u);
      const remarkH = remarkLines.length ? remarkLines.length * (remarkFontSize + 8 * u) + 8 * u : 0;
      const cardH = innerPad * 2 + headerH + 14 * u + locH + remarkH;

      const cardX = padX;
      const cardY = height - padBottom - cardH;

      // 卡片背景
      ctx.save();
      roundRectPath(ctx, cardX, cardY, cardMaxW, cardH, 18 * u);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fill();
      ctx.lineWidth = 2 * u;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.stroke();
      ctx.restore();

      // 顶部时间 + 标签 + 日期
      let y = cardY + innerPad;
      ctx.font = `800 ${timeFontSize}px ${FONT_NUM}`;
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'top';
      const timeStr = (state.time || '09:00').trim();
      ctx.fillText(timeStr, cardX + innerPad, y);
      const timeW = ctx.measureText(timeStr).width;

      // 左侧竖分割线
      const divX = cardX + innerPad + timeW + 18 * u;
      ctx.fillStyle = '#38bdf8';
      roundRectPath(ctx, divX, y + 6 * u, 5 * u, timeFontSize - 10 * u, 3 * u);
      ctx.fill();

      // 右侧日期与标签
      const metaX = divX + 18 * u;
      const tagStr = (state.tagText || '外勤').trim();
      ctx.font = `700 ${22 * u}px ${FONT_SANS}`;
      const tagW = ctx.measureText(tagStr).width + 18 * u;
      roundRectPath(ctx, metaX, y + 4 * u, tagW, 30 * u, 6 * u);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagStr, metaX + 9 * u, y + 19 * u);

      const datePart = formatDotDate(state.date);
      const weekdayPart = (state.weekday || getWeekdayLabel(state.date) || '').trim();
      ctx.font = `500 ${dateFontSize}px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.95)';
      ctx.textBaseline = 'alphabetic';
      const minDateBaselineY = y + 38 * u + dateFontSize * 0.85;
      const minDateW = datePart
        ? drawDotDate(ctx, datePart, metaX, minDateBaselineY, dateFontSize, {
            dotStyle: state.calibration?.dateDotStyle || 'square',
          })
        : 0;
      if (weekdayPart) {
        ctx.fillText(weekdayPart, metaX + (minDateW ? minDateW + 8 * u : 0), minDateBaselineY);
      }

      // 分割横线
      y += headerH + 6 * u;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(cardX + innerPad, y, contentW, 1.5 * u);
      y += 14 * u;

      // 地点
      ctx.font = `500 ${locFontSize}px ${FONT_SANS}`;
      ctx.fillStyle = '#ffffff';
      for (const line of locLines) {
        ctx.fillText(line, cardX + innerPad, y);
        y += locFontSize + 10 * u;
      }

      // 备注
      if (remarkLines.length) {
        y += 4 * u;
        ctx.font = `400 ${remarkFontSize}px ${FONT_SANS}`;
        ctx.fillStyle = 'rgba(203, 213, 225, 0.92)';
        for (const line of remarkLines) {
          ctx.fillText(line, cardX + innerPad, y);
          y += remarkFontSize + 8 * u;
        }
      }

      // 可选自定义 Logo（卡片上方）
      if (state.logoImage && state.showLogo) {
        const maxLogoW = 300 * u * (state.logoScale || 1);
        const maxLogoH = 180 * u * (state.logoScale || 1);
        const ratio = Math.min(maxLogoW / state.logoImage.width, maxLogoH / state.logoImage.height);
        const drawW = state.logoImage.width * ratio;
        const drawH = state.logoImage.height * ratio;
        ctx.drawImage(state.logoImage, cardX, cardY - drawH - 16 * u, drawW, drawH);
      }

      // 右下角编号（等宽绘制）
      if (state.showCorner && state.antiFakeCode) {
        const idSize = 15 * u;
        const anchorX = width - 22 * u;
        const anchorY = height - 16 * u;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.font = `500 ${idSize}px ${FONT_MONO}`;
        const codeW = drawMonospaceCode(ctx, state.antiFakeCode, anchorX, anchorY, idSize, {
          align: 'right',
        });
        ctx.font = `500 ${idSize}px ${FONT_NUM}, ${FONT_SANS}`;
        const spaceW = ctx.measureText(' ').width;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('ID', anchorX - codeW - spaceW, anchorY);
      }

      ctx.restore();
    },
  },

  // 已移除个人定制模板，保留空列表以兼容通用模板导入与扩展
];

export const CUSTOM_TEMPLATES_KEY = 'watercam_custom_templates_v1';

/** 读取用户精校并保存的自定义模板 */
export function loadCustomTemplates() {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => ({
      ...item,
      scope: 'custom',
      badge: item.badge || '精校',
      maxLocationChars: item.maxLocationChars !== undefined && item.maxLocationChars > 19 ? item.maxLocationChars : 38,
      fields: item.fields || ['tagText', 'time', 'date', 'weekday', 'location', 'verifyText', 'corner'],
      assets: item.assets || { logoPresets: [], cornerLogoPresets: [] },
      render: renderClassicCheckin,
    }));
  } catch (err) {
    console.warn('读取自定义精校模板失败:', err);
    return [];
  }
}

/** 保存或更新自定义精校模板（返回完整列表） */
export function saveCustomTemplate(tplConfig) {
  const list = loadCustomTemplates();
  const clean = {
    id: tplConfig.id || `custom_${Date.now()}`,
    name: (tplConfig.name || '未命名精校模板').trim(),
    badge: tplConfig.badge || '精校',
    scope: 'custom',
    owner: '本地精校模板',
    description: (tplConfig.description || '通过模板精校页面校准保存的专属模板').trim(),
    baseTemplateId: tplConfig.baseTemplateId || 'classic_checkin',
    maxLocationChars: tplConfig.maxLocationChars !== undefined && tplConfig.maxLocationChars > 19 ? tplConfig.maxLocationChars : 38,
    assets: tplConfig.assets || { logoPresets: [], cornerLogoPresets: [] },
    defaults: tplConfig.defaults || {},
    calibration: { ...DEFAULT_CALIBRATION, ...(tplConfig.calibration || {}) },
    updatedAt: new Date().toISOString(),
  };
  const idx = list.findIndex((t) => t.id === clean.id);
  if (idx >= 0) list[idx] = clean;
  else list.unshift(clean);

  // 仅持久化纯 JSON 配置字段
  const serializable = list.map(({ render, ...rest }) => rest);
  localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(serializable));
  return loadCustomTemplates();
}

/** 删除指定 ID 的自定义精校模板 */
export function deleteCustomTemplate(id) {
  const list = loadCustomTemplates().filter((t) => t.id !== id);
  const serializable = list.map(({ render, ...rest }) => rest);
  localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(serializable));
  return loadCustomTemplates();
}

/** 获取全部模板（内置 + 本地精校保存 + 已解锁加密模板） */
export function getAllTemplates() {
  const vaultList = getUnlockedVaultRawTemplates().map((item) => ({
    ...item,
    render: renderClassicCheckin,
  }));
  return [...TEMPLATES, ...loadCustomTemplates(), ...vaultList];
}

export function getTemplateById(id) {
  return getAllTemplates().find((t) => t.id === id) || TEMPLATES[0];
}
