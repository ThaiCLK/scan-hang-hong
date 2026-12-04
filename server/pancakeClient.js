import { isPosConfigured } from './configLoader.js';
import { lookupDemoOrder } from './demoData.js';

const shopsCache = new Map();
const SHOPS_CACHE_TTL_MS = 10 * 60 * 1000;

function normalizeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return '';
}

function extractItemImages(item) {
  const candidates = [];
  const push = (val) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(push);
    } else if (typeof val === 'string') {
      const u = normalizeUrl(val);
      if (u) candidates.push(u);
    } else if (typeof val === 'object' && val.url) {
      const u = normalizeUrl(val.url);
      if (u) candidates.push(u);
    }
  };

  push(item?.variation_info?.images);
  push(item?.variation_info?.image);
  push(item?.product?.images);
  push(item?.product?.image);
  push(item?.images);
  push(item?.image);

  return Array.from(new Set(candidates));
}

function mapPancakeOrder(order, shopMeta = null) {
  const rawItems = Array.isArray(order?.items) ? order.items : [];
  const items = rawItems.map((item) => {
    const vInfo = item?.variation_info || {};
    const fields = Array.isArray(vInfo.fields)
      ? vInfo.fields.map((f) => f.value).filter(Boolean).join(' / ')
      : '';
    const baseName = vInfo.name || item?.product_name || item?.name || 'Sản phẩm';
    const fullName = fields && !baseName.includes(fields) ? `${baseName} (${fields})` : baseName;

    return {
      name: fullName,
      sku: vInfo.display_id || vInfo.product_display_id || item?.variation_id || '',
      quantity: Number(item?.quantity || 1),
      images: extractItemImages(item),
    };
  });

  const images = Array.from(new Set(items.flatMap((it) => it.images)));

  const orderId = String(order?.id ?? order?.display_id ?? order?.custom_id ?? '').trim();

  const partnerName =
    order?.partner?.partner_name ||
    order?.partner?.name ||
    order?.shipping_address?.partner_name ||
    '';

  const statusName =
    order?.status_name ||
    order?.sub_status?.name ||
    (order?.status !== undefined && order?.status !== null ? `Trạng thái #${order.status}` : '');

  return {
    found: true,
    isDemo: false,
    orderId,
    posOrderId: String(order?.system_id ?? order?.id ?? orderId),
    shopId: String(order?.shop_id ?? shopMeta?.id ?? ''),
    shopName: shopMeta?.name || '',
    customerName: order?.bill_full_name || order?.customer?.name || '',
    customerPhone:
      order?.bill_phone_number ||
      (Array.isArray(order?.customer?.phone_numbers) ? order.customer.phone_numbers[0] : '') ||
      '',
    orderStatus: statusName,
    partnerName,
    partnerTrackingCode: order?.partner?.extend_code || order?.bill_code || '',
    items,
    images,
  };
}

function pickBestMatchingOrder(orders, trackingCode) {
  if (!Array.isArray(orders) || orders.length === 0) return { order: null, exact: false };
  const target = String(trackingCode || '').trim().toUpperCase();

  const exactMatch = orders.find((order) => {
    const candidates = [
      order?.partner?.extend_code,
      order?.partner?.partner_id_code,
      order?.partner?.order_number_vtp,
      order?.partner?.tracking_number,
      order?.bill_code,
      order?.tracking_code,
      order?.custom_id,
      order?.display_id,
      order?.id,
    ];
    return candidates.some((c) => c !== undefined && c !== null && String(c).trim().toUpperCase() === target);
  });

  if (exactMatch) return { order: exactMatch, exact: true };

  const partialMatch = orders.find((order) => {
    const haystacks = [
      order?.partner?.extend_code,
      order?.tracking_link,
      order?.note,
      order?.note_print,
    ];
    return haystacks.some((h) => typeof h === 'string' && h.toUpperCase().includes(target));
  });

  if (partialMatch) return { order: partialMatch, exact: false };

  return { order: orders[0], exact: false };
}

