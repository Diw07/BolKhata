/** Rubber-stamp intent tags: bordered, uppercase, slightly rotated, never filled. */
const STAMPS = {
  UDHAAR: { text: '+Udhaar', cls: 'text-sindoor-tx' },
  JAMA: { text: 'Jama', cls: 'text-tulsi' },
  STOCK_OUT: { text: '−Stock', cls: 'text-sindoor-tx' },
  STOCK_IN: { text: '+Stock', cls: 'text-neel' },
  UNDO: { text: 'Undo', cls: 'text-muted' },
  SUDHAAR: { text: 'Sudhaar', cls: 'text-amber' },
  UNDONE: { text: 'Cancelled', cls: 'text-muted' },
  SEED: { text: 'Seed', cls: 'text-muted' },
  RATE: { text: 'Rate', cls: 'text-neel' },
  NEW: { text: 'Naya', cls: 'text-neel' },
};

export default function Stamp({ tag, className = '' }) {
  const s = STAMPS[tag] || { text: tag, cls: 'text-muted' };
  return <span className={`stamp ${s.cls} ${className}`}>{s.text}</span>;
}
