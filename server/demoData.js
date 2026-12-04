export const DEMO_ORDERS = [
  {
    trackingCodes: ['ANS88204192'],
    carrier: 'ANS',
    orderId: 'DH-260501',
    posOrderId: '98260501',
    customerName: 'Nguyễn Minh Quân',
    customerPhone: '0903 482 119',
    orderStatus: 'Đang hoàn hàng',
    partnerName: 'Nhà xe ANS',
    items: [
      {
        name: 'Áo Khoác Bomber Gió 2 Lớp — Đen / Size L',
        sku: 'AKB-DEN-L',
        quantity: 1,
        images: ['/sample-images/bomber-den.svg', '/sample-images/bomber-detail.svg'],
      },
    ],
  },
  {
    trackingCodes: ['HAL55019384'],
    carrier: 'HAL',
    orderId: 'DH-260502',
    posOrderId: '98260502',
    customerName: 'Trần Thị Thu Hà',
    customerPhone: '0987 210 664',
    orderStatus: 'Hoàn về kho',
    partnerName: 'Nhà xe HAL',
    items: [
      {
        name: 'Giày Sneaker Da Trắng Cổ Thấp — Size 41',
        sku: 'SNK-TRANG-41',
        quantity: 1,
        images: ['/sample-images/sneaker-trang.svg'],
      },
    ],
  },
  {
    trackingCodes: ['ANS88204195', 'HAL55019390'],
    carrier: 'ANS',
    orderId: 'DH-260503',
    posOrderId: '98260503',
    customerName: 'Lê Hoàng Nam',
    customerPhone: '0912 889 341',
    orderStatus: 'Đang hoàn hàng',
    partnerName: 'Nhà xe ANS / HAL',
    items: [
      {
        name: 'Túi Đeo Chéo Canvas Chống Nước — Xanh Rêu',
        sku: 'TDC-REU-01',
        quantity: 2,
        images: ['/sample-images/tui-canvas.svg'],
      },
      {
        name: 'Ví Da Mini Gập Đôi — Nâu Bò',
        sku: 'VDM-NAU-02',
        quantity: 1,
        images: ['/sample-images/vi-da.svg'],
      },
    ],
  },
  {
    trackingCodes: ['ANS88204208'],
    carrier: 'ANS',
    orderId: 'DH-260504',
    posOrderId: '98260504',
    customerName: 'Phạm Quốc Bảo',
    customerPhone: '0938 112 705',
    orderStatus: 'Hàng hoàn hư vỏ',
    partnerName: 'Nhà xe ANS',
    items: [
      {
        name: 'Bình Giữ Nhiệt Inox 304 750ml — Bạc Nhám',
        sku: 'BGN-750-BAC',
        quantity: 1,
        images: ['/sample-images/binh-giu-nhiet.svg'],
      },
    ],
  },
  {
    trackingCodes: ['HAL55019412'],
    carrier: 'HAL',
    orderId: 'DH-260505',
    posOrderId: '98260505',
    customerName: 'Vũ Ngọc Ánh',
    customerPhone: '0976 540 882',
    orderStatus: 'Hoàn về kho',
    partnerName: 'Nhà xe HAL',
    items: [
      {
        name: 'Set 3 Áo Thun Cotton Compact — Trắng/Đen/Xám (XL)',
        sku: 'ATC-SET3-XL',
        quantity: 1,
        images: ['/sample-images/ao-thun-set.svg'],
      },
    ],
  },
];

export function lookupDemoOrder(code) {
  const normalized = String(code || '').trim().toUpperCase();
  const found = DEMO_ORDERS.find(
    (o) =>
      o.trackingCodes.some((tc) => tc.toUpperCase() === normalized) ||
      o.orderId.toUpperCase() === normalized
  );
  if (!found) return null;

  const images = Array.from(new Set(found.items.flatMap((it) => it.images)));
  return {
    found: true,
    isDemo: true,
    orderId: found.orderId,
    posOrderId: found.posOrderId,
    customerName: found.customerName,
    customerPhone: found.customerPhone,
    orderStatus: found.orderStatus,
    partnerName: found.partnerName,
    items: found.items,
    images,
  };
}

