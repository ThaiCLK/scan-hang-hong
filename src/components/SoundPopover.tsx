import React, { useEffect, useRef, useState } from 'react';
import { FileAudio, Monitor, Play, RotateCcw, Upload, Volume2, VolumeX } from 'lucide-react';
import { TRANSLATIONS, type Lang } from '../i18n';
import {
  playLocalSoundFile,
  playScanSound,
  playWindowsSoundFile,
  type LocalSoundOption,
  type SoundPreset,
  type SoundSettings,
  type WindowsSoundOption,
} from '../utils/sound';

interface SoundPopoverProps {
  lang: Lang;
  open: boolean;
  settings: SoundSettings;
  onChange: (next: SoundSettings) => void;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLDivElement | null>;
}

const MAX_AUDIO_BYTES = 800 * 1024;

export const SoundPopover: React.FC<SoundPopoverProps> = ({
  lang,
  open,
  settings,
  onChange,
  onClose,
  anchorRef,
}) => {
  const t = TRANSLATIONS[lang];
  const [uploadError, setUploadError] = useState('');
  const [localSounds, setLocalSounds] = useState<LocalSoundOption[]>([]);
  const [winSounds, setWinSounds] = useState<WindowsSoundOption[]>([]);
  const successFileRef = useRef<HTMLInputElement>(null);
  const alertFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setUploadError('');

    if (localSounds.length === 0) {
      fetch('/api/local-sounds')
        .then((r) => (r.ok ? r.json() : { sounds: [] }))
        .then((data) => {
          if (Array.isArray(data?.sounds)) {
            setLocalSounds(data.sounds);
          }
        })
        .catch(() => {});
    }

    if (winSounds.length === 0) {
      fetch('/api/windows-sounds')
        .then((r) => (r.ok ? r.json() : { sounds: [] }))
        .then((data) => {
          if (Array.isArray(data?.sounds)) {
            setWinSounds(data.sounds);
          }
        })
        .catch(() => {});
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, onClose, anchorRef, localSounds.length, winSounds.length]);

  if (!open) return null;

  const presets: { id: SoundPreset; label: string }[] = [
    { id: 'scanner', label: t.presetScanner },
    { id: 'chime', label: t.presetChime },
    { id: 'loud', label: t.presetLoud },
    { id: 'arcade', label: t.presetArcade },
  ];

  const handleSelectPreset = (preset: SoundPreset) => {
    const next: SoundSettings = {
      ...settings,
      enabled: true,
      preset,
      customSuccessDataUrl: '',
      customSuccessName: '',
      customAlertDataUrl: '',
      customAlertName: '',
    };
    onChange(next);
    playScanSound('matched', next, { forcePlay: true, carrier: 'ANS' });
  };

  const handleSelectLocalSound = (
    eventKey: 'matchedAns' | 'matchedHal' | 'duplicate' | 'not_found',
    file: string
  ) => {
    const next: SoundSettings = {
      ...settings,
      enabled: true,
      preset: 'local',
      customSuccessDataUrl:
        eventKey === 'matchedAns' || eventKey === 'matchedHal' ? '' : settings.customSuccessDataUrl,
      customSuccessName:
        eventKey === 'matchedAns' || eventKey === 'matchedHal' ? '' : settings.customSuccessName,
      customAlertDataUrl:
        eventKey === 'duplicate' || eventKey === 'not_found' ? '' : settings.customAlertDataUrl,
      customAlertName:
        eventKey === 'duplicate' || eventKey === 'not_found' ? '' : settings.customAlertName,
      localSounds: {
        ...settings.localSounds,
        [eventKey]: file,
      },
    };
    onChange(next);
    playLocalSoundFile(file, next.volume);
  };

  const handleSelectWinSound = (
    eventKey: 'matched' | 'duplicate' | 'not_found',
    file: string
  ) => {
    const next: SoundSettings = {
      ...settings,
      enabled: true,
      preset: 'windows',
      customSuccessDataUrl: eventKey === 'matched' ? '' : settings.customSuccessDataUrl,
      customSuccessName: eventKey === 'matched' ? '' : settings.customSuccessName,
      customAlertDataUrl: eventKey !== 'matched' ? '' : settings.customAlertDataUrl,
      customAlertName: eventKey !== 'matched' ? '' : settings.customAlertName,
      windowsSounds: {
        ...settings.windowsSounds,
        [eventKey]: file,
      },
    };
    onChange(next);
    playWindowsSoundFile(file, next.volume);
  };

  const handleUploadAudio = (
    slot: 'success' | 'alert',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_AUDIO_BYTES) {
      setUploadError(t.soundFileTooBig);
      return;
    }

    setUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const next: SoundSettings =
        slot === 'success'
          ? {
              ...settings,
              enabled: true,
              customSuccessDataUrl: dataUrl,
              customSuccessName: file.name,
            }
          : {
              ...settings,
              enabled: true,
              customAlertDataUrl: dataUrl,
              customAlertName: file.name,
            };
      onChange(next);
      playScanSound(slot === 'success' ? 'matched' : 'duplicate', next, { forcePlay: true });
    };
    reader.readAsDataURL(file);
  };

  const volumePct = Math.round(settings.volume * 100);
  const hasCustomOverride = Boolean(settings.customSuccessDataUrl || settings.customAlertDataUrl);
  const isLocalActive = settings.preset === 'local' && !hasCustomOverride;
  const isWindowsActive = settings.preset === 'windows' && !hasCustomOverride;

  const groupedLocal = {
    main: localSounds.filter((s) => s.group === 'main'),
    ans: localSounds.filter((s) => s.group === 'ans'),
    hal: localSounds.filter((s) => s.group === 'hal'),
    ok: localSounds.filter((s) => s.group === 'ok'),
    duplicate: localSounds.filter((s) => s.group === 'duplicate'),
    not_found: localSounds.filter((s) => s.group === 'not_found'),
    other: localSounds.filter((s) => s.group === 'other'),
  };

  const popularWin = winSounds.filter((s) => s.popular);
  const otherWin = winSounds.filter((s) => !s.popular);

  const renderLocalSelect = (
    eventKey: 'matchedAns' | 'matchedHal' | 'duplicate' | 'not_found'
  ) => (
    <select
      className="win-sound-select"
      value={settings.localSounds[eventKey]}
      onChange={(e) => handleSelectLocalSound(eventKey, e.target.value)}
    >
      {groupedLocal.main.length > 0 && (
        <optgroup label={t.localGrpMain}>
          {groupedLocal.main.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.ans.length > 0 && (
        <optgroup label={t.localGrpAns}>
          {groupedLocal.ans.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.hal.length > 0 && (
        <optgroup label={t.localGrpHal}>
          {groupedLocal.hal.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.ok.length > 0 && (
        <optgroup label={t.localGrpOk}>
          {groupedLocal.ok.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.duplicate.length > 0 && (
        <optgroup label={t.localGrpDup}>
          {groupedLocal.duplicate.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.not_found.length > 0 && (
        <optgroup label={t.localGrpMiss}>
          {groupedLocal.not_found.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {groupedLocal.other.length > 0 && (
        <optgroup label="Khác">
          {groupedLocal.other.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );

  const renderWinSelect = (eventKey: 'matched' | 'duplicate' | 'not_found') => (
    <select
      className="win-sound-select"
      value={settings.windowsSounds[eventKey]}
      onChange={(e) => handleSelectWinSound(eventKey, e.target.value)}
    >
      {popularWin.length > 0 && (
        <optgroup label={t.winPopularGroup}>
          {popularWin.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
      {otherWin.length > 0 && (
        <optgroup label={t.winOtherGroup}>
          {otherWin.map((s) => (
            <option key={s.file} value={s.file}>
              {s.label}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );

  return (
    <div className="sound-popover" role="dialog" aria-label={t.soundTitle}>
      <div className="sound-pop-head">
        <div className="sound-pop-title">
          {settings.enabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          <span>{t.soundTitle}</span>
        </div>
        <button
          type="button"
          className={`sound-master-toggle ${settings.enabled ? 'is-on' : 'is-off'}`}
          onClick={() => {
            const next = { ...settings, enabled: !settings.enabled };
            onChange(next);
            if (next.enabled) playScanSound('matched', next, { forcePlay: true, carrier: 'ANS' });
          }}
        >
          {settings.enabled ? t.soundMasterOn : t.soundMasterOff}
        </button>
      </div>

      {/* Volume slider */}
      <div className={`sound-section ${!settings.enabled ? 'is-dimmed' : ''}`}>
        <div className="sound-row-label">
          <span>{t.soundVolume}</span>
          <strong className="mono">{volumePct}%</strong>
        </div>
        <input
          type="range"
          className="volume-slider"
          min={10}
          max={100}
          step={5}
          value={volumePct}
          onChange={(e) => {
            const next = { ...settings, volume: Number(e.target.value) / 100 };
            onChange(next);
          }}
          onMouseUp={() => playScanSound('matched', settings, { forcePlay: true, carrier: 'ANS' })}
          onTouchEnd={() => playScanSound('matched', settings, { forcePlay: true, carrier: 'ANS' })}
        />
      </div>

      {/* Sound Pack / Preset Selector */}
      <div className={`sound-section ${!settings.enabled ? 'is-dimmed' : ''}`}>
        <div className="sound-row-label">
          <span>{t.soundPresetLabel}</span>
        </div>

        {localSounds.length > 0 && (
          <button
            type="button"
            className={`preset-btn preset-win-btn ${isLocalActive ? 'is-active' : ''}`}
            onClick={() => handleSelectPreset('local')}
          >
            <FileAudio size={14} />
            <span>{t.presetLocal}</span>
          </button>
        )}

        {winSounds.length > 0 && (
          <button
            type="button"
            className={`preset-btn preset-win-btn ${isWindowsActive ? 'is-active' : ''}`}
            onClick={() => handleSelectPreset('windows')}
          >
            <Monitor size={14} />
            <span>{t.presetWindows}</span>
          </button>
        )}

        <div className="preset-grid">
          {presets.map((p) => {
            const isActive = settings.preset === p.id && !hasCustomOverride;
            return (
              <button
                key={p.id}
                type="button"
                className={`preset-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Local sound/ folder pickers (supports separate ANS & HAL Lao voices!) */}
      {settings.preset === 'local' && localSounds.length > 0 && (
        <div className={`sound-section win-picker-box ${!settings.enabled ? 'is-dimmed' : ''}`}>
          <div className="sound-row-label">
            <span>{t.localSoundsPickLabel}</span>
          </div>

          <div className="win-picker-row">
            <span className="carrier-dot dot-ans" />
            <span className="win-picker-label">{t.localEvAns}</span>
            {renderLocalSelect('matchedAns')}
          </div>

          <div className="win-picker-row">
            <span className="carrier-dot dot-hal" />
            <span className="win-picker-label">{t.localEvHal}</span>
            {renderLocalSelect('matchedHal')}
          </div>

          <div className="win-picker-row">
            <span className="event-dot-warn" />
            <span className="win-picker-label">{t.soundEvDuplicate}</span>
            {renderLocalSelect('duplicate')}
          </div>

          <div className="win-picker-row">
            <span className="pos-dot miss" />
            <span className="win-picker-label">{t.soundEvNotFound}</span>
            {renderLocalSelect('not_found')}
          </div>
        </div>
      )}

      {/* Windows System Sound pickers when Windows mode is selected */}
      {settings.preset === 'windows' && winSounds.length > 0 && (
        <div className={`sound-section win-picker-box ${!settings.enabled ? 'is-dimmed' : ''}`}>
          <div className="sound-row-label">
            <span>{t.winSoundsPickLabel}</span>
          </div>

          <div className="win-picker-row">
            <span className="pos-dot ok" />
            <span className="win-picker-label">{t.soundEvMatched}</span>
            {renderWinSelect('matched')}
          </div>

          <div className="win-picker-row">
            <span className="event-dot-warn" />
            <span className="win-picker-label">{t.soundEvDuplicate}</span>
            {renderWinSelect('duplicate')}
          </div>

          <div className="win-picker-row">
            <span className="pos-dot miss" />
            <span className="win-picker-label">{t.soundEvNotFound}</span>
            {renderWinSelect('not_found')}
          </div>
        </div>
      )}

      {/* Per-event toggles & preview buttons */}
      <div className={`sound-section ${!settings.enabled ? 'is-dimmed' : ''}`}>
        <div className="sound-row-label">
          <span>{t.soundEventsLabel}</span>
        </div>
        <div className="sound-event-list">
          <div className="sound-event-row">
            <label className="event-check">
              <input
                type="checkbox"
                checked={settings.events.matched}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    events: { ...settings.events, matched: e.target.checked },
                  })
                }
              />
              <span className="pos-dot ok" />
              <span>{t.soundEvMatched}</span>
            </label>
            <button
              type="button"
              className="preview-btn"
              onClick={() => playScanSound('matched', settings, { forcePlay: true, carrier: 'ANS' })}
              title={t.soundPreview}
            >
              <Play size={11} />
              <span>{t.soundPreview}</span>
            </button>
          </div>

          <div className="sound-event-row">
            <label className="event-check">
              <input
                type="checkbox"
                checked={settings.events.duplicate}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    events: { ...settings.events, duplicate: e.target.checked },
                  })
                }
              />
              <span className="event-dot-warn" />
              <span>{t.soundEvDuplicate}</span>
            </label>
            <button
              type="button"
              className="preview-btn"
              onClick={() => playScanSound('duplicate', settings, { forcePlay: true })}
              title={t.soundPreview}
            >
              <Play size={11} />
              <span>{t.soundPreview}</span>
            </button>
          </div>

          <div className="sound-event-row">
            <label className="event-check">
              <input
                type="checkbox"
                checked={settings.events.not_found}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    events: { ...settings.events, not_found: e.target.checked },
                  })
                }
              />
              <span className="pos-dot miss" />
              <span>{t.soundEvNotFound}</span>
            </label>
            <button
              type="button"
              className="preview-btn"
              onClick={() => playScanSound('not_found', settings, { forcePlay: true })}
              title={t.soundPreview}
            >
              <Play size={11} />
              <span>{t.soundPreview}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Custom MP3 / WAV upload */}
      <div className={`sound-section sound-custom-section ${!settings.enabled ? 'is-dimmed' : ''}`}>
        <div className="sound-row-label">
          <span>{t.soundCustomLabel}</span>
        </div>

        <input
          ref={successFileRef}
          type="file"
          accept="audio/*"
          style={{ display: 'none' }}
          onChange={(e) => handleUploadAudio('success', e)}
        />
        <input
          ref={alertFileRef}
          type="file"
          accept="audio/*"
          style={{ display: 'none' }}
          onChange={(e) => handleUploadAudio('alert', e)}
        />

        <div className="custom-audio-row">
          <div className="custom-audio-meta">
            <span className="custom-audio-label">{t.soundCustomSuccess}</span>
            {settings.customSuccessName && (
              <span className="custom-audio-name">{settings.customSuccessName}</span>
            )}
          </div>
          <div className="custom-audio-btns">
            <button
              type="button"
              className="mini-action-btn"
              onClick={() => successFileRef.current?.click()}
            >
              <Upload size={12} />
              <span>{t.soundChooseFile}</span>
            </button>
            {settings.customSuccessDataUrl && (
              <button
                type="button"
                className="mini-icon-btn"
                title={t.soundResetFile}
                onClick={() =>
                  onChange({ ...settings, customSuccessDataUrl: '', customSuccessName: '' })
                }
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="custom-audio-row">
          <div className="custom-audio-meta">
            <span className="custom-audio-label">{t.soundCustomAlert}</span>
            {settings.customAlertName && (
              <span className="custom-audio-name">{settings.customAlertName}</span>
            )}
          </div>
          <div className="custom-audio-btns">
            <button
              type="button"
              className="mini-action-btn"
              onClick={() => alertFileRef.current?.click()}
            >
              <Upload size={12} />
              <span>{t.soundChooseFile}</span>
            </button>
            {settings.customAlertDataUrl && (
              <button
                type="button"
                className="mini-icon-btn"
                title={t.soundResetFile}
                onClick={() =>
                  onChange({ ...settings, customAlertDataUrl: '', customAlertName: '' })
                }
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>

        {uploadError && <div className="sound-upload-err">{uploadError}</div>}
      </div>
    </div>
  );
};
