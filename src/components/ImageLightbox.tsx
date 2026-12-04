import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ScanRecord } from '../types';
import { TRANSLATIONS, translatePosStatus, type Lang } from '../i18n';

interface ImageLightboxProps {
  lang: Lang;
  record: ScanRecord | null;
  initialIndex: number;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  lang,
  record,
  initialIndex,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex, record?.id]);

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && record.images.length > 1) {
        setIndex((i) => (i + 1) % record.images.length);
      }
      if (e.key === 'ArrowLeft' && record.images.length > 1) {
        setIndex((i) => (i - 1 + record.images.length) % record.images.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record || record.images.length === 0) return null;

  const currentUrl = record.images[index] || record.images[0];
  const translatedStatus = translatePosStatus(record.orderStatus, lang);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-header">
          <div className="lightbox-title-group">
            <span className="lightbox-order mono">{record.orderId || t.unmatchedLabel}</span>
            {record.ansCode && <span className="waybill-badge badge-ans mono">ANS · {record.ansCode}</span>}
            {record.halCode && <span className="waybill-badge badge-hal mono">HAL · {record.halCode}</span>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>

        <div className="lightbox-body">
          <div className="lightbox-stage">
            {record.images.length > 1 && (
              <button
                type="button"
                className="lightbox-nav nav-prev"
                onClick={() => setIndex((i) => (i - 1 + record.images.length) % record.images.length)}
                aria-label="Previous"
              >
                <ChevronLeft size={20} />
              </button>
            )}

            <img src={currentUrl} alt={record.orderId} className="lightbox-main-img" />

            {record.images.length > 1 && (
              <button
                type="button"
                className="lightbox-nav nav-next"
                onClick={() => setIndex((i) => (i + 1) % record.images.length)}
                aria-label="Next"
              >
                <ChevronRight size={20} />
              </button>
            )}
          </div>

          <aside className="lightbox-sidebar">
            <div className="sidebar-block">
              <div className="sidebar-label">{t.lightboxProducts}</div>
              <ul className="lightbox-item-list">
                {record.items.map((item, idx) => (
                  <li key={`${item.sku}-${idx}`}>
                    <div className="lightbox-item-top">
                      <span className="item-qty mono">×{item.quantity}</span>
                      <span className="lightbox-item-name">{item.name}</span>
                    </div>
                    {item.sku && <div className="lightbox-item-sku mono">SKU: {item.sku}</div>}
                  </li>
                ))}
              </ul>
            </div>

            {(record.customerName || record.shopName || translatedStatus) && (
              <div className="sidebar-block">
                <div className="sidebar-label">{t.lightboxOrderInfo}</div>
                {record.shopName && (
                  <div className="sidebar-info-row">
                    <span>{t.lightboxShop}</span>
                    <strong>{record.shopName}</strong>
                  </div>
                )}
                {record.customerName && (
                  <div className="sidebar-info-row">
                    <span>{t.lightboxCustomer}</span>
                    <strong>{record.customerName}</strong>
                  </div>
                )}
                {translatedStatus && (
                  <div className="sidebar-info-row">
                    <span>{t.lightboxStatus}</span>
                    <strong>{translatedStatus}</strong>
                  </div>
                )}
              </div>
            )}

            {record.images.length > 1 && (
              <div className="sidebar-block">
                <div className="sidebar-label">
                  {t.lightboxAllImages(index + 1, record.images.length)}
                </div>
                <div className="lightbox-thumbs">
                  {record.images.map((url, idx) => (
                    <button
                      key={url}
                      type="button"
                      className={`lightbox-thumb-item ${idx === index ? 'is-active' : ''}`}
                      onClick={() => setIndex(idx)}
                    >
                      <img src={url} alt="" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
