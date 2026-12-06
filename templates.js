/**
 * WaterCam 模板仓库与统一门面（V2 引擎驱动，100% 兼容 V1 缓存与 vault/*.enc）
 */
import { getUnlockedVaultRawTemplates } from './vault.js';
import {
  renderSceneGraph,
  preloadTemplateAssets,
  deepClone,
  getWeekdayLabel,
} from './engine_v2.js';
import {
  buildClassicCheckinV2,
  buildMinimalWorkV2,
  migrateV1ToV2,
  extractTemplateMeta,
} from './presets_v2.js';

export { getWeekdayLabel, preloadTemplateAssets, extractTemplateMeta, migrateV1ToV2 };

const _graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'grapheme' })
    : null;

function splitGraphemes(str) {
  const s = String(str || '');
  if (!s) return [];
  if (_graphemeSegmenter) {
    return Array.from(_graphemeSegmenter.segment(s), (seg) => seg.segment);
  }
  return Array.from(s);
}

/** 计算字符串视觉全角字数（中文/全角/Emoji 计 1，英文/数字/半角计 0.5，换行符不计） */
export function getVisualCharUnits(str) {
  let units = 0;
  for (const ch of splitGraphemes(str)) {
    if (ch === '\n' || ch === '\r' || ch === '\r\n') continue;
    units += ch.length === 1 && ch.charCodeAt(0) <= 0x7f ? 0.5 : 1;
  }
  return units;
}

/** 按视觉全角字数上限安全截断（保留换行符且不切碎组合 Emoji） */
export function sliceByVisualUnits(str, maxUnits) {
  let units = 0;
  let out = '';
  for (const ch of splitGraphemes(str)) {
    if (ch === '\n' || ch === '\r' || ch === '\r\n') {
      out += ch;
      continue;
    }
    const cost = ch.length === 1 && ch.charCodeAt(0) <= 0x7f ? 0.5 : 1;
    if (units + cost > maxUnits + 1e-6) break;
    units += cost;
    out += ch;
  }
  return out;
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

/** 工具：生成 14 位大写字母+数字纯随机防伪编码 */
export function generateRandomCode(len = 14) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (len <= 0) return '';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[randomInt(chars.length)];
  }
  return out;
}

/** 保留 DEFAULT_CALIBRATION 供旧版兼容迁移使用 */
export const DEFAULT_CALIBRATION = {
  padX: 19.5,
  padBottom: 25,
  logoMaxW: 385,
  logoMaxH: 190,
  logoOffsetX: 2,
  logoOffsetY: 0,
  capsuleGap: 31,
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

/** 将任意 V1/V2 模板对象标准化为可渲染的 V2 门面对象 */
export function wrapTemplateV2(rawTpl) {
  const v2 = rawTpl?.schemaVersion === 2 && Array.isArray(rawTpl.roots)
    ? deepClone(rawTpl)
    : migrateV1ToV2(rawTpl);

  const meta = extractTemplateMeta(v2);
  // 若 showPattern === false，在渲染态自动把 patternOpacity 置 0 传给 V2 引擎
  // 同时支持主页动态 exposeToggle 开关覆盖（state.customToggles?.[nodeId]）
  const render = (ctx, width, height, state, options) => {
    let scene = v2;
    if (state?.customToggles && Object.keys(state.customToggles).length > 0) {
      scene = deepClone(v2);
      const applyCustomToggles = (nodes) => {
        for (const n of nodes || []) {
          if (n.exposeToggle && !n.runtimeBindings?.visible && state.customToggles[n.id] !== undefined) {
            n.visible = Boolean(state.customToggles[n.id]);
          }
          if (Array.isArray(n.children)) applyCustomToggles(n.children);
        }
      };
      applyCustomToggles(scene.roots);
    }
    const runtimeState = state?.showPattern === false
      ? { ...state, patternOpacity: 0 }
      : state;
    return renderSceneGraph(ctx, width, height, scene, runtimeState, options);
  };

  return {
    ...v2,
    meta,
    fields: meta.fields,
    maxLocationChars: v2.maxLocationChars ?? meta.maxLocationChars,
    render,
  };
}

export const TEMPLATES = [
  wrapTemplateV2(buildClassicCheckinV2()),
  wrapTemplateV2(buildMinimalWorkV2()),
];

export const CUSTOM_TEMPLATES_KEY = 'watercam_custom_templates_v1';

/** 读取用户精校并保存的自定义模板（自动兼容 V1 与 V2） */
export function loadCustomTemplates() {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => {
      const wrapped = wrapTemplateV2({
        ...item,
        scope: 'custom',
        badge: item.badge || '精校',
      });
      wrapped.scope = 'custom';
      wrapped.badge = item.badge || '精校';
      return wrapped;
    });
  } catch (err) {
    console.warn('读取自定义精校模板失败:', err);
    return [];
  }
}

/** 保存或更新自定义精校模板（统一以 Schema v2 持久化） */
export function saveCustomTemplate(tplConfig) {
  const list = loadCustomTemplates();
  const baseV2 = tplConfig?.schemaVersion === 2 && Array.isArray(tplConfig.roots)
    ? deepClone(tplConfig)
    : migrateV1ToV2(tplConfig);

  const clean = {
    ...baseV2,
    schemaVersion: 2,
    id: tplConfig.id || baseV2.id || `custom_${Date.now()}`,
    name: (tplConfig.name || baseV2.name || '未命名精校模板').trim(),
    badge: tplConfig.badge || '精校',
    scope: 'custom',
    owner: '本地精校模板',
    description: (tplConfig.description || baseV2.description || '通过模板精校页面校准保存的专属模板').trim(),
    updatedAt: new Date().toISOString(),
  };
  delete clean.render;
  delete clean.meta;
  delete clean.fields;
  delete clean.maxLocationChars;

  const idx = list.findIndex((t) => t.id === clean.id);
  const serializable = list.map((item) => {
    const { render, meta, fields, maxLocationChars, ...rest } = item;
    return rest;
  });

  if (idx >= 0) serializable[idx] = clean;
  else serializable.unshift(clean);

  try {
    localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(serializable));
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
      throw new Error('本地存储空间已满（可能是上传的图片过大），请清理旧模板或压缩图片后再保存');
    }
    throw err;
  }
  return loadCustomTemplates();
}

/** 删除指定 ID 的自定义精校模板 */
export function deleteCustomTemplate(id) {
  const list = loadCustomTemplates().filter((t) => t.id !== id);
  const serializable = list.map((item) => {
    const { render, meta, fields, maxLocationChars, ...rest } = item;
    return rest;
  });
  localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(serializable));
  return loadCustomTemplates();
}

/** 获取全部模板（内置 + 本地精校保存 + 已解锁加密模板） */
export function getAllTemplates() {
  const vaultList = getUnlockedVaultRawTemplates().map((item) => {
    const wrapped = wrapTemplateV2(item);
    wrapped.scope = 'vault';
    wrapped.badge = item.badge || '专属';
    wrapped.remembered = item.remembered;
    return wrapped;
  });
  return [...TEMPLATES, ...loadCustomTemplates(), ...vaultList];
}

export function getTemplateById(id) {
  return getAllTemplates().find((t) => t.id === id) || TEMPLATES[0];
}
