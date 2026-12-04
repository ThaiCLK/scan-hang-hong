import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read-only app bundle root (inside app.asar when packaged, or workspace root in dev)
export const ROOT_DIR = path.resolve(__dirname, '..');

// Writable user-data directory (%APPDATA%\Scan Hang Hong when packaged, or ROOT_DIR in dev)
export const USER_DATA_DIR = process.env.APP_USER_DATA_DIR
  ? path.resolve(process.env.APP_USER_DATA_DIR)
  : ROOT_DIR;

export const CONFIG_PATH = path.join(USER_DATA_DIR, 'pos-api.config.json');
export const VAULT_PATH = path.join(ROOT_DIR, 'pos-api.vault.json');

const DEFAULT_CONFIG = {
  _huong_dan: [
    '1. Đăng nhập Pancake POS (https://pos.pages.fm) -> Cài đặt -> Ứng dụng -> API / Webhook -> lấy API Key.',
    '2. Điền api_key vào mục pancake bên dưới rồi lưu file (Ctrl+S).',
    '3. App tự động đọc lại file này mỗi lần quét mã, không cần tắt mở lại.',
  ],
  pancake: {
    base_url: 'https://pos.pages.fm/api/v1',
    shop_id: '',
    api_key: '',
    timeout_ms: 10000,
  },
  carriers: {
    ANS: {
      label: 'ANS',
      full_name: 'Nhà xe ANS',
      auto_detect_prefixes: ['ANS', 'AN'],
      pos_partner_keywords: ['ans'],
    },
    HAL: {
      label: 'HAL',
      full_name: 'Nhà xe HAL',
      auto_detect_prefixes: ['HAL', 'HL'],
      pos_partner_keywords: ['hal'],
    },
  },
  options: {
    merge_same_order: true,
    use_demo_mode_when_empty: true,
  },
};

export function hasEncryptedVault() {
  return fs.existsSync(VAULT_PATH);
}

export function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) {
      // Do NOT auto-write empty config if a vault is waiting to be unlocked
      if (hasEncryptedVault()) {
        return structuredClone(DEFAULT_CONFIG);
      }
      fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', 'utf8');
      return structuredClone(DEFAULT_CONFIG);
    }
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      pancake: {
        ...DEFAULT_CONFIG.pancake,
        ...(parsed.pancake || {}),
      },
      carriers: {
        ANS: {
          ...DEFAULT_CONFIG.carriers.ANS,
          ...(parsed.carriers?.ANS || {}),
        },
        HAL: {
          ...DEFAULT_CONFIG.carriers.HAL,
          ...(parsed.carriers?.HAL || {}),
        },
      },
      options: {
        ...DEFAULT_CONFIG.options,
        ...(parsed.options || {}),
      },
    };
  } catch (err) {
    console.error('[Config] Lỗi đọc pos-api.config.json:', err.message);
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(nextPartial) {
  const current = loadConfig();
  const merged = {
    ...current,
    pancake: {
      ...current.pancake,
      ...(nextPartial.pancake || {}),
    },
    carriers: {
      ANS: {
        ...current.carriers.ANS,
        ...(nextPartial.carriers?.ANS || {}),
      },
      HAL: {
        ...current.carriers.HAL,
        ...(nextPartial.carriers?.HAL || {}),
      },
    },
    options: {
      ...current.options,
      ...(nextPartial.options || {}),
    },
  };
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  return merged;
}

export function clearUnlockedConfig() {
  if (fs.existsSync(CONFIG_PATH) && hasEncryptedVault()) {
    fs.unlinkSync(CONFIG_PATH);
  }
}

export function isPosConfigured(config) {
  const apiKey = String(config?.pancake?.api_key || '').trim();
  const placeholders = new Set(['', 'YOUR_API_KEY', 'DIEN_API_KEY']);
  return !placeholders.has(apiKey.toUpperCase());
}

export function needsVaultUnlock(config) {
  return hasEncryptedVault() && !isPosConfigured(config);
}

export function maskSecret(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  if (str.length <= 8) return '••••••••';
  return `${str.slice(0, 4)}••••${str.slice(-4)}`;
}
