import { useMemo, useRef, useState } from 'react';
import type { PenguinConfig } from '../../types/museum';
import { PenguinGuide } from '../visual-novel/PenguinGuide';
import { Icon } from '../common/Icon';
import { BrandQrCode, useDataUrl } from './BrandQrCode';
import './brandak.css';

/* =====================================================================
   Defi Brandak (detournement creatif) : Pass Officiel de Conservateur
   2046, genere dynamiquement en SVG puis exportable en PNG ou SVG.
   ===================================================================== */

interface CuratorPassCardProps {
  username: string;
  visitorId: string | null;
  penguin: PenguinConfig;
  doorsExplored: number;
  totalDoors: number;
  anomaliesFound: number;
  totalAnomalies: number;
  lucidity: number;
}

const W = 1000;
const H = 620;

function rankFor(doors: number, total: number): string {
  if (doors >= total) return 'Conservateur en Chef';
  if (doors >= 10) return 'Conservateur Principal';
  if (doors >= 5) return 'Conservateur Associé';
  return 'Conservateur Stagiaire';
}

/** Somme de controle courte (FNV-1a) pour le code de validation du pass. */
function checksum(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
}

export function CuratorPassCard(props: CuratorPassCardProps) {
  const { username, visitorId, penguin, doorsExplored, totalDoors, anomaliesFound, totalAnomalies, lucidity } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const [exporting, setExporting] = useState(false);
  const appIcon = useDataUrl(`${import.meta.env.BASE_URL}brand/app-icon-192.png`);

  const passNumber = useMemo(() => {
    const seed = `${visitorId ?? username}|${doorsExplored}|${anomaliesFound}`;
    return `CM46-${checksum(seed)}`;
  }, [visitorId, username, doorsExplored, anomaliesFound]);

  const qrText = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://chrono-musee.local';
    const payload = new URLSearchParams({
      pass: passNumber,
      n: username,
      d: String(doorsExplored),
      a: String(anomaliesFound),
    });
    return `${origin}${import.meta.env.BASE_URL}?${payload.toString()}`;
  }, [passNumber, username, doorsExplored, anomaliesFound]);

  const rank = rankFor(doorsExplored, totalDoors);
  const issued = new Date();
  const issuedLabel = `${String(issued.getDate()).padStart(2, '0')}.${String(issued.getMonth() + 1).padStart(2, '0')}.2046`;
  const progress = Math.round((doorsExplored / totalDoors) * 100);

  const serialize = (): string => {
    const node = svgRef.current;
    if (!node) return '';
    const clone = node.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(W));
    clone.setAttribute('height', String(H));
    return new XMLSerializer().serializeToString(clone);
  };

  const triggerDownload = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const fileBase = `pass-conservateur-2046-${username.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'visiteur'}`;

  const exportSvg = () => {
    const blob = new Blob([serialize()], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `${fileBase}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportPng = async () => {
    setExporting(true);
    try {
      const blob = new Blob([serialize()], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Rendu SVG impossible'));
        img.src = url;
      });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponible');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      triggerDownload(canvas.toDataURL('image/png'), `${fileBase}.png`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="pass">
      <div className="pass__frame">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="pass__svg"
          role="img"
          aria-label={`Pass Officiel de Conservateur 2046 de ${username}, ${doorsExplored} portes explorées sur ${totalDoors}`}
        >
          <defs>
            <linearGradient id="pass-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#151a2c" />
              <stop offset="0.6" stopColor="#0d1020" />
              <stop offset="1" stopColor="#1b1426" />
            </linearGradient>
            <linearGradient id="pass-gold" x1="0" x2="1">
              <stop offset="0" stopColor="#f1d79b" />
              <stop offset="0.5" stopColor="#d8b46a" />
              <stop offset="1" stopColor="#9c7a3f" />
            </linearGradient>
            <linearGradient id="pass-holo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#5ee7ff" stopOpacity="0.9" />
              <stop offset="0.5" stopColor="#a77bff" stopOpacity="0.9" />
              <stop offset="1" stopColor="#ff2e88" stopOpacity="0.9" />
            </linearGradient>
            <pattern id="pass-guilloche" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="20" cy="20" r="18" fill="none" stroke="#d8b46a" strokeOpacity="0.07" />
              <circle cx="0" cy="0" r="18" fill="none" stroke="#5ee7ff" strokeOpacity="0.05" />
            </pattern>
          </defs>

          <rect width={W} height={H} rx="36" fill="url(#pass-bg)" />
          <rect width={W} height={H} rx="36" fill="url(#pass-guilloche)" />
          <rect x="14" y="14" width={W - 28} height={H - 28} rx="26" fill="none" stroke="url(#pass-gold)" strokeWidth="2.5" />

          {/* En-tete */}
          <g transform="translate(56 64)">
            <image href={appIcon} x="-2" y="-4" width="48" height="48" />
            <text x="58" y="8" fontFamily="JetBrains Mono, monospace" fontSize="14" letterSpacing="4" fill="#d8b46a">
              BOSS TIME
            </text>
            <text x="58" y="46" fontFamily="Cormorant Garamond, Georgia, serif" fontSize="30" fontWeight="700" fill="#f3ecdd">
              Pass Officiel de Conservateur
            </text>
          </g>
          <g transform={`translate(${W - 230} 58)`}>
            <rect width="174" height="46" rx="23" fill="url(#pass-holo)" opacity="0.18" stroke="url(#pass-holo)" />
            <text x="87" y="29" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="15" fill="#f3ecdd">
              {passNumber}
            </text>
          </g>

          {/* Portrait du guide */}
          <g transform="translate(56 150)">
            <rect width="260" height="330" rx="22" fill="#0b0d14" stroke="#d8b46a" strokeOpacity="0.5" />
            <circle cx="130" cy="150" r="110" fill="url(#pass-holo)" opacity="0.12" />
            <g transform="translate(40 30)">
              <PenguinGuide config={penguin} expression="proud" size={180} idPrefix="pass-" title="Guide personnalisé" />
            </g>
            <text x="130" y="312" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="12" letterSpacing="3" fill="#b9b2a3">
              GUIDE : POPO
            </text>
          </g>

          {/* Identite */}
          <g transform="translate(356 170)">
            <text fontFamily="JetBrains Mono, monospace" fontSize="13" letterSpacing="4" fill="#7e7a72">
              TITULAIRE
            </text>
            <text y="56" fontFamily="Cormorant Garamond, Georgia, serif" fontSize="54" fontWeight="700" fill="#f3ecdd">
              {username.length > 18 ? `${username.slice(0, 17)}.` : username}
            </text>
            <text y="94" fontFamily="Inter, Arial, sans-serif" fontSize="20" fill="#d8b46a">
              {rank}
            </text>

            {/* Statistiques */}
            {[
              { label: 'PORTES EXPLORÉES', value: `${doorsExplored} / ${totalDoors}` },
              { label: 'ANOMALIES', value: `${anomaliesFound} / ${totalAnomalies}` },
              { label: 'LUCIDITÉ', value: `${Math.round(lucidity)} %` },
            ].map((stat, i) => (
              <g key={stat.label} transform={`translate(${i * 150} 140)`}>
                <text fontFamily="JetBrains Mono, monospace" fontSize="10" letterSpacing="1" fill="#7e7a72">
                  {stat.label}
                </text>
                <text y="36" fontFamily="Inter, Arial, sans-serif" fontSize="28" fontWeight="700" fill="#f3ecdd">
                  {stat.value}
                </text>
              </g>
            ))}

            <g transform="translate(0 214)">
              <rect width="370" height="10" rx="5" fill="#232a44" />
              <rect width={Math.max(10, 3.7 * progress)} height="10" rx="5" fill="url(#pass-gold)" />
              <text y="36" fontFamily="Inter, Arial, sans-serif" fontSize="14" fill="#b9b2a3">
                Collection sauvegardée à {progress} %
              </text>
            </g>
          </g>

          {/* QR de validation */}
          <g transform={`translate(${W - 236} 170)`}>
            <BrandQrCode text={qrText} size={180} />
            <text x="90" y="208" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" letterSpacing="2" fill="#b9b2a3">
              SCANNER POUR VALIDER
            </text>
          </g>

          {/* Pied */}
          <g transform={`translate(56 ${H - 70})`}>
            <path d={`M0 0 H${W - 112}`} stroke="#d8b46a" strokeOpacity="0.3" />
            <text y="34" fontFamily="JetBrains Mono, monospace" fontSize="13" fill="#7e7a72">
              Délivré le {issuedLabel}
            </text>
            <text x={W - 112} y="34" textAnchor="end" fontFamily="Cormorant Garamond, Georgia, serif" fontStyle="italic" fontSize="18" fill="#d8b46a">
              « Transmettre, inspirer, construire l'avenir. »
            </text>
          </g>
        </svg>
      </div>

      <div className="pass__actions">
        <button className="btn btn--primary" onClick={exportPng} disabled={exporting}>
          <Icon name="download" size={16} /> {exporting ? 'Génération...' : 'Télécharger en PNG'}
        </button>
        <button className="btn btn--ghost" onClick={exportSvg}>
          <Icon name="download" size={16} /> Version vectorielle (SVG)
        </button>
      </div>
    </div>
  );
}
