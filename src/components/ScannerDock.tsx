import React, { useEffect, useRef } from 'react';
import {
  Barcode,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  Unlock,
  Package,
  ZoomIn,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { CarrierMode, DemoCode, ScanFeedback, ScanRecord } from '../types';
import { TRANSLATIONS, translatePosStatus, type Lang } from '../i18n';

interface ScannerDockProps {
  lang: Lang;
  carrierMode: CarrierMode;
  onCarrierModeChange: (mode: CarrierMode) => void;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSubmitCode: (code: string, explicitCarrier?: CarrierMode) => void;
  isScanning: boolean;
  focusLocked: boolean;
  onToggleFocusLock: () => void;
  modalOpen: boolean;
  feedback: ScanFeedback | null;
  activeRecord: ScanRecord | null;
  onOpenLightbox: (record: ScanRecord, imageIndex?: number) => void;
  isDemoMode: boolean;
  demoCodes: DemoCode[];
}

export const ScannerDock: React.FC<ScannerDockProps> = ({
  lang,
  carrierMode,
  onCarrierModeChange,
  inputValue,
  onInputChange,
  onSubmitCode,
  isScanning,
  focusLocked,
  onToggleFocusLock,
  modalOpen,
  feedback,
  activeRecord,
  onOpenLightbox,
  isDemoMode,
  demoCodes,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!focusLocked || modalOpen) return;
    inputRef.current?.focus();

    const handleGlobalKey = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === 'F1') {
        e.preventDefault();
        onCarrierModeChange('AUTO');
        inputRef.current?.focus();
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        onCarrierModeChange('ANS');
        inputRef.current?.focus();
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        onCarrierModeChange('HAL');
        inputRef.current?.focus();
        return;
      }

      const activeTag = document.activeElement?.tagName;
      const isOtherInput =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      if (!isOtherInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [focusLocked, modalOpen, onCarrierModeChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned || isScanning) return;
    onSubmitCode(cleaned);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const translatedStatus = activeRecord ? translatePosStatus(activeRecord.orderStatus, lang) : '';

  return (
    <section className="intake-dock" aria-label={t.spotlightMatched}>
      <div className="scanner-console">
        <div className="console-head">
          <div className="carrier-switcher" role="radiogroup">
            <button
              type="button"
              role="radio"
              aria-checked={carrierMode === 'AUTO'}
              className={`carrier-pill ${carrierMode === 'AUTO' ? 'is-active is-auto' : ''}`}
              onClick={() => {
                onCarrierModeChange('AUTO');
                inputRef.current?.focus();
              }}
            >
              <span className="pill-label">{t.autoDetect}</span>
              <kbd>F1</kbd>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={carrierMode === 'ANS'}
              className={`carrier-pill ${carrierMode === 'ANS' ? 'is-active is-ans' : ''}`}
              onClick={() => {
                onCarrierModeChange('ANS');
                inputRef.current?.focus();
              }}
            >
              <span className="carrier-dot dot-ans" />
              <span className="pill-label">{t.carrierAns}</span>
              <kbd>F2</kbd>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={carrierMode === 'HAL'}
              className={`carrier-pill ${carrierMode === 'HAL' ? 'is-active is-hal' : ''}`}
              onClick={() => {
                onCarrierModeChange('HAL');
                inputRef.current?.focus();
              }}
            >
              <span className="carrier-dot dot-hal" />
              <span className="pill-label">{t.carrierHal}</span>
              <kbd>F3</kbd>
            </button>
          </div>

          <button
            type="button"
            className={`focus-lock-btn ${focusLocked ? 'is-locked' : ''}`}
            onClick={() => {
              onToggleFocusLock();
              if (!focusLocked) inputRef.current?.focus();
            }}
            title={t.focusLockTitle}
          >
            {focusLocked ? <Lock size={14} /> : <Unlock size={14} />}
            <span>{focusLocked ? t.focusLocked : t.focusUnlocked}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="scanner-form">
          <div className={`scanner-input-shell mode-${carrierMode.toLowerCase()}`}>
            <div className="scanner-icon-box" aria-hidden="true">
              {isScanning ? <Loader2 size={20} className="spin" /> : <Barcode size={20} />}
            </div>
            <input
              ref={inputRef}
              type="text"
              className="scanner-input mono"
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder={
                carrierMode === 'ANS'
                  ? t.placeholderAns
                  : carrierMode === 'HAL'
                  ? t.placeholderHal
                  : t.placeholderAuto
              }
              autoComplete="off"
              spellCheck={false}
              disabled={isScanning}
              aria-label={t.placeholderAuto}
            />
            <button
              type="submit"
              className="scan-submit-btn"
              disabled={isScanning || !inputValue.trim()}
            >
              {isScanning ? t.scanningBtn : t.scanBtn}
            </button>
          </div>
        </form>

        <div className="feedback-slot" aria-live="polite">
          {feedback ? (
            <div className={`feedback-banner is-${feedback.type}`}>
              {feedback.type === 'matched' || feedback.type === 'merged' ? (
                <CheckCircle2 size={16} />
              ) : feedback.type === 'duplicate' ? (
                <AlertTriangle size={16} />
              ) : (
                <XCircle size={16} />
              )}
              <span className="feedback-text">{feedback.message}</span>
              <span className="feedback-code mono">{feedback.code}</span>
            </div>
          ) : (
            <div className="feedback-hint">
              <span>{t.scannerHint}</span>
            </div>
          )}
        </div>

        {isDemoMode && demoCodes.length > 0 && (
          <div className="demo-strip">
            <div className="demo-strip-label">
              <Sparkles size={13} />
              <span>{t.demoQuickTest}</span>
            </div>
            <div className="demo-chips">
              {demoCodes.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={`demo-chip chip-${item.carrier.toLowerCase()}`}
                  onClick={() => onSubmitCode(item.code, item.carrier)}
                  disabled={isScanning}
                  title={`${item.code} → ${item.orderId} (${item.productName})`}
                >
                  <span className="mono">{item.code}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="spotlight-panel">
        {activeRecord ? (
          <div className="spotlight-content">
            <div className="spotlight-media">
              {activeRecord.images.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="spotlight-hero-img-btn"
                    onClick={() => onOpenLightbox(activeRecord, 0)}
                    title={t.zoomImgTitle}
                  >
                    <img
                      src={activeRecord.images[0]}
                      alt={activeRecord.items[0]?.name || activeRecord.orderId || t.colImage}
                      className="spotlight-hero-img"
                    />
                    <span className="zoom-badge">
                      <ZoomIn size={13} />
                    </span>
                  </button>
                  {activeRecord.images.length > 1 && (
                    <div className="spotlight-extra-thumbs">
                      {activeRecord.images.slice(1, 4).map((img, i) => (
                        <button
                          key={img}
                          type="button"
                          className="spotlight-mini-thumb"
                          onClick={() => onOpenLightbox(activeRecord, i + 1)}
                        >
                          <img src={img} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="spotlight-no-img">
                  <Package size={28} />
                  <span>{t.noProductImg}</span>
                </div>
              )}
            </div>

            <div className="spotlight-meta">
              <div className="spotlight-eyebrow">
                <span className={`pos-dot ${activeRecord.matchedPos ? 'ok' : 'miss'}`} />
                <span>{activeRecord.matchedPos ? t.spotlightMatched : t.spotlightUnmatched}</span>
              </div>

              <div className="spotlight-order-row">
                <span className="spotlight-order-id mono">
                  {activeRecord.orderId || t.noOrderId}
                </span>
                {translatedStatus && <span className="order-status-pill">{translatedStatus}</span>}
              </div>

              <div className="spotlight-waybills">
                {activeRecord.ansCode && (
                  <span className="waybill-badge badge-ans mono">ANS · {activeRecord.ansCode}</span>
                )}
                {activeRecord.halCode && (
                  <span className="waybill-badge badge-hal mono">HAL · {activeRecord.halCode}</span>
                )}
              </div>

              {activeRecord.items.length > 0 ? (
                <ul className="spotlight-items">
                  {activeRecord.items.slice(0, 3).map((item, idx) => (
                    <li key={`${item.sku}-${idx}`}>
                      <span className="item-qty mono">×{item.quantity}</span>
                      <span className="item-name">{item.name}</span>
                    </li>
                  ))}
                  {activeRecord.items.length > 3 && (
                    <li className="item-more">{t.moreItems(activeRecord.items.length - 3)}</li>
                  )}
                </ul>
              ) : (
                <p className="spotlight-error-note">{activeRecord.posError}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="spotlight-empty">
            <div className="spotlight-empty-icon">
              <Package size={24} />
            </div>
            <div>
              <div className="spotlight-empty-title">{t.spotlightEmptyTitle}</div>
              <p className="spotlight-empty-desc">{t.spotlightEmptyDesc}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
