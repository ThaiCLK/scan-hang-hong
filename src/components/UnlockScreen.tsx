import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, ScanBarcode, ShieldCheck, XCircle } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n';

interface UnlockScreenProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onUnlocked: () => Promise<void>;
}

export const UnlockScreen: React.FC<UnlockScreenProps> = ({
  lang,
  onLangChange,
  onUnlocked,
}) => {
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const t = TRANSLATIONS[lang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = password.trim();
    if (!cleaned) {
      setError(t.unlockEmptyPass);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/vault/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: cleaned }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.code === 'INVALID_PASSWORD' ? t.unlockWrongPass : data.error || t.unlockWrongPass);
        return;
      }
      await onUnlocked();
    } catch {
      setError(t.fbNetworkError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="unlock-shell">
      <div className="unlock-card">
        <div className="unlock-top">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <ScanBarcode size={19} />
            </div>
            <div className="brand-text">
              <h1>{t.appName}</h1>
              <span className="brand-sub">{t.appSubtitle}</span>
            </div>
          </div>

          <div className="lang-switcher" role="group">
            <button
              type="button"
              className={`lang-btn ${lang === 'vi' ? 'is-active' : ''}`}
              onClick={() => onLangChange('vi')}
            >
              Tiếng Việt
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'lo' ? 'is-active' : ''}`}
              onClick={() => onLangChange('lo')}
            >
              ພາສາລາວ
            </button>
          </div>
        </div>

        <div className="unlock-body">
          <div className="unlock-badge">
            <KeyRound size={20} />
          </div>
          <h2>{t.unlockTitle}</h2>
          <p className="unlock-desc">{t.unlockSubtitle}</p>

          <form onSubmit={handleSubmit} className="unlock-form">
            <div className="input-with-eye unlock-input-wrap">
              <input
                type={showPass ? 'text' : 'password'}
                className="unlock-input"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t.unlockPlaceholder}
                autoFocus
                disabled={loading}
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPass((s) => !s)}
                aria-label="Toggle password"
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {error && (
              <div className="unlock-error">
                <XCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn-primary unlock-submit" disabled={loading}>
              {loading ? <Loader2 size={16} className="spin" /> : <ShieldCheck size={16} />}
              <span>{loading ? t.unlockUnlocking : t.unlockBtn}</span>
            </button>
          </form>

          <p className="unlock-note">{t.unlockNote}</p>
        </div>
      </div>
    </div>
  );
};
