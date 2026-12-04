import ExcelJS from 'exceljs';

const POS_STATUS_MAP = {
  new: { vi: 'Đơn mới', lo: 'ອໍເດີໃໝ່' },
  submitted: { vi: 'Đã xác nhận', lo: 'ຢືນຢັນແລ້ວ' },
  confirmed: { vi: 'Đã xác nhận', lo: 'ຢືນຢັນແລ້ວ' },
  waitting: { vi: 'Chờ xác nhận', lo: 'ລໍຖ້າຢືນຢັນ' },
  waiting: { vi: 'Chờ xác nhận', lo: 'ລໍຖ້າຢືນຢັນ' },
  wait_submit: { vi: 'Chờ gửi hàng', lo: 'ລໍຖ້າສົ່ງ' },
  waiting_for_goods: { vi: 'Chờ lấy hàng', lo: 'ລໍຖ້າຮັບສິນຄ້າ' },
  packing: { vi: 'Đang đóng gói', lo: 'ກຳລັງແພັກສິນຄ້າ' },
  printed: { vi: 'Đã in đơn', lo: 'ພິມໃບບິນແລ້ວ' },
  shipped: { vi: 'Đã gửi hàng', lo: 'ຈັດສົ່ງແລ້ວ' },
  shipping: { vi: 'Đang giao hàng', lo: 'ກຳລັງຈັດສົ່ງ' },
  delivering: { vi: 'Đang giao hàng', lo: 'ກຳລັງຈັດສົ່ງ' },
  delivered: { vi: 'Đã giao hàng', lo: 'ສົ່ງສຳເລັດແລ້ວ' },
  received_money: { vi: 'Đã thu tiền', lo: 'ຮັບເງິນແລ້ວ' },
  returning: { vi: 'Đang hoàn hàng', lo: 'ກຳລັງຕີກັບ' },
  waiting_for_return: { vi: 'Chờ hoàn hàng', lo: 'ລໍຖ້າຕີກັບ' },
  returned: { vi: 'Đã hoàn hàng', lo: 'ຕີກັບແລ້ວ' },
  part_returned: { vi: 'Hoàn một phần', lo: 'ຕີກັບບາງສ່ວນ' },
  canceled: { vi: 'Đã hủy', lo: 'ຍົກເລີກແລ້ວ' },
  cancelled: { vi: 'Đã hủy', lo: 'ຍົກເລີກແລ້ວ' },
  deleted: { vi: 'Đã xóa', lo: 'ລຶບແລ້ວ' },
  pending: { vi: 'Chờ xử lý', lo: 'ລໍຖ້າດຳເນີນການ' },
};

const LABELS = {
  vi: {
    sheet: 'HangHong_ANS_HAL',
    no: 'STT',
    order: 'Mã đơn hàng',
    ans: 'ANS (Mã vận đơn)',
    hal: 'HAL (Mã vận đơn)',
    image: 'Ảnh',
    products: 'Sản phẩm',
    shop: 'Cửa hàng',
    customer: 'Khách hàng',
    status: 'Trạng thái POS',
    time: 'Thời gian quét',
    unmatched: 'Chưa khớp POS',
    matchedFallback: 'Đã khớp POS',
  },
  lo: {
    sheet: 'HangHong_ANS_HAL',
    no: 'ລຳດັບ',
    order: 'ລະຫັດອໍເດີ',
    ans: 'ANS (ເລກພັດສະດຸ)',
    hal: 'HAL (ເລກພັດສະດຸ)',
    image: 'ຮູບພາບ',
    products: 'ສິນຄ້າ',
    shop: 'ຮ້ານຄ້າ',
    customer: 'ລູກຄ້າ',
    status: 'ສະຖານະ POS',
    time: 'ເວລາສະແກນ',
    unmatched: 'ບໍ່ພົບໃນ POS',
    matchedFallback: 'ພົບໃນ POS',
  },
};

function translateStatus(raw, lang) {
  const str = String(raw || '').trim();
  if (!str) return '';
  const key = str.toLowerCase().replace(/^trạng thái\s*#?/i, '').trim();
  return POS_STATUS_MAP[key]?.[lang] || str;
}

function detectImageExtension(buf, contentType = '', url = '') {
  if (buf.length >= 4) {
    // PNG magic: 89 50 4E 47
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return 'png';
    }
    // JPEG magic: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return 'jpeg';
    }
    // GIF magic: 47 49 46 38
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
      return 'gif';
    }
  }
  const ct = String(contentType).toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpeg';
  if (ct.includes('gif')) return 'gif';
  const lowerUrl = String(url).toLowerCase();
  if (lowerUrl.endsWith('.png')) return 'png';
  if (lowerUrl.endsWith('.jpg') || lowerUrl.endsWith('.jpeg')) return 'jpeg';
  return null;
}

