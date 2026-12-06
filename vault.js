/**
 * 加密模板保险库（Web Crypto API: PBKDF2-SHA256 + AES-256-GCM）
 * 用于将含个人/客户隐私及自定义 Logo 的模板加密为静态密文文件存放在 vault/ 目录，
 * 仅在用户输入正确口令后于浏览器本地内存中解密，不在公开仓库暴露任何明文信息。
 */

export const VAULT_STORAGE_KEY = 'watercam_vault_templates_v1';
const VAULT_DOMAIN_PREFIX = 'watercam-vault-v1:';
const PBKDF2_ITERATIONS = 100000;

const sessionVaultMap = new Map();

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 根据口令计算对应的静态密文文件名（SHA-256 前 16 位 hex + .enc） */
export async function deriveVaultFilename(passphrase) {
  const clean = String(passphrase || '').trim();
  if (!clean) throw new Error('请输入模板口令');
  const data = new TextEncoder().encode(VAULT_DOMAIN_PREFIX + clean);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${hex.slice(0, 16)}.enc`;
}

async function deriveAesKey(passphrase, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const rawKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(passphrase || '').trim()),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    rawKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** 将模板配置对象（可含 Base64 Logo）加密为 .enc 文件内容 */
export async function encryptTemplatePayload(payload, passphrase) {
  const cleanPass = String(passphrase || '').trim();
  if (!cleanPass) throw new Error('请设置模板口令');

  const filename = await deriveVaultFilename(cleanPass);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPass, salt, PBKDF2_ITERATIONS);

  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  );

  const envelope = {
    v: 1,
    alg: 'PBKDF2-AES-GCM',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(ciphertext)),
  };

  return {
    filename,
    envelope,
    jsonText: JSON.stringify(envelope, null, 2),
  };
}

/** 使用口令解密 .enc 信封 */
export async function decryptVaultEnvelope(envelope, passphrase) {
  if (!envelope || envelope.v !== 1 || !envelope.salt || !envelope.iv || !envelope.data) {
    throw new Error('加密模板格式无效');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.data);
  const iter = Number(envelope.iter) || PBKDF2_ITERATIONS;

  const key = await deriveAesKey(passphrase, salt, iter);
  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    const jsonStr = new TextDecoder().decode(plainBuffer);
    return JSON.parse(jsonStr);
  } catch {
    throw new Error('口令错误或模板已损坏');
  }
}

function readRememberedList() {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeRememberedList(list) {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch (err) {
    console.warn('缓存已解锁模板失败:', err);
    return false;
  }
}

function normalizeVaultTemplate(item, remembered) {
  return {
    ...item,
    scope: 'vault',
    badge: item.badge || '专属',
    remembered: Boolean(remembered),
    assets: item.assets || { logoPresets: [], cornerLogoPresets: [] },
  };
}

/** 获取所有当前已解锁的加密模板（本机缓存 + 当前会话内存） */
export function getUnlockedVaultRawTemplates() {
  const merged = new Map();
  for (const item of readRememberedList()) {
    if (item && item.id) {
      merged.set(item.id, normalizeVaultTemplate(item, true));
    }
  }
  for (const [id, item] of sessionVaultMap.entries()) {
    merged.set(id, normalizeVaultTemplate(item, item._remembered));
  }
  return Array.from(merged.values());
}

/** 通过口令拉取并解密 vault/<hash>.enc */
export async function unlockVaultTemplateByPassphrase(passphrase, { remember = false } = {}) {
  const filename = await deriveVaultFilename(passphrase);
  const res = await fetch(`./vault/${filename}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('口令无效或未找到对应专属模板');
  }
  const envelope = await res.json();
  const payload = await decryptVaultEnvelope(envelope, passphrase);
  if (!payload || !payload.id || !payload.name) {
    throw new Error('专属模板数据结构无效');
  }

  const clean = { ...payload, scope: 'vault', _remembered: Boolean(remember) };
  sessionVaultMap.set(clean.id, clean);

  let actuallyRemembered = Boolean(remember);
  const list = readRememberedList().filter((t) => t.id !== clean.id);
  if (actuallyRemembered) {
    const { _remembered, render, ...serializable } = clean;
    list.unshift(serializable);
    const saved = writeRememberedList(list);
    if (!saved) {
      actuallyRemembered = false;
    }
  } else {
    writeRememberedList(list);
  }
  clean._remembered = actuallyRemembered;
  sessionVaultMap.set(clean.id, clean);

  const normalized = normalizeVaultTemplate(clean, actuallyRemembered);
  if (remember && !actuallyRemembered) {
    normalized._storageQuotaWarning = '本机存储空间已满，已降级为仅本次会话有效';
  }
  return normalized;
}

/** 锁定并移除已解锁的专属模板（同时清除本机缓存） */
export function lockVaultTemplate(id) {
  sessionVaultMap.delete(id);
  const list = readRememberedList().filter((t) => t.id !== id);
  writeRememberedList(list);
}

/** 清除全部已解锁和缓存的专属模板 */
export function clearAllVaultTemplates() {
  sessionVaultMap.clear();
  try {
    localStorage.removeItem(VAULT_STORAGE_KEY);
  } catch (_) {}
}