const SAMPLE_SVGS = {
  'bomber-den.svg': {
    bg: '#1E242B',
    accent: '#4B5563',
    badge: 'AKB-DEN-L',
    title: 'Áo Khoác Bomber Đen',
    sub: '2 Lớp Chống Gió · Size L',
    icon: `<path d="M125 96 L158 84 L175 102 L192 84 L225 96 L248 158 L222 166 L212 132 L212 224 L138 224 L138 132 L128 166 L102 158 Z" fill="#111827" stroke="#9CA3AF" stroke-width="4" stroke-linejoin="round"/><line x1="175" y1="102" x2="175" y2="224" stroke="#6B7280" stroke-width="3" stroke-dasharray="6 4"/>`,
  },
  'bomber-detail.svg': {
    bg: '#272E36',
    accent: '#64748B',
    badge: 'CHI TIẾT VẢI',
    title: 'Mặt Sau & Khóa Kéo',
    sub: 'Vải Dù Trượt Nước',
    icon: `<rect x="115" y="92" width="120" height="130" rx="14" fill="#18202A" stroke="#94A3B8" stroke-width="4"/><line x1="175" y1="92" x2="175" y2="222" stroke="#E2E8F0" stroke-width="4"/><rect x="167" y="138" width="16" height="26" rx="4" fill="#E2E8F0"/>`,
  },
  'sneaker-trang.svg': {
    bg: '#E8EEF5',
    accent: '#1D4ED8',
    badge: 'SNK-TRANG-41',
    title: 'Sneaker Da Trắng',
    sub: 'Cổ Thấp · Đế Cao Su · 41',
    icon: `<path d="M90 198 C94 176 116 172 132 162 L156 126 L186 150 C206 164 236 168 260 182 C268 187 268 202 256 206 L98 206 C90 206 88 203 90 198 Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="4" stroke-linejoin="round"/><line x1="100" y1="196" x2="258" y2="196" stroke="#CBD5E1" stroke-width="4"/><line x1="152" y1="146" x2="172" y2="156" stroke="#1D4ED8" stroke-width="4" stroke-linecap="round"/><line x1="144" y1="158" x2="164" y2="168" stroke="#1D4ED8" stroke-width="4" stroke-linecap="round"/>`,
  },
  'tui-canvas.svg': {
    bg: '#E7EFEA',
    accent: '#2F6F4E',
    badge: 'TDC-REU-01',
    title: 'Túi Canvas Xanh Rêu',
    sub: 'Chống Nước · Đeo Chéo',
    icon: `<path d="M135 122 C135 90 215 90 215 122" fill="none" stroke="#1F4D36" stroke-width="5"/><rect x="112" y="122" width="126" height="98" rx="14" fill="#2F6F4E" stroke="#1B4332" stroke-width="4"/><rect x="128" y="148" width="94" height="44" rx="8" fill="#3B845E" stroke="#D8F3DC" stroke-width="2.5"/><circle cx="175" cy="170" r="5" fill="#FDE68A"/>`,
  },
  'vi-da.svg': {
    bg: '#F3EAE2',
    accent: '#9A3412',
    badge: 'VDM-NAU-02',
    title: 'Ví Da Mini Nâu Bò',
    sub: 'Da Bò Sáp · Gập Đôi',
    icon: `<rect x="108" y="114" width="134" height="92" rx="12" fill="#9A4A24" stroke="#5C2810" stroke-width="4"/><rect x="184" y="144" width="58" height="32" rx="8" fill="#B45A2D" stroke="#5C2810" stroke-width="3"/><circle cx="202" cy="160" r="5" fill="#FDE68A"/>`,
  },
  'binh-giu-nhiet.svg': {
    bg: '#ECEFF3',
    accent: '#334155',
    badge: 'BGN-750-BAC',
    title: 'Bình Giữ Nhiệt 750ml',
    sub: 'Inox 304 · Màu Bạc Nhám',
    icon: `<rect x="155" y="76" width="40" height="22" rx="5" fill="#334155"/><rect x="148" y="96" width="54" height="14" rx="4" fill="#64748B"/><rect x="140" y="108" width="70" height="122" rx="14" fill="#CBD5E1" stroke="#334155" stroke-width="4"/><line x1="154" y1="124" x2="154" y2="214" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.7"/>`,
  },
  'ao-thun-set.svg': {
    bg: '#F2EFEA',
    accent: '#C2410C',
    badge: 'ATC-SET3-XL',
    title: 'Set 3 Áo Thun Cotton',
    sub: 'Trắng / Đen / Xám · XL',
    icon: `<rect x="100" y="108" width="66" height="86" rx="8" fill="#FFFFFF" stroke="#94A3B8" stroke-width="3"/><rect x="142" y="122" width="66" height="86" rx="8" fill="#94A3B8" stroke="#475569" stroke-width="3"/><rect x="184" y="136" width="66" height="86" rx="8" fill="#1E293B" stroke="#0F172A" stroke-width="3"/>`,
  },
};

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderSampleSvg(filename) {
  const item = SAMPLE_SVGS[filename];
  if (!item) return null;
  const darkBg = item.bg.startsWith('#1') || item.bg.startsWith('#2');
  const textColor = darkBg ? '#F8FAFC' : '#0F172A';
  const subColor = darkBg ? '#CBD5E1' : '#475569';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="350" height="350" viewBox="0 0 350 350">
  <rect width="350" height="350" fill="${item.bg}"/>
  <rect x="16" y="16" width="318" height="318" rx="16" fill="none" stroke="${darkBg ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}" stroke-width="2"/>
  <rect x="28" y="28" width="126" height="28" rx="6" fill="${item.accent}"/>
  <text x="91" y="47" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escapeXml(item.badge)}</text>
  ${item.icon}
  <text x="175" y="274" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="700" fill="${textColor}" text-anchor="middle">${escapeXml(item.title)}</text>
  <text x="175" y="298" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="500" fill="${subColor}" text-anchor="middle">${escapeXml(item.sub)}</text>
</svg>`;
}
