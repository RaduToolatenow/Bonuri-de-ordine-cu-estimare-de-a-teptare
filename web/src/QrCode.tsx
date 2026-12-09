import qrcode from 'qrcode-generator';

/** The light border a reader needs around the code, in squares (the QR standard asks for 4). */
const QUIET_ZONE = 4;

/**
 * D-018: a QR code drawn as one SVG path, in classes over the tokens (no inline style, CSP D-007).
 * It reads dark on light in both themes: some phones cannot scan an inverted code.
 */
export function QrCode({ text, label }: { text: string; label: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const size = count + QUIET_ZONE * 2;
  let squares = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) squares += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <rect className="qr-bg" width={size} height={size} />
      <path className="qr-dots" d={squares} />
    </svg>
  );
}
