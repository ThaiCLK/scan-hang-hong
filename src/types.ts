export type CarrierMode = 'AUTO' | 'ANS' | 'HAL';

export interface OrderItem {
  name: string;
  sku: string;
  quantity: number;
  images: string[];
}

export interface ShopInfo {
  id: string;
  name: string;
}

export interface ScanRecord {
  id: string;
  orderId: string;
  posOrderId: string;
  shopId?: string;
  shopName?: string;
  ansCode: string;
  halCode: string;
  images: string[];
  items: OrderItem[];
  customerName: string;
  customerPhone: string;
  orderStatus: string;
  partnerName: string;
  matchedPos: boolean;
  isDemo: boolean;
  posError: string;
  carrierAutoGuessed?: boolean;
  scannedAt: string;
  updatedAt: string;
}

export interface CarrierConfig {
  label: string;
  full_name: string;
  auto_detect_prefixes: string[];
  pos_partner_keywords: string[];
}

export interface ConfigResponse {
  configured: boolean;
  hasVault?: boolean;
  needsUnlock?: boolean;
  isPackaged?: boolean;
  appVersion?: string;
  mode: 'pos' | 'demo' | 'locked' | 'unconfigured';
  configFilePath: string;
  shops?: ShopInfo[];
  pancake: {
    base_url: string;
    shop_id: string;
    api_key_masked: string;
    has_api_key: boolean;
    timeout_ms: number;
  };
  carriers: {
    ANS: CarrierConfig;
    HAL: CarrierConfig;
  };
  options: {
    merge_same_order: boolean;
    use_demo_mode_when_empty: boolean;
  };
}

export interface UpdaterStatusPayload {
  state: 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'downloaded' | 'error';
  version: string;
  availableVersion: string;
  percent: number;
  message: string;
}

export interface DesktopUpdaterBridge {
  getInfo: () => Promise<{
    version: string;
    isPackaged: boolean;
    updaterConfigured: boolean;
    status: UpdaterStatusPayload;
  }>;
  checkForUpdates: () => Promise<{ ok: boolean; reason?: string; message?: string }>;
  downloadUpdate: () => Promise<{ ok: boolean }>;
  quitAndInstall: () => void;
  onStatus: (cb: (payload: UpdaterStatusPayload) => void) => () => void;
}

declare global {
  interface Window {
    desktopUpdater?: DesktopUpdaterBridge;
  }
}

export interface DemoCode {
  code: string;
  carrier: 'ANS' | 'HAL';
  orderId: string;
  productName: string;
}

export interface ScanFeedback {
  type: 'matched' | 'merged' | 'duplicate' | 'not_found' | 'error';
  message: string;
  code: string;
  timestamp: number;
}