export function detectCarrier(trackingCode, requestedCarrier, partnerName, config) {
  if (requestedCarrier === 'ANS' || requestedCarrier === 'HAL') {
    return { carrier: requestedCarrier, autoGuessed: false };
  }

  const lowerPartner = String(partnerName || '').trim().toLowerCase();
  const ansKeywords = (config?.carriers?.ANS?.pos_partner_keywords || ['ans']).map((k) =>
    String(k).toLowerCase()
  );
  const halKeywords = (config?.carriers?.HAL?.pos_partner_keywords || ['hal']).map((k) =>
    String(k).toLowerCase()
  );

  // Check Pancake POS partner_name FIRST (most reliable for real ANS & HAL orders)
  if (lowerPartner) {
    if (halKeywords.some((k) => k && lowerPartner.includes(k))) {
      return { carrier: 'HAL', autoGuessed: false };
    }
    if (ansKeywords.some((k) => k && lowerPartner.includes(k))) {
      return { carrier: 'ANS', autoGuessed: false };
    }
  }

  const upperCode = String(trackingCode || '').trim().toUpperCase();
  const ansPrefixes = (config?.carriers?.ANS?.auto_detect_prefixes || []).map((p) =>
    String(p).toUpperCase()
  );
  const halPrefixes = (config?.carriers?.HAL?.auto_detect_prefixes || []).map((p) =>
    String(p).toUpperCase()
  );

  if (halPrefixes.some((p) => p && upperCode.startsWith(p))) {
    return { carrier: 'HAL', autoGuessed: false };
  }
  if (ansPrefixes.some((p) => p && upperCode.startsWith(p))) {
    return { carrier: 'ANS', autoGuessed: false };
  }

  return { carrier: 'ANS', autoGuessed: true };
}

export async function fetchPancakeShops(config, { forceRefresh = false } = {}) {
  if (!isPosConfigured(config)) return [];

  // If user configured an explicit list of target shop_ids (e.g. 5 starred stores), use ONLY those!
  if (Array.isArray(config?.pancake?.shop_ids) && config.pancake.shop_ids.length > 0) {
    return config.pancake.shop_ids
      .map((entry) => {
        if (typeof entry === 'string' || typeof entry === 'number') {
          const id = String(entry).trim();
          return id ? { id, name: `Shop ${id}` } : null;
        }
        if (entry && entry.id) {
          return { id: String(entry.id).trim(), name: String(entry.name || `Shop ${entry.id}`).trim() };
        }
        return null;
      })
      .filter(Boolean);
  }

  const baseUrl = String(config.pancake.base_url || 'https://pos.pages.fm/api/v1').replace(/\/+$/, '');
  const apiKey = String(config.pancake.api_key).trim();
  const cacheKey = `${baseUrl}|${apiKey}`;

  if (!forceRefresh) {
    const cached = shopsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SHOPS_CACHE_TTL_MS) {
      return cached.shops;
    }
  }

  const timeoutMs = Number(config.pancake.timeout_ms || 10000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/shops?api_key=${encodeURIComponent(apiKey)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const payload = await res.json();
    const list = Array.isArray(payload?.shops)
      ? payload.shops
      : Array.isArray(payload?.data)
      ? payload.data
      : [];
    const shops = list
      .filter((s) => s && s.id)
      .map((s) => ({
        id: String(s.id),
        name: String(s.name || `Shop ${s.id}`).trim(),
      }));
    shopsCache.set(cacheKey, { ts: Date.now(), shops });
    return shops;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchSingleShop(baseUrl, shop, apiKey, trackingCode, timeoutMs) {
  const url = `${baseUrl}/shops/${encodeURIComponent(shop.id)}/orders?api_key=${encodeURIComponent(
    apiKey
  )}&search=${encodeURIComponent(trackingCode)}&page_size=10`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, order: null, exact: false, shop };
    }
    const payload = await res.json();
    const orders = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.orders)
      ? payload.orders
      : Array.isArray(payload)
      ? payload
      : [];
    const { order, exact } = pickBestMatchingOrder(orders, trackingCode);
    return { ok: true, status: res.status, order, exact, shop };
  } catch (err) {
    return { ok: false, error: err, order: null, exact: false, shop };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupOrderFromPos(trackingCode, config) {
  const configured = isPosConfigured(config);

  if (!configured) {
    if (config?.options?.use_demo_mode_when_empty !== false) {
      const demo = lookupDemoOrder(trackingCode);
      if (demo) return demo;
      return {
        found: false,
        isDemo: true,
        error:
          'Không tìm thấy mã vận đơn này trong dữ liệu Demo. Điền API Pancake POS trong pos-api.config.json để tra đơn thật.',
      };
    }
    return {
      found: false,
      isDemo: false,
      error: 'Chưa cấu hình api_key trong file pos-api.config.json.',
    };
  }

  const baseUrl = String(config.pancake.base_url || 'https://pos.pages.fm/api/v1').replace(/\/+$/, '');
  const apiKey = String(config.pancake.api_key).trim();
  const configuredShopId = String(config.pancake.shop_id || '').trim();
  const timeoutMs = Number(config.pancake.timeout_ms || 10000);

  // Case 1: Specific shop_id configured
  if (configuredShopId && configuredShopId.toUpperCase() !== 'ALL') {
    const shops = await fetchPancakeShops(config);
    const shopMeta = shops.find((s) => s.id === configuredShopId) || {
      id: configuredShopId,
      name: `Shop #${configuredShopId}`,
    };
    const res = await searchSingleShop(baseUrl, shopMeta, apiKey, trackingCode, timeoutMs);
    if (!res.ok) {
      return {
        found: false,
        isDemo: false,
        error: res.status
          ? `Pancake POS trả về lỗi HTTP ${res.status}`
          : `Lỗi kết nối Pancake POS: ${res.error?.message || 'Timeout'}`,
      };
    }
    if (!res.order) {
      return {
        found: false,
        isDemo: false,
        error: `Không tìm thấy đơn khớp mã vận đơn trong ${shopMeta.name}.`,
      };
    }
    return mapPancakeOrder(res.order, shopMeta);
  }

  // Case 2: Account-level API key with shop_id empty / ALL -> search across all shops in parallel batches
  const shops = await fetchPancakeShops(config);
  if (shops.length === 0) {
    return {
      found: false,
      isDemo: false,
      error: 'Không lấy được danh sách Shop từ Pancake POS. Hãy kiểm tra lại API Key hoặc điền trực tiếp Shop ID.',
    };
  }

  const BATCH_SIZE = 10;
  let fallbackMatch = null;

  for (let i = 0; i < shops.length; i += BATCH_SIZE) {
    const batch = shops.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((shop) => searchSingleShop(baseUrl, shop, apiKey, trackingCode, timeoutMs))
    );

    const exact = results.find((r) => r.order && r.exact);
    if (exact) {
      return mapPancakeOrder(exact.order, exact.shop);
    }

    if (!fallbackMatch) {
      const partial = results.find((r) => r.order);
      if (partial) fallbackMatch = partial;
    }
  }

  if (fallbackMatch) {
    return mapPancakeOrder(fallbackMatch.order, fallbackMatch.shop);
  }

  return {
    found: false,
    isDemo: false,
    error: `Không tìm thấy đơn khớp mã vận đơn trên toàn bộ ${shops.length} Shop Pancake POS.`,
  };
}

