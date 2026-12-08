import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Lock,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ExamMode } from '../../types/exam';

interface AudioPlayerProps {
  src: string | null;
  mode: ExamMode;
  allowSeeking?: boolean;
  label?: string;
  rightSlot?: React.ReactNode;
  /** Return true when the next track was queued, so playback carries on. */
  onEnded?: () => boolean;
  /** Seconds to start the first loaded track from (resumed attempt). */
  startAt?: number;
  onProgress?: (seconds: number) => void;
}

const PLAYBACK_RATES = [0.75, 1.0, 1.25, 1.5];

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AudioPlayer({
  src,
  mode,
  allowSeeking = false,
  label = 'Listening Audio Track',
  rightSlot,
  onEnded,
  startAt,
  onProgress,
}: AudioPlayerProps) {
  const startAtRef = useRef(startAt);
  const resumeRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canSeek = mode === 'practice' || allowSeeking;

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setErrorMsg(null);
  }, [src]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setErrorMsg('Unable to play audio track in this browser.');
      }
    }
  };

  const skipBy = (delta: number) => {
    if (!canSeek || !audioRef.current) return;
    const next = Math.max(0, Math.min(duration || 0, audioRef.current.currentTime + delta));
    audioRef.current.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canSeek || !audioRef.current) return;
    const next = Number(e.target.value);
    audioRef.current.currentTime = next;
    setCurrentTime(next);
  };

  if (!src) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 text-xs sm:px-6"
        style={{
          borderColor: 'var(--exam-border)',
          backgroundColor: 'var(--exam-surface-muted)',
          color: 'var(--exam-text-muted)',
        }}
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--exam-flag)' }} />
          <span>
            No audio file bundled for this section. Import a <code>.ielts</code> / <code>.zip</code> archive or folder containing the MP3 track alongside the JSON.
          </span>
        </div>
        {rightSlot}
      </div>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center gap-3 border-b px-4 py-2.5 sm:px-6"
      style={{
        borderColor: 'var(--exam-border)',
        backgroundColor: 'var(--exam-surface-muted)',
        color: 'var(--exam-text)',
      }}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
          if (startAtRef.current) {
            e.currentTarget.currentTime = startAtRef.current;
            setCurrentTime(startAtRef.current);
            startAtRef.current = 0;
          }
          if (resumeRef.current) {
            resumeRef.current = false;
            e.currentTarget.play().then(() => setPlaying(true), () => setPlaying(false));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
          onProgress?.(e.currentTarget.currentTime || 0);
        }}
        onEnded={() => {
          setPlaying(false);
          resumeRef.current = onEnded?.() ?? false;
        }}
        onError={() => setErrorMsg('Failed to decode audio file.')}
      />

      {/* Play & Seek Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={togglePlay}
          className="flex h-8 w-8 items-center justify-center rounded-full transition hover:opacity-90 cursor-pointer"
          style={{
            backgroundColor: 'var(--exam-accent)',
            color: 'var(--exam-accent-fg)',
          }}
          aria-label={playing ? 'Pause audio' : 'Play audio'}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
        </button>

        {canSeek ? (
          <>
            <button
              type="button"
              onClick={() => skipBy(-5)}
              className="rounded-md border px-2 py-1 text-xs font-medium transition hover:opacity-80 cursor-pointer"
              style={{
                borderColor: 'var(--exam-border)',
                backgroundColor: 'var(--exam-surface)',
              }}
              title="Rewind 5 seconds"
            >
              <span className="inline-flex items-center gap-0.5">
                <RotateCcw className="h-3 w-3" /> 5s
              </span>
            </button>
            <button
              type="button"
              onClick={() => skipBy(5)}
              className="rounded-md border px-2 py-1 text-xs font-medium transition hover:opacity-80 cursor-pointer"
              style={{
                borderColor: 'var(--exam-border)',
                backgroundColor: 'var(--exam-surface)',
              }}
              title="Forward 5 seconds"
            >
              <span className="inline-flex items-center gap-0.5">
                5s <RotateCw className="h-3 w-3" />
              </span>
            </button>
          </>
        ) : (
          <span
            className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium"
            style={{
              borderColor: 'var(--exam-border)',
              backgroundColor: 'var(--exam-surface)',
              color: 'var(--exam-text-muted)',
            }}
            title="Audio scrubbing is locked in Exam Mode to mirror real CD-IELTS"
          >
            <Lock className="h-3 w-3" /> Exam Track · {label}
          </span>
        )}
      </div>

      {/* Scrub Bar + Time */}
      <div className="flex min-w-44 flex-1 items-center gap-2.5">
        <span className="tabular-nums text-xs" style={{ color: 'var(--exam-text-muted)' }}>
          {formatAudioTime(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.5}
          value={currentTime}
          disabled={!canSeek}
          onChange={handleSeek}
          aria-label={label}
          style={{ accentColor: 'var(--exam-accent)' }}
          className="h-1.5 flex-1 disabled:opacity-60"
        />
        <span className="tabular-nums text-xs" style={{ color: 'var(--exam-text-muted)' }}>
          {formatAudioTime(duration)}
        </span>
      </div>

      {/* Speed, Volume & Optional Transcript Toggle */}
      <div className="flex items-center gap-2.5">
        {canSeek && <select
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          aria-label="Playback speed"
          className="rounded-md border px-2 py-1 tabular-nums text-xs font-medium cursor-pointer"
          style={{
            borderColor: 'var(--exam-border)',
            backgroundColor: 'var(--exam-input-bg)',
            color: 'var(--exam-text)',
          }}
        >
          {PLAYBACK_RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded p-1 hover:opacity-80 cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              setMuted(false);
              setVolume(Number(e.target.value));
            }}
            aria-label="Volume"
            style={{ accentColor: 'var(--exam-accent)' }}
            className="w-16"
          />
        </div>

        {rightSlot}
      </div>

      {errorMsg && (
        <p className="w-full text-xs" style={{ color: 'var(--exam-flag)' }} role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
