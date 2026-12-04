import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { USER_DATA_DIR } from './configLoader.js';

const DATA_DIR = path.join(USER_DATA_DIR, 'data');
const SCANS_FILE = path.join(DATA_DIR, 'scans.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SCANS_FILE)) {
    fs.writeFileSync(SCANS_FILE, '[]\n', 'utf8');
  }
}

export function readScans() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(SCANS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeScans(records) {
  ensureDataFile();
  fs.writeFileSync(SCANS_FILE, JSON.stringify(records, null, 2) + '\n', 'utf8');
}

export function findByTrackingCode(records, code) {
  const target = String(code || '').trim().toUpperCase();
  if (!target) return null;
  return (
    records.find(
      (r) =>
        (r.ansCode && r.ansCode.trim().toUpperCase() === target) ||
        (r.halCode && r.halCode.trim().toUpperCase() === target)
    ) || null
  );
}

export function findByOrderId(records, orderId) {
  const target = String(orderId || '').trim().toUpperCase();
  if (!target) return null;
  return records.find((r) => r.orderId && r.orderId.trim().toUpperCase() === target) || null;
}

export function createScanRecord({ code, carrier, autoGuessed, lookupResult }) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    orderId: lookupResult?.found ? lookupResult.orderId : '',
    posOrderId: lookupResult?.found ? lookupResult.posOrderId : '',
    shopId: lookupResult?.found ? lookupResult.shopId || '' : '',
    shopName: lookupResult?.found ? lookupResult.shopName || '' : '',
    ansCode: carrier === 'ANS' ? code : '',
    halCode: carrier === 'HAL' ? code : '',
    images: lookupResult?.found ? lookupResult.images || [] : [],
    items: lookupResult?.found ? lookupResult.items || [] : [],
    customerName: lookupResult?.found ? lookupResult.customerName || '' : '',
    customerPhone: lookupResult?.found ? lookupResult.customerPhone || '' : '',
    orderStatus: lookupResult?.found ? lookupResult.orderStatus || '' : '',
    partnerName: lookupResult?.found ? lookupResult.partnerName || '' : '',
    matchedPos: Boolean(lookupResult?.found),
    isDemo: Boolean(lookupResult?.isDemo),
    posError: lookupResult?.found ? '' : lookupResult?.error || 'Không tìm thấy đơn trên POS',
    carrierAutoGuessed: Boolean(autoGuessed),
    scannedAt: now,
    updatedAt: now,
  };
}
