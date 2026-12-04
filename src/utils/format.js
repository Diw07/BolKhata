/** format.js — money, quantity, time, WhatsApp and clipboard helpers. */
import { SHOP_NAME, SHOP_NAME_HI, SHOP_UPI_ID } from '../config.js';

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹4,500 (integer rupees, Indian grouping). */
export const inr = (n) => `₹${inrFmt.format(Math.round(Number(n) || 0))}`;

/** Plain number with up to 3 decimals, trailing zeros removed: 2 → "2", 1.5 → "1.5". */
export const fmtNum = (n) => {
  const v = Math.round((Number(n) || 0) * 1000) / 1000;
  return String(v);
};

/** Short unit for display. */
export const unitShort = (unit) => ({ kg: 'kg', L: 'L', packet: 'pkt' }[unit] || unit || '');

/** Spoken unit word (Hinglish). */
export const unitWord = (unit) => ({ kg: 'kilo', L: 'litre', packet: 'packet' }[unit] || unit || '');

/** "₹44/kg" or "" when no price is set. */
export const rateLabel = (price, unit) => (price > 0 ? `${inr(price)}/${unitShort(unit)}` : '');

/** "4 kg", "1.5 L", "6 pkt" */
export const fmtQty = (n, unit) => `${fmtNum(n)} ${unitShort(unit)}`.trim();

/** "30 Nov" */
export const dayLabel = (ts) =>
  new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** "14:05" */
export const timeLabel = (ts) =>
  new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

/** Whole calendar days from ts to now (local midnight to midnight; never negative). */
export const daysSince = (ts, now = Date.now()) => {
  const a = new Date(ts);
  const b = new Date(now);
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.max(0, Math.round((db - da) / 86400000));
};

/** Same local calendar day? */
export const isSameDay = (a, b) => {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};

/** "+91 90000 00001" → "919000000001" (digits only, with country code). */
export const waDigits = (phone) => String(phone || '').replace(/\D/g, '');

/**
 * UPI deep link (NPCI "upi://pay" format). On a phone it opens any UPI app (GPay, PhonePe, Paytm, BHIM)
 * with payee, amount and note filled in; the payer still confirms in their own app.
 * @param {number} amount rupees
 * @param {string} [note]
 */
export function upiLink(amount, note = '', upiId = SHOP_UPI_ID, shopName = SHOP_NAME) {
  const params = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(shopName)}`,
    `am=${(Math.round(Number(amount) || 0)).toFixed(2)}`,
    'cu=INR',
  ];
  if (note) params.push(`tn=${encodeURIComponent(note)}`);
  return `upi://pay?${params.join('&')}`;
}

/** Bilingual reminder: a polite Hindi paragraph, then an English one. Both name the UPI ID. */
export function reminderMessage(customer, shopName = SHOP_NAME, upiId = SHOP_UPI_ID) {
  const amt = inr(customer.balance);
  const hiName = customer.nameHi || customer.name;
  const hiShop = shopName === SHOP_NAME ? SHOP_NAME_HI : shopName;
  return (
    `नमस्ते ${hiName} जी, ${hiShop} में आपका ${amt} उधार बाकी है। सुविधा अनुसार UPI (${upiId}) से जमा कर दीजिए। धन्यवाद।` +
    `\n\nHello ${customer.name}, a gentle reminder from ${shopName}: ${amt} is pending on your khata. ` +
    `You can pay by UPI to ${upiId}. Thank you!`
  );
}

/** One wa.me link per customer (never open many at once — popup blockers stop it). */
export const waLink = (phone, message) => `https://wa.me/${waDigits(phone)}?text=${encodeURIComponent(message)}`;
// With no number, wa.me/?text=… opens WhatsApp and lets the shopkeeper pick the contact.

/** Plain-text distributor reorder list. */
export function reorderText(reorder, shopName = SHOP_NAME, now = Date.now()) {
  const lines = [
    `${shopName} — Reorder list (${dayLabel(now)})`,
    '',
    ...reorder.map(
      (r, i) => `${i + 1}. ${r.name} (${r.local}) — stock ${fmtQty(r.stock, r.unit)}, need ${fmtQty(r.need, r.unit)}`,
    ),
  ];
  if (!reorder.length) lines.push('Sab stock theek hai — kuch nahi mangwana.');
  return lines.join('\n');
}

/**
 * Copy text with navigator.clipboard, falling back to a hidden textarea + execCommand.
 * @returns {Promise<boolean>}
 */
export async function copyText(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
