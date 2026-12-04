import { useEffect, useRef } from 'react';

const INTERACTIVE = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);

/** True when no text field (or other control that uses Space) has focus. */
function spaceIsFree() {
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  if (!el || el === document.body) return true;
  if (INTERACTIVE.has(el.tagName) || el.isContentEditable) return false;
  if (el.getAttribute && el.getAttribute('role') === 'button') return false;
  return true;
}

/**
 * Hold Space to talk (only when nothing interactive is focused and no modal is open).
 * @param {{ enabled:boolean, onDown:()=>void, onUp:()=>void }} opts
 */
export function usePushToTalk({ enabled, onDown, onUp }) {
  const held = useRef(false);
  const downRef = useRef(onDown);
  const upRef = useRef(onUp);
  downRef.current = onDown;
  upRef.current = onUp;

  useEffect(() => {
    if (!enabled) return undefined;
    const kd = (e) => {
      if (e.code !== 'Space' || e.repeat || held.current || !spaceIsFree()) return;
      e.preventDefault();
      held.current = true;
      downRef.current?.();
    };
    const ku = (e) => {
      if (e.code !== 'Space' || !held.current) return;
      e.preventDefault();
      held.current = false;
      upRef.current?.();
    };
    const blur = () => {
      if (held.current) {
        held.current = false;
        upRef.current?.();
      }
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
    };
  }, [enabled]);
}
