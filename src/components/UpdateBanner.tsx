import React from 'react';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n';
import type { UpdaterStatusPayload } from '../types';

interface UpdateBannerProps {
  lang: Lang;
  status: UpdaterStatusPayload | null;
  dismissed: boolean;
  onDismiss: () => void;
  onDownload: () => void;
  onInstall: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  lang,
  status,
  dismissed,
  onDismiss,
  onDownload,
  onInstall,
}) => {
  if (!status || dismissed) return null;
  if (
    status.state !== 'available' &&
    status.state !== 'downloading' &&
    status.state !== 'downloaded'
  ) {
    return null;
  }

  const t = TRANSLATIONS[lang];
  const ver = status.availableVersion || '';

  return (
    <div className={`update-banner state-${status.state}`} role="status">
      <div className="update-banner-inner">
        <div className="update-banner-left">
          {status.state === 'downloading' ? (
            <RefreshCw size={15} className="spin" />
          ) : (
            <Sparkles size={15} />
          )}
          <span className="update-banner-text">
            {status.state === 'available'
              ? t.updAvailable(ver)
              : status.state === 'downloading'
              ? t.updDownloading(ver, status.percent)
              : t.updDownloaded(ver)}
          </span>
          {status.state === 'downloading' && (
            <div className="update-progress-track">
              <div
                className="update-progress-fill"
                style={{ width: `${Math.max(4, Math.min(100, status.percent))}%` }}
              />
            </div>
          )}
        </div>

        <div className="update-banner-actions">
          {status.state === 'available' && (
            <button type="button" className="update-cta-btn" onClick={onDownload}>
              <ArrowDownToLine size={14} />
              <span>{t.updDownloadBtn}</span>
            </button>
          )}
          {status.state === 'downloaded' && (
            <button type="button" className="update-cta-btn is-install" onClick={onInstall}>
              <RefreshCw size={14} />
              <span>{t.updRestartBtn}</span>
            </button>
          )}
          {status.state !== 'downloading' && (
            <button
              type="button"
              className="update-close-btn"
              onClick={onDismiss}
              aria-label={t.close}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
