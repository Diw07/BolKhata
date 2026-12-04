import { useEffect } from 'react';

/** Small confirmation toast above the mobile dock. */
export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [toast, onDone]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--dock-h)+16px+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 lg:bottom-6"
    >
      {toast && (
        <p
          className={`edge pointer-events-auto border border-l-4 border-rule-strong bg-surface px-4 py-2.5 text-[15px] ${
            toast.tone === 'error' ? 'border-l-sindoor' : 'border-l-tulsi'
          }`}
        >
          {toast.text}
        </p>
      )}
    </div>
  );
}
