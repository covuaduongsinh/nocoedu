import qrcode from 'qrcode-generator';
import type { ReactElement } from 'react';

/** The white border a scanner needs around a QR code, in modules. */
const QUIET = 4;

/**
 * A QR code drawn as one SVG path, black on white whatever the theme: it is printed on paper and read by a camera.
 * Error correction `M` (about 15%) forgives a smudged or folded certificate.
 */
export function QrCode(props: {
  readonly value: string;
  readonly label: string;
  readonly className?: string;
}): ReactElement {
  const qr = qrcode(0, 'M');
  qr.addData(props.value);
  qr.make();
  const count = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row += 1)
    for (let col = 0; col < count; col += 1)
      if (qr.isDark(row, col)) path += `M${col + QUIET} ${row + QUIET}h1v1h-1z`;
  const size = count + QUIET * 2;
  return (
    <svg
      role='img'
      aria-label={props.label}
      data-qr-value={props.value}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering='crispEdges'
      className={props.className}
    >
      <rect width={size} height={size} fill='#fff' />
      <path d={path} fill='#000' />
    </svg>
  );
}