export async function testPancakeConnection(config) {
  if (!isPosConfigured(config)) {
    return {
      ok: false,
      message: 'Vui lòng điền API Key Pancake POS trước khi kiểm tra kết nối.',
    };
  }

  const baseUrl = String(config.pancake.base_url || 'https://pos.pages.fm/api/v1').replace(/\/+$/, '');
  const shopId = String(config.pancake.shop_id || '').trim();
  const apiKey = String(config.pancake.api_key).trim();
  const timeoutMs = Number(config.pancake.timeout_ms || 10000);

  // If specific shop_id provided, test that shop
  if (shopId && shopId.toUpperCase() !== 'ALL') {
    const url = `${baseUrl}/shops/${encodeURIComponent(shopId)}/orders?api_key=${encodeURIComponent(
      apiKey
    )}&page_size=1`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          message: `Kết nối Shop #${shopId} thất bại (HTTP ${res.status}). Kiểm tra lại Shop ID / API Key.`,
        };
      }
      const payload = await res.json();
      const total = payload?.total_entries ?? payload?.total ?? (Array.isArray(payload?.data) ? payload.data.length : 0);
      return {
        ok: true,
        message: `Kết nối Pancake POS thành công! Đã đọc dữ liệu Shop #${shopId} (${total} đơn).`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `Không thể kết nối Pancake POS: ${err?.message || 'Lỗi mạng'}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Otherwise test account-level /shops endpoint
  const shops = await fetchPancakeShops(config, { forceRefresh: true });
  if (shops.length > 0) {
    return {
      ok: true,
      shops,
      message: `Kết nối Pancake POS thành công! Phát hiện ${shops.length} Shop — chế độ tự động tra cứu toàn bộ Shop đang sẵn sàng.`,
    };
  }

  return {
    ok: false,
    message: 'Không kết nối được Pancake POS. Vui lòng kiểm tra lại API Key (hoặc điền thêm Shop ID nếu là API Key riêng lẻ).',
  };
}
