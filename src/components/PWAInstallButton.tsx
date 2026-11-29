import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header-mobile' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  // Automatically suppress once running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const buttonClass =
    variant === 'header-mobile'
      ? 'md:hidden h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text)] hover:border-[var(--accent)] cursor-pointer transition-colors'
      : variant === 'settings'
      ? 'h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text)] hover:border-[var(--accent)] cursor-pointer transition-colors'
      : 'w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 text-xs font-medium flex items-center gap-2 text-[var(--text)] hover:border-[var(--accent)] cursor-pointer transition-colors';

  const label =
    variant === 'header-mobile'
      ? 'Install'
      : isInstallable
      ? 'Install app'
      : 'Add to Home Screen';

  const modal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {guideOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55"
                onClick={() => setGuideOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Install WinterArc to Home Screen"
                  className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 text-[var(--text)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="text-base font-semibold tracking-tight">
                        Install WinterArc
                      </h3>
                      <p className="text-xs text-[var(--muted)]">
                        Launch full-screen right from your home screen like a native app.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuideOpen(false)}
                      aria-label="Close install guide"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" strokeWidth={1.7} />
                    </button>
                  </div>

                  {isInIframe && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs text-[var(--muted)] space-y-2">
                      <p>
                        Open your shared WinterArc link directly in Chrome or Safari on your
                        phone (outside the preview frame) to install it.
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#6B7F4E]" strokeWidth={2} />
                            <span>Copied link</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.7} />
                            <span>Copy app link</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {isIOS ? (
                    <ol className="space-y-2.5 text-xs text-[var(--text)]">
                      <li className="flex items-start gap-2.5">
                        <span className="h-5 w-5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span className="leading-relaxed">
                          Open WinterArc in <strong>Safari</strong> and tap the{' '}
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Share className="w-3 h-3 inline" strokeWidth={1.8} />
                            Share
                          </span>{' '}
                          button at the bottom.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="h-5 w-5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span className="leading-relaxed">
                          Scroll down and tap <strong>Add to Home Screen</strong>, then{' '}
                          <strong>Add</strong>.
                        </span>
                      </li>
                    </ol>
                  ) : isAndroid ? (
                    <ol className="space-y-2.5 text-xs text-[var(--text)]">
                      <li className="flex items-start gap-2.5">
                        <span className="h-5 w-5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span className="leading-relaxed">
                          Open WinterArc in <strong>Chrome</strong> and tap the{' '}
                          <strong>⋮</strong> menu in the top-right corner.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="h-5 w-5 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span className="leading-relaxed">
                          Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>
                          ).
                        </span>
                      </li>
                    </ol>
                  ) : (
                    <div className="space-y-2.5 text-xs text-[var(--text)]">
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 space-y-1">
                        <div className="font-semibold">Android (Chrome)</div>
                        <p className="text-[var(--muted)] leading-relaxed">
                          Tap the <strong>⋮</strong> menu → <strong>Install app</strong> or{' '}
                          <strong>Add to Home screen</strong>.
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 space-y-1">
                        <div className="font-semibold">iPhone / iPad (Safari)</div>
                        <p className="text-[var(--muted)] leading-relaxed">
                          Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setGuideOpen(false)}
                    className="w-full h-10 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                  >
                    Got it
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        data-pwa-install-btn="true"
        onClick={handleClick}
        aria-label={label}
        className={buttonClass}
      >
        <Smartphone className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.7} />
        <span className="truncate">{label}</span>
      </button>
      {modal}
    </>
  );
};
