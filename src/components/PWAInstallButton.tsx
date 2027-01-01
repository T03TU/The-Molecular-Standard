import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header' | 'card';
  onAfterClick?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  onAfterClick,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Never show install prompt when already launched as an installed standalone app
  if (isInstalled) {
    return null;
  }

  // On header, only show when the browser exposes native install or on iOS
  if (variant === 'header' && !isInstallable && !isIOS) {
    return null;
  }

  async function handleAction() {
    onAfterClick?.();
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  }

  const label = isInstallable
    ? 'Install app'
    : isIOS
    ? 'Install on iPhone'
    : 'Install on phone';

  const trigger =
    variant === 'header' ? (
      <button
        type="button"
        onClick={handleAction}
        title={label}
        aria-label={label}
        className="inline-flex items-center gap-1.5 px-3 py-2 border border-line-strong text-ivory text-xs font-medium rounded-lg hover:bg-panel-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-gold" />
        <span className="hidden sm:inline">{label}</span>
      </button>
    ) : variant === 'card' ? (
      <div className="border border-line bg-panel rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg border border-gold/40 bg-gold/10 flex items-center justify-center text-gold-bright shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-serif text-2xl text-gold-bright">Install on your phone</h2>
            <p className="text-sm text-stone mt-0.5">
              Add Molecular Standard to your home screen for full-screen access with no browser bar.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-2 px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
          <span className="text-xs text-stone-dim">
            {isInstallable
              ? 'Ready for one-tap install in this browser.'
              : 'Works in Chrome (Android/Desktop) and Safari (iPhone/iPad).'}
          </span>
        </div>
      </div>
    ) : (
      <button
        type="button"
        onClick={handleAction}
        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-gold-bright hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );

  return (
    <>
      {trigger}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div
            className="w-full max-w-md border border-line-strong bg-panel rounded-xl p-6 space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium tracking-[0.16em] uppercase text-gold">
                  Mobile Install Guide
                </p>
                <h3 id="pwa-guide-title" className="font-serif text-3xl text-gold-bright mt-0.5">
                  Install Molecular Standard
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-stone hover:text-ivory cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-stone leading-relaxed">
                <p>
                  On iPhone or iPad, add the app from <strong className="text-ivory">Safari</strong>{' '}
                  (or Chrome’s Share menu on iOS 16.4+):
                </p>
                <ol className="list-decimal list-inside space-y-2 text-ivory">
                  <li>
                    Tap the <Share className="inline w-4 h-4 text-gold mx-0.5 -mt-0.5" />{' '}
                    <strong>Share</strong> button in the toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Confirm the name <strong>Molecular</strong> and tap <strong>Add</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-stone leading-relaxed">
                <p>
                  {isAndroid
                    ? 'To install on Android using Chrome:'
                    : 'To install from Chrome on your phone or computer:'}
                </p>
                <ol className="list-decimal list-inside space-y-2 text-ivory">
                  <li>
                    Tap the <strong>three-dot menu (⋮)</strong> in the top-right corner of Chrome.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                  </li>
                  <li>
                    Confirm <strong>Install</strong> — the icon will appear on your home screen.
                  </li>
                </ol>
                <p className="text-xs text-stone-dim pt-2 border-t border-line">
                  Tip: Open the shared app URL directly over HTTPS in Chrome (not inside an
                  embedded preview frame) for the native install banner to appear automatically.
                </p>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-5 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