async function fetchImageBuffer(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    const ext = detectImageExtension(buf, res.headers.get('content-type') || '', url);
    if (!ext) return null;
    return { buffer: buf, extension: ext };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function formatTime(iso, lang) {
  try {
    return new Date(iso).toLocaleString(lang === 'lo' ? 'lo-LA' : 'vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return String(iso || '');
  }
}

export async function buildExcelWithImages(records, lang = 'vi') {
  const safeLang = lang === 'lo' ? 'lo' : 'vi';
  const t = LABELS[safeLang];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Scan Hàng Hỏng — ANS & HAL';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(t.sheet, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  // Columns: STT | Mã đơn hàng | ANS | HAL | Ảnh | Sản phẩm | Cửa hàng | Khách hàng | Trạng thái | Thời gian
  sheet.columns = [
    { header: t.no, key: 'no', width: 7 },
    { header: t.order, key: 'order', width: 17 },
    { header: t.ans, key: 'ans', width: 22 },
    { header: t.hal, key: 'hal', width: 22 },
    { header: t.image, key: 'image', width: 17 },
    { header: t.products, key: 'products', width: 38 },
    { header: t.shop, key: 'shop', width: 20 },
    { header: t.customer, key: 'customer', width: 22 },
    { header: t.status, key: 'status', width: 18 },
    { header: t.time, key: 'time', width: 22 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14171A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF14171A' } },
      bottom: { style: 'thin', color: { argb: 'FF14171A' } },
      left: { style: 'thin', color: { argb: 'FF2E343B' } },
      right: { style: 'thin', color: { argb: 'FF2E343B' } },
    };
  });

  // Download primary product images in parallel (batch of 8)
  const imageResults = new Array(records.length).fill(null);
  const BATCH = 8;
  for (let i = 0; i < records.length; i += BATCH) {
    const slice = records.slice(i, i + BATCH);
    const fetched = await Promise.all(
      slice.map((rec) => {
        const firstImg = Array.isArray(rec.images) ? rec.images[0] : '';
        return fetchImageBuffer(firstImg);
      })
    );
    fetched.forEach((img, offset) => {
      imageResults[i + offset] = img;
    });
  }

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };

  records.forEach((rec, idx) => {
    const rowNumber = idx + 2;
    const productsSummary = Array.isArray(rec.items)
      ? rec.items
          .map((item) => `${item.name}${item.quantity > 1 ? ` (x${item.quantity})` : ''}`)
          .join('\n')
      : '';

    const statusLabel = rec.matchedPos
      ? translateStatus(rec.orderStatus, safeLang) || t.matchedFallback
      : t.unmatched;

    const imgData = imageResults[idx];
    const fallbackImgText = !imgData && rec.images?.[0] ? rec.images[0] : '';

    const row = sheet.addRow({
      no: idx + 1,
      order: rec.orderId || t.unmatched,
      ans: rec.ansCode || '',
      hal: rec.halCode || '',
      image: fallbackImgText,
      products: productsSummary,
      shop: rec.shopName || '',
      customer: rec.customerName || '',
      status: statusLabel,
      time: formatTime(rec.scannedAt, safeLang),
    });

    // Tall row when image is embedded so the photo fits cleanly inside the cell
    row.height = imgData ? 84 : 28;

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF14171A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber === 1 || colNumber === 5 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = thinBorder;

      if (colNumber === 2) {
        cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FF14171A' } };
      } else if (colNumber === 3 && rec.ansCode) {
        cell.font = { name: 'Consolas', size: 10, bold: true, color: { argb: 'FF1D4ED8' } };
      } else if (colNumber === 4 && rec.halCode) {
        cell.font = { name: 'Consolas', size: 10, bold: true, color: { argb: 'FFC2410C' } };
      }
    });

    if (imgData) {
      const imageId = workbook.addImage({
        buffer: imgData.buffer,
        extension: imgData.extension,
      });
      // Column 5 (0-based index 4), centered cleanly inside row (rowNumber - 1)
      sheet.addImage(imageId, {
        tl: { col: 4.12, row: rowNumber - 1 + 0.08 },
        ext: { width: 96, height: 96 },
        editAs: 'oneCell',
      });
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
