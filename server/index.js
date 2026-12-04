import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import {
  ROOT_DIR,
  CONFIG_PATH,
  VAULT_PATH,
  loadConfig,
  saveConfig,
  clearUnlockedConfig,
  hasEncryptedVault,
  needsVaultUnlock,
  isPosConfigured,
  maskSecret,
} from './configLoader.js';
import { decryptVaultFile } from './vault.js';
import { DEMO_ORDERS, renderSampleSvg } from './demoData.js';
import {
  detectCarrier,
  fetchPancakeShops,
  lookupOrderFromPos,
  testPancakeConnection,
} from './pancakeClient.js';
import {
  readScans,
  writeScans,
  findByTrackingCode,
  findByOrderId,
  createScanRecord,
} from './store.js';
import { buildExcelWithImages } from './excelExporter.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  // Sample SVG product images for Demo mode (works offline)
  app.get('/sample-images/:filename', (req, res) => {
    const svg = renderSampleSvg(req.params.filename);
    if (!svg) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(svg);
  });

  // Local custom sound pack inside <project>/sound or packaged resources/sound
  const LOCAL_SOUND_DIR = process.env.APP_SOUND_DIR
    ? path.resolve(process.env.APP_SOUND_DIR)
    : path.join(ROOT_DIR, 'sound');
  const AUDIO_EXTS = new Set(['.wav', '.mp3', '.ogg', '.m4a']);

  function scanLocalSounds(dir, relPrefix = '') {
    if (!fs.existsSync(dir)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        results.push(...scanLocalSounds(full, rel));
      } else if (AUDIO_EXTS.has(path.extname(entry.name).toLowerCase())) {
        const lower = entry.name.toLowerCase();
        let group = 'other';
        if (!relPrefix) group = 'main';
        else if (lower.startsWith('hang_ans')) group = 'ans';
        else if (lower.startsWith('hang_hal')) group = 'hal';
        else if (lower.startsWith('ok_')) group = 'ok';
        else if (lower.startsWith('trung_')) group = 'duplicate';
        else if (lower.startsWith('ngoai_')) group = 'not_found';

        results.push({
          file: rel,
          label: entry.name.replace(/\.[^.]+$/, ''),
          group,
        });
      }
    }
    return results;
  }

  app.get('/api/local-sounds', (_req, res) => {
    try {
      const sounds = scanLocalSounds(LOCAL_SOUND_DIR).sort((a, b) => {
        if (a.group === 'main' && b.group !== 'main') return -1;
        if (b.group === 'main' && a.group !== 'main') return 1;
        return a.file.localeCompare(b.file);
      });
      res.json({ sounds });
    } catch {
      res.json({ sounds: [] });
    }
  });

  app.get('/api/local-sounds/file', (req, res) => {
    const rel = String(req.query?.path || '').replace(/\\/g, '/').trim();
    if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
      res.status(400).send('Invalid sound path');
      return;
    }
    const fullPath = path.resolve(LOCAL_SOUND_DIR, rel);
    if (!fullPath.startsWith(path.resolve(LOCAL_SOUND_DIR) + path.sep)) {
      res.status(403).send('Forbidden');
      return;
    }
    if (!fs.existsSync(fullPath)) {
      res.status(404).send('Sound not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.ogg'
        ? 'audio/ogg'
        : ext === '.m4a'
        ? 'audio/mp4'
        : 'audio/wav';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(fullPath);
  });

  // Built-in Windows Media (.wav) system sounds
  const WIN_MEDIA_DIR = path.join(process.env.WINDIR || 'C:\\Windows', 'Media');
  const POPULAR_WIN_SOUNDS = [
    'Windows Ding.wav',
    'ding.wav',
    'chimes.wav',
    'tada.wav',
    'notify.wav',
    'Windows Notify.wav',
    'Windows Notify Messaging.wav',
    'Windows Hardware Insert.wav',
    'Windows Exclamation.wav',
    'Windows Error.wav',
    'Windows Critical Stop.wav',
    'Windows Foreground.wav',
    'Windows Background.wav',
    'Windows Balloon.wav',
    'Windows Unlock.wav',
    'Windows Hardware Fail.wav',
    'chord.wav',
    'Speech On.wav',
    'Speech Off.wav',
  ];

  app.get('/api/windows-sounds', (_req, res) => {
    try {
      if (!fs.existsSync(WIN_MEDIA_DIR)) {
        res.json({ sounds: [] });
        return;
      }
      const allWav = fs
        .readdirSync(WIN_MEDIA_DIR)
        .filter((f) => f.toLowerCase().endsWith('.wav'));

      const popularSet = new Set(POPULAR_WIN_SOUNDS.map((n) => n.toLowerCase()));
      const popular = POPULAR_WIN_SOUNDS.filter((name) =>
        allWav.some((f) => f.toLowerCase() === name.toLowerCase())
      );
      const others = allWav
        .filter((f) => !popularSet.has(f.toLowerCase()))
        .sort((a, b) => a.localeCompare(b));

      res.json({
        sounds: [...popular, ...others].map((file) => ({
          file,
          label: file.replace(/\.wav$/i, ''),
          popular: popularSet.has(file.toLowerCase()),
        })),
      });
    } catch {
      res.json({ sounds: [] });
    }
  });

  app.get('/api/windows-sounds/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName.toLowerCase().endsWith('.wav')) {
      res.status(400).send('Invalid sound file');
      return;
    }
    const fullPath = path.join(WIN_MEDIA_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).send('Sound not found');
      return;
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(fullPath);
  });

  // System & POS config status
  app.get('/api/config', async (_req, res) => {
    const config = loadConfig();
    const configured = isPosConfigured(config);
    const hasVault = hasEncryptedVault();
    const needsUnlock = needsVaultUnlock(config);
    const shops = configured ? await fetchPancakeShops(config) : [];

    let appVersion = process.env.APP_VERSION || '1.0.0';
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
      if (pkg?.version) appVersion = pkg.version;
    } catch {
      // ignore
    }

    res.json({
      configured,
      hasVault,
      needsUnlock,
      isPackaged: process.env.APP_IS_PACKAGED === '1',
      appVersion,
      mode: configured
        ? 'pos'
        : needsUnlock
        ? 'locked'
        : config.options.use_demo_mode_when_empty
        ? 'demo'
        : 'unconfigured',
      configFilePath: CONFIG_PATH,
      shops,
      pancake: {
        base_url: config.pancake.base_url,
        shop_id: config.pancake.shop_id,
        api_key_masked: maskSecret(config.pancake.api_key),
        has_api_key: Boolean(String(config.pancake.api_key || '').trim()),
        timeout_ms: config.pancake.timeout_ms,
      },
      carriers: config.carriers,
      options: config.options,
    });
  });

  // Unlock encrypted POS API vault using password
  app.post('/api/vault/unlock', async (req, res) => {
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ ok: false, code: 'EMPTY_PASSWORD', error: 'Vui lòng nhập mật khẩu.' });
      return;
    }
    try {
      const decrypted = decryptVaultFile(VAULT_PATH, password);
      saveConfig({
        pancake: decrypted.pancake,
        carriers: decrypted.carriers,
        options: decrypted.options,
      });
      const updated = loadConfig();
      const shops = await fetchPancakeShops(updated, { forceRefresh: true });
      res.json({ ok: true, shopsCount: shops.length });
    } catch (err) {
      if (err?.message === 'INVALID_PASSWORD') {
        res.status(401).json({ ok: false, code: 'INVALID_PASSWORD', error: 'Mật khẩu không đúng.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'VAULT_ERROR', error: err?.message || 'Lỗi mở khóa API.' });
    }
  });

  // Lock API again on packaged machine (removes decrypted config in userData)
  app.post('/api/vault/lock', (_req, res) => {
    clearUnlockedConfig();
    res.json({ ok: true });
  });

  app.put('/api/config', (req, res) => {
    try {
      const body = req.body || {};
      const current = loadConfig();
      const nextPancake = {
        ...current.pancake,
        base_url: body.pancake?.base_url ?? current.pancake.base_url,
        shop_id: body.pancake?.shop_id ?? current.pancake.shop_id,
        timeout_ms: Number(body.pancake?.timeout_ms ?? current.pancake.timeout_ms) || 10000,
        api_key:
          body.pancake &&
          typeof body.pancake.api_key === 'string' &&
          body.pancake.api_key !== '__KEEP_EXISTING__'
            ? body.pancake.api_key
            : current.pancake.api_key,
      };

      const updated = saveConfig({
        pancake: nextPancake,
        carriers: body.carriers || current.carriers,
        options: body.options || current.options,
      });

      const configured = isPosConfigured(updated);
      res.json({
        ok: true,
        configured,
        mode: configured ? 'pos' : updated.options.use_demo_mode_when_empty ? 'demo' : 'unconfigured',
        configFilePath: CONFIG_PATH,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || 'Lỗi lưu cấu hình' });
    }
  });

  app.post('/api/config/test', async (req, res) => {
    const current = loadConfig();
    const body = req.body || {};
    const testConfig = {
      ...current,
      pancake: {
        ...current.pancake,
        base_url: body.base_url ?? current.pancake.base_url,
        shop_id: body.shop_id ?? current.pancake.shop_id,
        api_key:
          typeof body.api_key === 'string' &&
          body.api_key !== '' &&
          body.api_key !== '__KEEP_EXISTING__'
            ? body.api_key
            : current.pancake.api_key,
        timeout_ms: Number(body.timeout_ms ?? current.pancake.timeout_ms) || 10000,
      },
    };
    const result = await testPancakeConnection(testConfig);
    res.json(result);
  });

  app.get('/api/demo-codes', (_req, res) => {
    const codes = DEMO_ORDERS.flatMap((order) =>
      order.trackingCodes.map((code) => ({
        code,
        carrier: code.startsWith('HAL') ? 'HAL' : 'ANS',
        orderId: order.orderId,
        productName: order.items[0]?.name || '',
      }))
    );
    res.json({ codes });
  });

  // List all scans
  app.get('/api/scans', (_req, res) => {
    res.json({ scans: readScans() });
  });

  // Scan a waybill code
  app.post('/api/scan', async (req, res) => {
    const rawCode = String(req.body?.code || '').trim();
    const requestedCarrier = String(req.body?.carrier || 'AUTO').toUpperCase();

    if (!rawCode) {
      res.status(400).json({ error: 'Mã vận đơn không được để trống.' });
      return;
    }

    const config = loadConfig();
    const records = readScans();

    const duplicate = findByTrackingCode(records, rawCode);
    if (duplicate) {
      res.json({
        status: 'duplicate',
        message: `Mã vận đơn ${rawCode} đã được quét trước đó${duplicate.orderId ? ` (Đơn ${duplicate.orderId})` : ''}.`,
        record: duplicate,
        scans: records,
      });
      return;
    }

    const lookupResult = await lookupOrderFromPos(rawCode, config);
    const { carrier, autoGuessed } = detectCarrier(
      rawCode,
      requestedCarrier,
      lookupResult?.partnerName || '',
      config
    );

    if (config.options.merge_same_order && lookupResult?.found && lookupResult.orderId) {
      const existingOrder = findByOrderId(records, lookupResult.orderId);
      if (existingOrder) {
        const targetField = carrier === 'HAL' ? 'halCode' : 'ansCode';
        if (!existingOrder[targetField]) {
          existingOrder[targetField] = rawCode;
          existingOrder.updatedAt = new Date().toISOString();
          if (!existingOrder.images?.length && lookupResult.images?.length) {
            existingOrder.images = lookupResult.images;
          }
          if (!existingOrder.items?.length && lookupResult.items?.length) {
            existingOrder.items = lookupResult.items;
          }
          const reordered = [existingOrder, ...records.filter((r) => r.id !== existingOrder.id)];
          writeScans(reordered);
          res.json({
            status: 'merged',
            carrier,
            message: `Đã ghép thêm mã ${carrier} (${rawCode}) vào đơn ${existingOrder.orderId}.`,
            record: existingOrder,
            scans: reordered,
          });
          return;
        }
      }
    }

    const newRecord = createScanRecord({
      code: rawCode,
      carrier,
      autoGuessed,
      lookupResult,
    });

    const nextRecords = [newRecord, ...records];
    writeScans(nextRecords);

    res.json({
      status: newRecord.matchedPos ? 'matched' : 'not_found',
      carrier,
      message: newRecord.matchedPos
        ? `Khớp đơn ${newRecord.orderId} (${carrier}${newRecord.shopName ? ` · ${newRecord.shopName}` : ''})`
        : `Đã lưu mã ${rawCode} (${carrier}) — chưa tìm thấy trên POS`,
      record: newRecord,
      scans: nextRecords,
    });
  });

  // Update a scan row
  app.patch('/api/scans/:id', (req, res) => {
    const records = readScans();
    const idx = records.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dòng dữ liệu.' });
      return;
    }

    const target = records[idx];
    const body = req.body || {};

    if (body.swapCarrier) {
      const prevAns = target.ansCode;
      target.ansCode = target.halCode;
      target.halCode = prevAns;
      target.carrierAutoGuessed = false;
    } else {
      if (typeof body.orderId === 'string') target.orderId = body.orderId.trim();
      if (typeof body.ansCode === 'string') target.ansCode = body.ansCode.trim();
      if (typeof body.halCode === 'string') target.halCode = body.halCode.trim();
    }
    target.updatedAt = new Date().toISOString();

    records[idx] = target;
    writeScans(records);
    res.json({ ok: true, record: target, scans: records });
  });

  // Re-query Pancake POS for a specific row
  app.post('/api/scans/:id/resync', async (req, res) => {
    const records = readScans();
    const idx = records.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dòng dữ liệu.' });
      return;
    }

    const target = records[idx];
    const codeToLookup = target.ansCode || target.halCode || target.orderId;
    if (!codeToLookup) {
      res.status(400).json({ error: 'Dòng không có mã vận đơn để tra cứu.' });
      return;
    }

    const config = loadConfig();
    const lookupResult = await lookupOrderFromPos(codeToLookup, config);

    if (lookupResult.found) {
      target.orderId = lookupResult.orderId;
      target.posOrderId = lookupResult.posOrderId;
      target.shopId = lookupResult.shopId || '';
      target.shopName = lookupResult.shopName || '';
      target.images = lookupResult.images || [];
      target.items = lookupResult.items || [];
      target.customerName = lookupResult.customerName || '';
      target.customerPhone = lookupResult.customerPhone || '';
      target.orderStatus = lookupResult.orderStatus || '';
      target.partnerName = lookupResult.partnerName || '';
      target.matchedPos = true;
      target.isDemo = Boolean(lookupResult.isDemo);
      target.posError = '';
    } else {
      target.posError = lookupResult.error || 'Không tìm thấy trên POS';
    }
    target.updatedAt = new Date().toISOString();

    records[idx] = target;
    writeScans(records);

    res.json({ ok: true, matched: target.matchedPos, record: target, scans: records });
  });

  // Delete one scan
  app.delete('/api/scans/:id', (req, res) => {
    const records = readScans();
    const next = records.filter((r) => r.id !== req.params.id);
    writeScans(next);
    res.json({ ok: true, scans: next });
  });

  // Clear all scans
  app.delete('/api/scans', (_req, res) => {
    writeScans([]);
    res.json({ ok: true, scans: [] });
  });

  // Export Excel (.xlsx) with embedded product images inside cells
  app.post('/api/export-excel', async (req, res) => {
    try {
      const records = Array.isArray(req.body?.scans) ? req.body.scans : readScans();
      const lang = req.body?.lang === 'lo' ? 'lo' : 'vi';
      const xlsxBuffer = await buildExcelWithImages(records, lang);

      const now = new Date();
      const stamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
        '_',
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0'),
      ].join('');

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Scan_Hang_Hong_${stamp}.xlsx"`
      );
      res.send(xlsxBuffer);
    } catch (err) {
      console.error('[Export Excel] Error:', err);
      res.status(500).json({ error: err?.message || 'Lỗi tạo file Excel kèm ảnh' });
    }
  });

  // Serve built frontend
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

export function startServer(preferredPort = Number(process.env.PORT || 3000)) {
  const app = createApp();
  return new Promise((resolve, reject) => {
    const server = app.listen(preferredPort, '127.0.0.1', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : preferredPort;
      const config = loadConfig();
      const modeLabel = isPosConfigured(config) ? 'KET NOI PANCAKE POS' : 'CHE DO DEMO (Chua dien API)';
      console.log(`[Scan Hang Hoan] Server dang chay tai http://127.0.0.1:${actualPort}`);
      console.log(`[Scan Hang Hoan] Trang thai: ${modeLabel}`);
      console.log(`[Scan Hang Hoan] File API:   ${CONFIG_PATH}`);
      resolve({ server, port: actualPort });
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        // Fallback to any free local port so desktop app never fails on port conflict
        const fallback = app.listen(0, '127.0.0.1', () => {
          const addr = fallback.address();
          const actualPort = typeof addr === 'object' && addr ? addr.port : preferredPort;
          resolve({ server: fallback, port: actualPort });
        });
        fallback.on('error', reject);
      } else {
        reject(err);
      }
    });
  });
}

// Allow direct CLI execution (`node server/index.js`)
const isDirectRun =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  startServer();
}
