import { Copy, ExternalLink, IndianRupee } from 'lucide-react';
import UpiQr from './UpiQr.jsx';
import Modal from './Modal.jsx';
import { reminderMessage, waLink, waDigits, copyText, inr, upiLink } from '../utils/format.js';
import { SHOP_NAME, SHOP_UPI_ID } from '../config.js';

/** Bilingual reminder preview for one customer: Open WhatsApp / Copy text. */
export default function WhatsAppPreviewModal({ customer, onClose, onToast }) {
  const open = !!customer;
  const msg = customer ? reminderMessage(customer, SHOP_NAME) : '';
  const [hi, en] = msg.split('\n\n');
  const upi = customer ? upiLink(customer.balance, `Khata ${customer.name}`) : '';
  return (
    <Modal open={open} onClose={onClose} title="WhatsApp reminder" titleHi="याद दिलाएं">
      {customer && (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[17px] font-semibold">{customer.name}</p>
            <p className="num text-sindoor-tx">{inr(customer.balance)}</p>
          </div>
          <p className="num text-[13px] text-muted">
            {customer.phone
              ? `${customer.phone} · demo number · wa.me/${waDigits(customer.phone)}`
              : 'No phone saved — WhatsApp will ask you to pick the contact'}
          </p>
          <div className="mt-4 border border-rule bg-ink px-4 py-3">
            <p lang="hi" className="deva text-[16px] leading-relaxed">
              {hi}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-paper">{en}</p>
            <p className="num mt-2 text-right text-[11px] text-muted">— {SHOP_NAME}</p>
          </div>
          <div className="mt-4 flex items-start gap-4 border border-rule px-4 py-3">
            <UpiQr link={upi} label={`UPI QR for ${inr(customer.balance)} to ${SHOP_UPI_ID}`} />
            <div className="min-w-0 text-[14px]">
              <p className="eyebrow">UPI se bhugtaan</p>
              <p className="num mt-1 break-all text-[15px]">{SHOP_UPI_ID}</p>
              <p className="num text-neel">{inr(customer.balance)}</p>
              <p className="mt-2 text-[12px] text-muted">
                Customer scans this in any UPI app, or taps “Pay via UPI” on a phone. Demo UPI ID — set your own in
                src/config.js. Payment is confirmed in the customer’s app; mark it here with “… jama”.
              </p>
              <a className="btn mt-2 min-h-[40px] text-[14px]" href={upi}>
                <IndianRupee size={16} strokeWidth={1.5} aria-hidden="true" />
                Pay via UPI
              </a>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="btn btn-primary" href={waLink(customer.phone, msg)} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} strokeWidth={1.5} aria-hidden="true" />
              Open WhatsApp
            </a>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const ok = await copyText(msg);
                onToast(ok ? 'Message copy ho gaya' : 'Copy nahi hua', ok ? 'ok' : 'error');
              }}
            >
              <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
              Copy text
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
