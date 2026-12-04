import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

/* =====================================================================
   QR code au style du modele Brandak : modules arrondis, reperes en
   anneaux bleu marine aux coins arrondis, logo lune dore au centre.
   Rendu en SVG pur pour rester exportable (PNG/SVG).
   ===================================================================== */

export const BRAND_NAVY = '#172751';
const MOON_LOGO = `${import.meta.env.BASE_URL}brand/moon-logo.png`;
const LOGO_RATIO = 138 / 170;

/** Convertit une image en data URL pour qu'elle survive a l'export SVG -> PNG. */
export function useDataUrl(src: string): string {
  const [url, setUrl] = useState(src);
  useEffect(() => {
    let alive = true;
    fetch(src)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(blob);
          }),
      )
      .then((data) => alive && setUrl(data))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [src]);
  return url;
}

interface BrandQrCodeProps {
  text: string;
  /** Cote total en unites SVG */
  size: number;
  x?: number;
  y?: number;
  /** Afficher la lune au centre */
  logo?: boolean;
  moduleColor?: string;
  finderColor?: string;
}

function isFinder(x: number, y: number, n: number): boolean {
  const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7;
  return inBox(0, 0) || inBox(n - 7, 0) || inBox(0, n - 7);
}

export function BrandQrCode({
  text,
  size,
  x = 0,
  y = 0,
  logo = true,
  moduleColor = '#131418',
  finderColor = BRAND_NAVY,
}: BrandQrCodeProps) {
  const logoHref = useDataUrl(MOON_LOGO);

  const { n, d, hole } = useMemo(() => {
    const qr = QRCode.create(text, { errorCorrectionLevel: logo ? 'H' : 'M' });
    const count = qr.modules.size;
    // zone degagee au centre pour le logo (environ 22 % du code)
    const holeSize = logo ? Math.floor(count * 0.24) | 1 : 0;
    const h0 = Math.floor((count - holeSize) / 2);
    const inHole = (mx: number, my: number) => logo && mx >= h0 && mx < h0 + holeSize && my >= h0 && my < h0 + holeSize;
    let path = '';
    const pad = 0.1;
    const s = 1 - pad * 2;
    const r = 0.28;
    for (let my = 0; my < count; my++) {
      for (let mx = 0; mx < count; mx++) {
        if (!qr.modules.get(mx, my) || isFinder(mx, my, count) || inHole(mx, my)) continue;
        const px = mx + pad;
        const py = my + pad;
        path += `M${px + r} ${py}h${s - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${s - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${s - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${s - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
      }
    }
    return { n: count, d: path, hole: { start: h0, size: holeSize } };
  }, [text, logo]);

  // marge blanche de 2 modules autour du code
  const quiet = 2;
  const unit = size / (n + quiet * 2);
  const finders = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];

  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={size} height={size} rx={unit * 3} fill="#ffffff" />
      <g transform={`translate(${quiet * unit} ${quiet * unit}) scale(${unit})`}>
        <path d={d} fill={moduleColor} />
        {finders.map(([fx, fy]) => (
          <g key={`${fx}-${fy}`}>
            <rect x={fx + 0.5} y={fy + 0.5} width={6} height={6} rx={2} fill="none" stroke={finderColor} strokeWidth={1} />
            <rect x={fx + 2} y={fy + 2} width={3} height={3} rx={1} fill={finderColor} />
          </g>
        ))}
        {logo && (
          <image
            href={logoHref}
            x={hole.start + (hole.size - hole.size * 0.8 * LOGO_RATIO) / 2}
            y={hole.start + hole.size * 0.1}
            width={hole.size * 0.8 * LOGO_RATIO}
            height={hole.size * 0.8}
          />
        )}
      </g>
    </g>
  );
}
