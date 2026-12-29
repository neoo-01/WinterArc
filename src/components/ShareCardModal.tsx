/**
 * @file src/components/ShareCardModal.tsx
 * Preview & export modal for shareable PNG poster cards (PR, workout summary, and Wrapped) in Light/Dark and 4:5 Post / 9:16 Story formats.
 *
 * Links:
 * - Imports: src/components/ModalPortal.tsx, src/utils/modalMotion.ts, src/utils/shareCard.ts
 * - Imported by: src/components/MilestonesTab.tsx, src/components/WorkoutSummaryModal.tsx, src/components/WrappedModal.tsx
 * - Note: Renders canvases via src/utils/shareCard.ts and triggers Web Share API or PNG download.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, EyeOff, Share2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import {
  canvasToPngBlob,
  renderShareCardToCanvas,
  type ShareCardFormat,
  type ShareCardPayload,
  type ShareCardTheme,
} from '../utils/shareCard';
import { ModalPortal } from './ModalPortal';

interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  payload: ShareCardPayload | null;
  accentHex?: string;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  open,
  onClose,
  payload,
  accentHex,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<ShareCardFormat>('post');
  const [theme, setTheme] = useState<ShareCardTheme>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light'
  );
  const [hideWeights, setHideWeights] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFeedback(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !payload || !canvasRef.current) return;
    const adjusted: ShareCardPayload =
      payload.kind === 'workout'
        ? { ...payload, hideWeights }
        : payload.kind === 'pr'
        ? { ...payload, hideWeights }
        : payload;
    renderShareCardToCanvas(canvasRef.current, adjusted, { format, theme, accentHex });
  }, [open, payload, format, theme, hideWeights, accentHex]);

  const getFileName = () => {
    if (!payload) return 'winterarc-card.png';
    if (payload.kind === 'workout') return `winterarc-${payload.summary.dateKey}.png`;
    if (payload.kind === 'pr') return `winterarc-pr-${payload.exerciseName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    return `winterarc-wrapped-${payload.wrapped.periodKey}.png`;
  };

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToPngBlob(canvasRef.current);
    if (!blob) {
      setFeedback('Could not generate image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getFileName();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('Saved PNG');
  };

  const handleShare = async () => {
    if (!canvasRef.current) return;
    const blob = await canvasToPngBlob(canvasRef.current);
    if (!blob) {
      setFeedback('Could not generate image.');
      return;
    }
    const file = new File([blob], getFileName(), { type: 'image/png' });
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'WinterArc' });
        setFeedback('Shared');
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await handleDownload();
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && payload && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60"
            onClick={onClose}
          >
            <motion.div
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Shareable image card"
              className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold">Share card</h3>
                  <p className="text-[11px] text-[var(--muted)]">Ready to save or share as PNG</p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close share card"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Controls */}
              <div className="px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setFormat('post')}
                    className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                      format === 'post'
                        ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    4:5 Post
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('story')}
                    className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                      format === 'story'
                        ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    9:16 Story
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                    className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] cursor-pointer"
                  >
                    {theme === 'dark' ? 'Dark' : 'Light'}
                  </button>
                  {payload.kind !== 'wrapped' && (
                    <button
                      type="button"
                      onClick={() => setHideWeights((v) => !v)}
                      className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {hideWeights ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{hideWeights ? 'Hidden' : 'Weights'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Preview */}
              <div className="p-4 flex-1 min-h-0 overflow-y-auto flex items-center justify-center bg-[var(--bg)]/60">
                <canvas
                  ref={canvasRef}
                  data-testid="share-card-canvas"
                  className="rounded-xl shadow-lg max-w-full max-h-[480px] w-auto"
                />
              </div>

              {/* Actions */}
              <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs text-[var(--muted)]">{feedback || 'PNG · High resolution'}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    className="h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="h-9 px-3.5 rounded-lg accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
