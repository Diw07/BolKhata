import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/**
 * UPI QR code rendered locally as SVG (no network call, no external QR service).
 * Any UPI app can scan it; the payer still confirms the amount in their own app.
 */
export default function UpiQr({ link, size = 148, label = 'UPI QR code' }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [link]);
  return (
    <div
      role="img"
      aria-label={label}
      className="shrink-0 bg-white p-1"
      style={{ width: size, height: size }}
      // SVG is generated locally from our own string; no user HTML is injected.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
