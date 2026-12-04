import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  RefreshCw,
  Search,
  Trash2,
  Package,
  Copy,
  Check,
  AlertCircle,
  ZoomIn,
} from 'lucide-react';
import type { ScanRecord } from '../types';
import { TRANSLATIONS, type Lang } from '../i18n';
import { exportScansToExcel } from '../utils/exportExcel';

type FilterKind = 'ALL' | 'ANS' | 'HAL' | 'UNMATCHED';

interface ScanTableProps {
  lang: Lang;
  scans: ScanRecord[];
  activeId: string | null;
  onSelectRecord: (record: ScanRecord) => void;
  onOpenLightbox: (record: ScanRecord, imageIndex?: number) => void;
  onSwapCarrier: (id: string) => void;
  onResyncPos: (id: string) => Promise<void>;
  onDeleteRow: (id: string) => void;
  onClearAll: () => void;
  resyncingId: string | null;
}

export const ScanTable: React.FC<ScanTableProps> = ({
  lang,
  scans,
  activeId,
  onSelectRecord,
  onOpenLightbox,
  onSwapCarrier,
  onResyncPos,
  onDeleteRow,
  onClearAll,
  resyncingId,
}) => {
  const [filter, setFilter] = useState<FilterKind>('ALL');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [exporting, setExporting] = useState(false);

  const t = TRANSLATIONS[lang];

  const stats = useMemo(() => {
    let ans = 0;
    let hal = 0;
    let unmatched = 0;
    for (const s of scans) {
      if (s.ansCode) ans += 1;
      if (s.halCode) hal += 1;
      if (!s.matchedPos) unmatched += 1;
    }
    return { total: scans.length, ans, hal, unmatched };
  }, [scans]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scans.filter((row) => {
      if (filter === 'ANS' && !row.ansCode) return false;
      if (filter === 'HAL' && !row.halCode) return false;
      if (filter === 'UNMATCHED' && row.matchedPos) return false;
      if (!q) return true;
      return (
        row.orderId.toLowerCase().includes(q) ||
        row.ansCode.toLowerCase().includes(q) ||
        row.halCode.toLowerCase().includes(q) ||
        row.customerName.toLowerCase().includes(q) ||
        (row.shopName || '').toLowerCase().includes(q) ||
        row.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [scans, filter, query]);

  const handleCopy = (text: string, key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString(lang === 'lo' ? 'lo-LA' : 'vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <section className="manifest-section" aria-label={t.colOrder}>
      <div className="manifest-toolbar">
        <div className="toolbar-filters" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'ALL'}
            className={`filter-tab ${filter === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setFilter('ALL')}
          >
            <span>{t.filterAll}</span>
            <strong className="mono">{stats.total}</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'ANS'}
            className={`filter-tab tab-ans ${filter === 'ANS' ? 'is-active' : ''}`}
            onClick={() => setFilter('ANS')}
          >
            <span className="carrier-dot dot-ans" />
            <span>ANS</span>
            <strong className="mono">{stats.ans}</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'HAL'}
            className={`filter-tab tab-hal ${filter === 'HAL' ? 'is-active' : ''}`}
            onClick={() => setFilter('HAL')}
          >
            <span className="carrier-dot dot-hal" />
            <span>HAL</span>
            <strong className="mono">{stats.hal}</strong>
          </button>
          {stats.unmatched > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'UNMATCHED'}
              className={`filter-tab tab-miss ${filter === 'UNMATCHED' ? 'is-active' : ''}`}
              onClick={() => setFilter('UNMATCHED')}
            >
              <span>{t.filterUnmatched}</span>
              <strong className="mono">{stats.unmatched}</strong>
            </button>
          )}
        </div>

        <div className="toolbar-actions">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
            />
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              if (exporting) return;
              setExporting(true);
              try {
                await exportScansToExcel(filtered, lang);
              } finally {
                setExporting(false);
              }
            }}
            disabled={filtered.length === 0 || exporting}
            title={t.exportExcelTitle}
          >
            {exporting ? <RefreshCw size={15} className="spin" /> : <Download size={15} />}
            <span>{exporting ? t.exportingExcel : t.exportExcel}</span>
          </button>

          {scans.length > 0 &&
            (!confirmClear ? (
              <button
                type="button"
                className="btn-ghost-danger"
                onClick={() => setConfirmClear(true)}
                title={t.clearAllTitle}
              >
                <Trash2 size={15} />
                <span>{t.clearAll}</span>
              </button>
            ) : (
              <div className="confirm-inline">
                <button
                  type="button"
                  className="btn-danger-solid"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                >
                  {t.confirmClear(scans.length)}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setConfirmClear(false)}
                >
                  {t.cancel}
                </button>
              </div>
            ))}
        </div>
      </div>

      <div className="table-wrap">
        <table className="manifest-table">
          <thead>
            <tr>
              <th className="col-order">{t.colOrder}</th>
              <th className="col-ans">
                <span className="th-carrier">
                  <span className="carrier-dot dot-ans" />
                  {t.colAns}
                </span>
              </th>
              <th className="col-hal">
                <span className="th-carrier">
                  <span className="carrier-dot dot-hal" />
                  {t.colHal}
                </span>
              </th>
              <th className="col-image">{t.colImage}</th>
              <th className="col-actions" aria-label="Actions" />
            </tr>
          </thead>

          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="table-empty-cell">
                  {scans.length === 0 ? (
                    <div className="empty-state">
                      <Package size={30} />
                      <div className="empty-title">{t.emptyTitle}</div>
                      <p className="empty-desc">{t.emptyDesc}</p>
                    </div>
                  ) : (
                    <div className="empty-state">
                      <div className="empty-title">{t.emptyFiltered}</div>
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const isSelected = row.id === activeId;
                const isResyncing = resyncingId === row.id;

                return (
                  <tr
                    key={row.id}
                    className={`manifest-row ${isSelected ? 'is-selected' : ''} ${
                      !row.matchedPos ? 'is-unmatched' : ''
                    }`}
                    onClick={() => onSelectRecord(row)}
                  >
                    <td className="col-order">
                      <div className="order-cell">
                        <div className="order-id-line">
                          <span className={`pos-dot ${row.matchedPos ? 'ok' : 'miss'}`} />
                          {row.orderId ? (
                            <span className="order-id-text mono">{row.orderId}</span>
                          ) : (
                            <span className="order-unmatched-label">
                              <AlertCircle size={13} />
                              {t.unmatchedLabel}
                            </span>
                          )}
                          {row.isDemo && <span className="demo-tag">DEMO</span>}
                        </div>
                        <div className="order-sub-line">
                          <span>
                            {row.shopName
                              ? `${row.shopName}${row.customerName ? ` · ${row.customerName}` : ''}`
                              : row.customerName || (row.matchedPos ? 'Pancake POS' : row.posError)}
                          </span>
                          <span className="sep">·</span>
                          <span className="mono">{formatTime(row.scannedAt)}</span>
                        </div>
                      </div>
                    </td>

                    <td className="col-ans">
                      {row.ansCode ? (
                        <button
                          type="button"
                          className="waybill-cell-pill pill-ans mono"
                          onClick={(e) => handleCopy(row.ansCode, `${row.id}-ans`, e)}
                          title={t.copyAnsTitle}
                        >
                          <span>{row.ansCode}</span>
                          {copiedKey === `${row.id}-ans` ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={12} className="copy-icon" />
                          )}
                        </button>
                      ) : (
                        <span className="empty-dash">—</span>
                      )}
                    </td>

                    <td className="col-hal">
                      {row.halCode ? (
                        <button
                          type="button"
                          className="waybill-cell-pill pill-hal mono"
                          onClick={(e) => handleCopy(row.halCode, `${row.id}-hal`, e)}
                          title={t.copyHalTitle}
                        >
                          <span>{row.halCode}</span>
                          {copiedKey === `${row.id}-hal` ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={12} className="copy-icon" />
                          )}
                        </button>
                      ) : (
                        <span className="empty-dash">—</span>
                      )}
                    </td>

                    <td className="col-image">
                      <div className="image-cell">
                        {row.images.length > 0 ? (
                          <>
                            <div className="thumb-stack">
                              {row.images.slice(0, 2).map((img, idx) => (
                                <button
                                  key={`${row.id}-img-${idx}`}
                                  type="button"
                                  className="table-thumb-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenLightbox(row, idx);
                                  }}
                                  title={t.viewLargeImgTitle}
                                >
                                  <img
                                    src={img}
                                    alt={row.items[idx]?.name || row.orderId}
                                    className="table-thumb-img"
                                    loading="lazy"
                                  />
                                  <span className="thumb-hover-zoom">
                                    <ZoomIn size={14} />
                                  </span>
                                </button>
                              ))}
                              {row.images.length > 2 && (
                                <button
                                  type="button"
                                  className="thumb-more-btn mono"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenLightbox(row, 2);
                                  }}
                                >
                                  +{row.images.length - 2}
                                </button>
                              )}
                            </div>
                            {row.items.length > 0 && (
                              <div className="thumb-caption">
                                <span className="caption-name">{row.items[0].name}</span>
                                <span className="caption-meta">
                                  {t.qtyLabel}:{' '}
                                  <strong className="mono">
                                    {row.items.reduce((sum, it) => sum + (it.quantity || 1), 0)}
                                  </strong>
                                  {row.items.length > 1
                                    ? ` · ${row.items.length} ${t.itemsUnit}`
                                    : ''}
                                </span>
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="no-image-tag">{t.noImageTag}</span>
                        )}
                      </div>
                    </td>

                    <td className="col-actions">
                      <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                        {(row.ansCode && !row.halCode) || (!row.ansCode && row.halCode) ? (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onSwapCarrier(row.id)}
                            title={t.swapCarrierTitle}
                          >
                            <ArrowLeftRight size={15} />
                          </button>
                        ) : null}

                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onResyncPos(row.id)}
                          disabled={isResyncing}
                          title={t.resyncTitle}
                        >
                          <RefreshCw size={15} className={isResyncing ? 'spin' : ''} />
                        </button>

                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          onClick={() => onDeleteRow(row.id)}
                          title={t.deleteRowTitle}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
