/** App-wide constants. Change the shop name here. */
export const SHOP_NAME = 'Sharma Kirana Store';
export const SHOP_NAME_HI = 'शर्मा किराना स्टोर';

/**
 * UPI ID used in payment reminders, the "Pay via UPI" link and the QR code.
 * DEMO VALUE ONLY — "@demo" is not a real bank handle. Replace it with the shop's own UPI ID.
 */
export const SHOP_UPI_ID = 'sharma.kirana@demo';

/** Versioned localStorage keys. Bump STORAGE_VERSION when the state shape changes. */
export const STORAGE_VERSION = 2;
export const STORAGE_KEY = 'bolkhata:v2';
export const PREF_LANG_KEY = 'bolkhata:lang';
export const PREF_MUTE_KEY = 'bolkhata:muted';

/** Reorder suggestion = ceil(min − stock) + ceil(min × REORDER_BUFFER_RATIO). */
export const REORDER_BUFFER_RATIO = 0.5;

/** Quick-adjust step for the +/- stock buttons. */
export const STOCK_STEP = 1;

/** Udhaar open this many days or more is flagged "purana baaki" (overdue). */
export const OVERDUE_DAYS = 15;
