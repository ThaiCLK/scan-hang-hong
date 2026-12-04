import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileCode2,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import type { ConfigResponse } from '../types';
import { TRANSLATIONS, type Lang } from '../i18n';

interface ConfigModalProps {
  lang: Lang;
  open: boolean;
  config: ConfigResponse | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const ConfigModal: React.FC<ConfigModalProps> = ({ lang, open, config, onClose, onSaved }) => {
  const [baseUrl, setBaseUrl] = useState('https://pos.pages.fm/api/v1');
  const [shopId, setShopId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [ansPrefixes, setAnsPrefixes] = useState('ANS, AN');
  const [halPrefixes, setHalPrefixes] = useState('HAL, HL');
  const [mergeSameOrder, setMergeSameOrder] = useState(true);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!open || !config) return;
    setBaseUrl(config.pancake.base_url || 'https://pos.pages.fm/api/v1');
    setShopId(config.pancake.shop_id || '');
    setApiKey('');
    setShowKey(false);
    setAnsPrefixes((config.carriers.ANS.auto_detect_prefixes || []).join(', '));
    setHalPrefixes((config.carriers.HAL.auto_detect_prefixes || []).join(', '));
    setMergeSameOrder(config.options.merge_same_order !== false);
    setTestResult(null);
    setUpdateMsg('');
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !config) return null;

  const parseCsv = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_url: baseUrl.trim(),
          shop_id: shopId.trim(),
          api_key: apiKey.trim() || '__KEEP_EXISTING__',
        }),
      });
      const data = await res.json();
      setTestResult({ ok: Boolean(data.ok), message: data.message || '' });
    } catch {
      setTestResult({ ok: false, message: t.cfgTestServerErr });
    } finally {
      setTesting(false);
    }
  };

  const handleCheckUpdate = async () => {
    if (!window.desktopUpdater) {
      setUpdateMsg(t.cfgUpdateNotReady);
      return;
    }
    setCheckingUpdate(true);
    setUpdateMsg('');
    try {
      const res = await window.desktopUpdater.checkForUpdates();
      if (!res.ok) {
        setUpdateMsg(
          res.reason === 'not_configured' || res.reason === 'dev_mode'
            ? t.cfgUpdateNotReady
            : res.message || t.cfgUpdateNotReady
        );
      } else {
        setUpdateMsg(t.cfgUpToDate);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleLockApi = async () => {
    await fetch('/api/vault/lock', { method: 'POST' });
    await onSaved();
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pancake: {
            base_url: baseUrl.trim() || 'https://pos.pages.fm/api/v1',
            shop_id: shopId.trim(),
            api_key: apiKey.trim() ? apiKey.trim() : '__KEEP_EXISTING__',
          },
          carriers: {
            ANS: {
              ...config.carriers.ANS,
              auto_detect_prefixes: parseCsv(ansPrefixes),
            },
            HAL: {
              ...config.carriers.HAL,
              auto_detect_prefixes: parseCsv(halPrefixes),
            },
          },
          options: {
            ...config.options,
            merge_same_order: mergeSameOrder,
          },
        }),
      });
      if (res.ok) {
        await onSaved();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="config-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{t.cfgTitle}</h2>
            <p className="modal-subtitle">{t.cfgSubtitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>

        <div className="config-file-callout">
          <FileCode2 size={16} />
          <div className="callout-body">
            <span className="callout-label">{t.cfgFilePathLabel}</span>
            <code className="mono">{config.configFilePath}</code>
          </div>
        </div>

        <form onSubmit={handleSave} className="config-form">
          <div className="form-grid">
            <label className="field">
              <span>{t.cfgShopLabel}</span>
              {config.shops && config.shops.length > 0 ? (
                <select
                  className="field-select"
                  value={shopId}
                  onChange={(e) => setShopId(e.target.value)}
                >
                  <option value="">{t.cfgAllShops(config.shops.length)}</option>
                  {config.shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  className="mono"
                  value={shopId}
                  onChange={(e) => setShopId(e.target.value)}
                  placeholder={t.cfgShopPlaceholder}
                />
              )}
            </label>

            <label className="field">
              <span>
                {t.cfgApiKeyLabel}{' '}
                {config.pancake.has_api_key && (
                  <small className="field-hint">
                    {t.cfgApiKeyCurrent(config.pancake.api_key_masked)}
                  </small>
                )}
              </span>
              <div className="input-with-eye">
                <input
                  type={showKey ? 'text' : 'password'}
                  className="mono"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    config.pancake.has_api_key
                      ? t.cfgApiKeyNewPlaceholder
                      : t.cfgApiKeyEmptyPlaceholder
                  }
                />
                <button
                  type="button"
                  className="eye-btn"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label="Toggle API Key"
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
          </div>

          <label className="field">
            <span>{t.cfgBaseUrlLabel}</span>
            <input
              type="text"
              className="mono"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://pos.pages.fm/api/v1"
            />
          </label>

          <div className="form-divider" />

          <div className="form-grid">
            <label className="field">
              <span>{t.cfgAnsPrefixLabel}</span>
              <input
                type="text"
                className="mono"
                value={ansPrefixes}
                onChange={(e) => setAnsPrefixes(e.target.value)}
                placeholder="ANS, AN"
              />
            </label>

            <label className="field">
              <span>{t.cfgHalPrefixLabel}</span>
              <input
                type="text"
                className="mono"
                value={halPrefixes}
                onChange={(e) => setHalPrefixes(e.target.value)}
                placeholder="HAL, HL"
              />
            </label>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={mergeSameOrder}
              onChange={(e) => setMergeSameOrder(e.target.checked)}
            />
            <span>{t.cfgMergeLabel}</span>
          </label>

          {testResult && (
            <div className={`test-result ${testResult.ok ? 'is-ok' : 'is-fail'}`}>
              {testResult.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="modal-footer">
            <div className="footer-left">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleTest}
                disabled={testing}
              >
                {testing ? <Loader2 size={15} className="spin" /> : <PlugZap size={15} />}
                <span>{t.cfgTestBtn}</span>
              </button>

              {config.hasVault && (
                <button
                  type="button"
                  className="btn-ghost-danger"
                  onClick={handleLockApi}
                  title={t.cfgLockBtn}
                >
                  <Lock size={14} />
                  <span>{t.cfgLockBtn}</span>
                </button>
              )}
            </div>

            <div className="footer-right">
              <button type="button" className="btn-ghost" onClick={onClose}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
                <span>{t.cfgSaveBtn}</span>
              </button>
            </div>
          </div>

          <div className="version-bar">
            <span className="version-text">
              {t.cfgVersionLabel}: <strong className="mono">v{config.appVersion || '1.0.0'}</strong>
              {updateMsg && <span className="version-msg"> · {updateMsg}</span>}
            </span>
            <button
              type="button"
              className="mini-action-btn"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
            >
              <RefreshCw size={12} className={checkingUpdate ? 'spin' : ''} />
              <span>{t.cfgCheckUpdateBtn}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
