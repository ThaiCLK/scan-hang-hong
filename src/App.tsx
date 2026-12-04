import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScanBarcode, Settings2, Volume2, VolumeX } from 'lucide-react';
import type {
  CarrierMode,
  ConfigResponse,
  DemoCode,
  ScanFeedback,
  ScanRecord,
  UpdaterStatusPayload,
} from './types';
import { TRANSLATIONS, type Lang } from './i18n';
import {
  loadSoundSettings,
  playScanSound,
  saveSoundSettings,
  type SoundSettings,
} from './utils/sound';
import { ScannerDock } from './components/ScannerDock';
import { ScanTable } from './components/ScanTable';
import { ImageLightbox } from './components/ImageLightbox';
import { ConfigModal } from './components/ConfigModal';
import { SoundPopover } from './components/SoundPopover';
import { UnlockScreen } from './components/UnlockScreen';
import { UpdateBanner } from './components/UpdateBanner';

const LANG_STORAGE_KEY = 'scan-hang-hong-lang';

function readInitialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'lo' || saved === 'vi') return saved;
  } catch {
    // ignore storage errors
  }
  return 'vi';
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>(readInitialLang);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [demoCodes, setDemoCodes] = useState<DemoCode[]>([]);

  const [carrierMode, setCarrierMode] = useState<CarrierMode>('AUTO');
  const [inputValue, setInputValue] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [focusLocked, setFocusLocked] = useState(true);
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(loadSoundSettings);
  const [soundPopoverOpen, setSoundPopoverOpen] = useState(false);
  const soundAnchorRef = useRef<HTMLDivElement>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const [lightboxState, setLightboxState] = useState<{
    record: ScanRecord | null;
    index: number;
  }>({ record: null, index: 0 });
  const [configModalOpen, setConfigModalOpen] = useState(false);

  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatusPayload | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  const t = TRANSLATIONS[lang];

  const handleSoundSettingsChange = (next: SoundSettings) => {
    setSoundSettings(next);
    saveSoundSettings(next);
  };

  const handleLangChange = (next: Lang) => {
    setLang(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    document.documentElement.lang = next;
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const fetchInitialData = useCallback(async () => {
    try {
      const [cfgRes, scansRes, demoRes] = await Promise.all([
        fetch('/api/config'),
        fetch('/api/scans'),
        fetch('/api/demo-codes'),
      ]);
      if (cfgRes.ok) {
        const cfg: ConfigResponse = await cfgRes.json();
        setConfig(cfg);
      }
      if (scansRes.ok) {
        const data = await scansRes.json();
        const list: ScanRecord[] = Array.isArray(data.scans) ? data.scans : [];
        setScans(list);
        if (list.length > 0) {
          setActiveId((prev) => prev || list[0].id);
        }
      }
      if (demoRes.ok) {
        const d = await demoRes.json();
        setDemoCodes(Array.isArray(d.codes) ? d.codes : []);
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu khởi tạo:', err);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    const bridge = window.desktopUpdater;
    if (!bridge) return;
    bridge
      .getInfo()
      .then((info) => {
        if (info?.status) setUpdaterStatus(info.status);
      })
      .catch(() => {});
    const unsubscribe = bridge.onStatus((payload) => {
      setUpdaterStatus(payload);
      if (payload.state === 'available' || payload.state === 'downloaded') {
        setUpdateBannerDismissed(false);
      }
    });
    return unsubscribe;
  }, []);

  const activeRecord = scans.find((r) => r.id === activeId) || scans[0] || null;

  const handleSubmitCode = async (rawCode: string, explicitCarrier?: CarrierMode) => {
    const code = rawCode.trim();
    if (!code) return;

    setIsScanning(true);
    setInputValue('');

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          carrier: explicitCarrier || carrierMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        playScanSound('error', soundSettings);
        setFeedback({
          type: 'error',
          message: data.error || t.fbScanError,
          code,
          timestamp: Date.now(),
        });
        return;
      }

      if (Array.isArray(data.scans)) {
        setScans(data.scans);
      }
      if (data.record?.id) {
        setActiveId(data.record.id);
      }

      const status = data.status as ScanFeedback['type'];
      const rec: ScanRecord | undefined = data.record;
      const carrier: 'ANS' | 'HAL' =
        data.carrier === 'HAL' || rec?.halCode === code ? 'HAL' : 'ANS';

      let localizedMsg = data.message as string;
      if (status === 'matched' && rec) {
        localizedMsg = t.fbMatched(rec.orderId, carrier, rec.shopName);
      } else if (status === 'merged' && rec) {
        localizedMsg = t.fbMerged(carrier, code, rec.orderId);
      } else if (status === 'duplicate') {
        localizedMsg = t.fbDuplicate(code, rec?.orderId);
      } else if (status === 'not_found') {
        localizedMsg = t.fbNotFound(code, carrier);
      }

      playScanSound(status, soundSettings, { carrier });
      setFeedback({
        type: status,
        message: localizedMsg,
        code,
        timestamp: Date.now(),
      });
    } catch {
      playScanSound('error', soundSettings);
      setFeedback({
        type: 'error',
        message: t.fbNetworkError,
        code,
        timestamp: Date.now(),
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleSwapCarrier = async (id: string) => {
    const res = await fetch(`/api/scans/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ swapCarrier: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.scans)) setScans(data.scans);
    }
  };

  const handleResyncPos = async (id: string) => {
    setResyncingId(id);
    try {
      const res = await fetch(`/api/scans/${id}/resync`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.scans)) setScans(data.scans);
        if (data.record?.id) setActiveId(data.record.id);
        playScanSound(data.matched ? 'matched' : 'not_found', soundSettings);
      }
    } finally {
      setResyncingId(null);
    }
  };

  const handleDeleteRow = async (id: string) => {
    const res = await fetch(`/api/scans/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.scans)) {
        setScans(data.scans);
        if (activeId === id) {
          setActiveId(data.scans[0]?.id || null);
        }
      }
    }
  };

  const handleClearAll = async () => {
    const res = await fetch('/api/scans', { method: 'DELETE' });
    if (res.ok) {
      setScans([]);
      setActiveId(null);
      setFeedback(null);
    }
  };

  const isDemoMode = config?.mode === 'demo';
  const modalOpen = configModalOpen || soundPopoverOpen || Boolean(lightboxState.record);

  const selectedShopName =
    config?.pancake.shop_id
      ? config.shops?.find((s) => s.id === config.pancake.shop_id)?.name ||
        `Shop ${config.pancake.shop_id}`
      : '';

  if (config?.needsUnlock) {
    return (
      <UnlockScreen
        lang={lang}
        onLangChange={handleLangChange}
        onUnlocked={fetchInitialData}
      />
    );
  }

  return (
    <div className="app-shell">
      <UpdateBanner
        lang={lang}
        status={updaterStatus}
        dismissed={updateBannerDismissed}
        onDismiss={() => setUpdateBannerDismissed(true)}
        onDownload={() => window.desktopUpdater?.downloadUpdate()}
        onInstall={() => window.desktopUpdater?.quitAndInstall()}
      />

      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <ScanBarcode size={19} />
            </div>
            <div className="brand-text">
              <h1>{t.appName}</h1>
              <span className="brand-sub">{t.appSubtitle}</span>
            </div>
          </div>

          <div className="topbar-controls">
            <div className="lang-switcher" role="group" aria-label="Ngôn ngữ / ພາສາ">
              <button
                type="button"
                className={`lang-btn ${lang === 'vi' ? 'is-active' : ''}`}
                onClick={() => handleLangChange('vi')}
              >
                Tiếng Việt
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === 'lo' ? 'is-active' : ''}`}
                onClick={() => handleLangChange('lo')}
              >
                ພາສາລາວ
              </button>
            </div>

            <button
              type="button"
              className={`pos-status-pill ${
                config?.configured ? 'is-live' : isDemoMode ? 'is-demo' : 'is-off'
              }`}
              onClick={() => setConfigModalOpen(true)}
              title={t.posStatusTitle}
            >
              <span className="status-indicator" />
              <span>
                {config?.configured
                  ? selectedShopName
                    ? t.posConnectedOne(selectedShopName)
                    : t.posConnectedAll(config.shops?.length || 0)
                  : isDemoMode
                  ? t.posDemoMode
                  : t.posUnconfigured}
              </span>
              <Settings2 size={14} style={{ opacity: 0.7 }} />
            </button>

            <div className="sound-anchor" ref={soundAnchorRef}>
              <button
                type="button"
                className={`topbar-icon-btn ${soundPopoverOpen ? 'is-active' : ''} ${
                  !soundSettings.enabled ? 'is-muted' : ''
                }`}
                onClick={() => setSoundPopoverOpen((o) => !o)}
                title={soundSettings.enabled ? t.soundOnTitle : t.soundOffTitle}
                aria-label={soundSettings.enabled ? t.soundOnTitle : t.soundOffTitle}
                aria-expanded={soundPopoverOpen}
              >
                {soundSettings.enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>

              <SoundPopover
                lang={lang}
                open={soundPopoverOpen}
                settings={soundSettings}
                onChange={handleSoundSettingsChange}
                onClose={() => setSoundPopoverOpen(false)}
                anchorRef={soundAnchorRef}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="workspace">
        <ScannerDock
          lang={lang}
          carrierMode={carrierMode}
          onCarrierModeChange={setCarrierMode}
          inputValue={inputValue}
          onInputChange={setInputValue}
          onSubmitCode={handleSubmitCode}
          isScanning={isScanning}
          focusLocked={focusLocked}
          onToggleFocusLock={() => setFocusLocked((l) => !l)}
          modalOpen={modalOpen}
          feedback={feedback}
          activeRecord={activeRecord}
          onOpenLightbox={(record, idx = 0) => setLightboxState({ record, index: idx })}
          isDemoMode={isDemoMode}
          demoCodes={demoCodes}
        />

        <ScanTable
          lang={lang}
          scans={scans}
          activeId={activeRecord?.id || null}
          onSelectRecord={(rec) => setActiveId(rec.id)}
          onOpenLightbox={(record, idx = 0) => setLightboxState({ record, index: idx })}
          onSwapCarrier={handleSwapCarrier}
          onResyncPos={handleResyncPos}
          onDeleteRow={handleDeleteRow}
          onClearAll={handleClearAll}
          resyncingId={resyncingId}
        />
      </main>

      <ImageLightbox
        lang={lang}
        record={lightboxState.record}
        initialIndex={lightboxState.index}
        onClose={() => setLightboxState({ record: null, index: 0 })}
      />

      <ConfigModal
        lang={lang}
        open={configModalOpen}
        config={config}
        onClose={() => setConfigModalOpen(false)}
        onSaved={fetchInitialData}
      />
    </div>
  );
};
