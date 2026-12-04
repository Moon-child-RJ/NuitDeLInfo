import { useRef, useState } from 'react';
import type { PenguinConfig } from '../../types/museum';
import { PenguinGuide } from '../visual-novel/PenguinGuide';
import { Icon } from '../common/Icon';
import { BrandQrCode, BRAND_NAVY, useDataUrl } from './BrandQrCode';
import './brandak.css';

/* =====================================================================
   Defi Brandak : carte de profil de Popo, d'apres le gabarit "card
   profile" du pack (carte bleu marine, nom, badge de role, QR code,
   portrait, logo et adresse du site). Le portrait est celui de Popo,
   avec la tenue choisie par le visiteur. Exportable en PNG.
   ===================================================================== */

/** Adresse publique du site : VITE_PUBLIC_URL, sinon l'origine si elle n'est pas locale, sinon le site de l'evenement. */
const EVENT_URL = 'https://www.nuitdelinfo.com';
function publicUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window === 'undefined') return EVENT_URL;
  const { origin, hostname } = window.location;
  const local = hostname === 'localhost' || hostname.endsWith('.localhost') || /^(127\.|10\.|192\.168\.|0\.0\.0\.0|\[::1\])/.test(hostname);
  return local ? EVENT_URL : `${origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
}

const W = 1080;
const H = 1350;
const CARD = { x: 110, y: 120, w: 860, h: 1110 };

export function PopoProfileCard({ penguin }: { penguin: PenguinConfig }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [exporting, setExporting] = useState(false);
  const appIcon = useDataUrl(`${import.meta.env.BASE_URL}brand/app-icon-192.png`);
  const origin = publicUrl();
  const host = origin.replace(/^https?:\/\/(www\.)?/, '');

  const exportPng = async () => {
    const node = svgRef.current;
    if (!node) return;
    setExporting(true);
    try {
      const clone = node.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(W));
      clone.setAttribute('height', String(H));
      const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Rendu SVG impossible'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      canvas.getContext('2d')?.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'carte-popo-boss-time.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="popo-card">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="popo-card__svg" role="img" aria-label="Carte de présentation de Popo, pingouin conservateur de Boss Time">
        <defs>
          <clipPath id="popo-card-clip">
            <rect x={CARD.x} y={CARD.y} width={CARD.w} height={CARD.h} rx="48" />
          </clipPath>
          <clipPath id="popo-card-photo">
            <rect x="174" y="504" width="732" height="572" rx="32" />
          </clipPath>
          <linearGradient id="popo-card-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#1d3170" />
            <stop offset="0.55" stopColor={BRAND_NAVY} />
            <stop offset="1" stopColor="#0d1736" />
          </linearGradient>
          <linearGradient id="popo-card-curve" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3b55a0" stopOpacity="0.55" />
            <stop offset="1" stopColor="#24365f" stopOpacity="0.15" />
          </linearGradient>
          <radialGradient id="popo-card-glow" cx="0.85" cy="0.05" r="0.6">
            <stop offset="0" stopColor="#8fb2ff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#8fb2ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="popo-card-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c9d1e4" />
            <stop offset="1" stopColor="#9aa6c2" />
          </linearGradient>
          <linearGradient id="popo-card-photo-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9eef8" />
            <stop offset="0.62" stopColor="#c4cee3" />
            <stop offset="1" stopColor="#9eabc8" />
          </linearGradient>
          <radialGradient id="popo-card-spot" cx="0.5" cy="0.3" r="0.55">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="popo-card-gold" x1="0" x2="1">
            <stop offset="0" stopColor="#f6dc9a" />
            <stop offset="0.5" stopColor="#e8c234" />
            <stop offset="1" stopColor="#c69a4c" />
          </linearGradient>
          <filter id="popo-card-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="18" stdDeviation="22" floodColor="#0a1230" floodOpacity="0.35" />
          </filter>
        </defs>

        {/* Carte arriere inclinee */}
        <rect
          x={CARD.x + 36}
          y={CARD.y + 44}
          width={CARD.w}
          height={CARD.h}
          rx="48"
          fill="url(#popo-card-back)"
          transform={`rotate(-2.6 ${CARD.x + CARD.w} ${CARD.y + CARD.h})`}
        />

        {/* Carte */}
        <g filter="url(#popo-card-shadow)">
          <rect x={CARD.x} y={CARD.y} width={CARD.w} height={CARD.h} rx="48" fill="url(#popo-card-bg)" />
        </g>
        <g clipPath="url(#popo-card-clip)">
          <rect x={CARD.x} y={CARD.y} width={CARD.w} height={CARD.h} fill="url(#popo-card-glow)" />
          <path d={`M600 ${CARD.y} C 650 230, 640 460, 720 530 S ${CARD.x + CARD.w} 600, ${CARD.x + CARD.w} 600 V ${CARD.y} Z`} fill="url(#popo-card-curve)" />
          {/* fines lignes de guilloche */}
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M${CARD.x} ${1170 - i * 26} C 400 ${1120 - i * 30}, 700 ${1210 - i * 22}, ${CARD.x + CARD.w} ${1140 - i * 28}`}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.05"
              strokeWidth="2"
            />
          ))}
        </g>
        <rect x={CARD.x + 14} y={CARD.y + 14} width={CARD.w - 28} height={CARD.h - 28} rx="36" fill="none" stroke="url(#popo-card-gold)" strokeOpacity="0.45" strokeWidth="2" />

        {/* Nom et role */}
        <text x="174" y="214" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="22" fontWeight="600" letterSpacing="5" fill="#e8c234">
          GUIDE OFFICIEL
        </text>
        <text x="168" y="318" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="120" fontWeight="800" letterSpacing="-5" fill="#ffffff">
          Popo
        </text>
        <rect x="174" y="404" width="318" height="56" rx="28" fill="#ffffff" />
        <circle cx="206" cy="432" r="9" fill="url(#popo-card-gold)" />
        <text x="226" y="441" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="24" fontWeight="650" fill={BRAND_NAVY}>
          Pingouin conservateur
        </text>

        {/* QR code au style du pack */}
        <g filter="url(#popo-card-shadow)">
          <BrandQrCode text={origin} size={196} x={710} y={180} />
        </g>
        <text x="808" y="410" textAnchor="middle" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="15" fontWeight="600" letterSpacing="3" fill="#ffffff" fillOpacity="0.55">
          SCANNEZ-MOI
        </text>

        {/* Portrait */}
        <g clipPath="url(#popo-card-photo)">
          <rect x="174" y="504" width="732" height="572" fill="url(#popo-card-photo-bg)" />
          {/* arche de galerie en fond */}
          <path d="M370 1076 V 720 a 170 170 0 0 1 340 0 V 1076" fill="#ffffff" fillOpacity="0.35" />
          <path d="M370 1076 V 720 a 170 170 0 0 1 340 0 V 1076" fill="none" stroke="url(#popo-card-gold)" strokeOpacity="0.6" strokeWidth="6" />
          <rect x="174" y="504" width="732" height="572" fill="url(#popo-card-spot)" />
          <rect x="174" y="1012" width="732" height="64" fill="#8e9bb9" fillOpacity="0.35" />
          <g transform="translate(375 610)">
            <PenguinGuide config={penguin} expression="proud" size={330} idPrefix="card-popo-" title="Popo" />
          </g>
          {/* puces d'informations */}
          <g fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="18" fontWeight="600">
            <rect x="198" y="528" width="150" height="40" rx="20" fill="#ffffff" fillOpacity="0.85" />
            <text x="273" y="554" textAnchor="middle" fill={BRAND_NAVY}>
              Depuis 2046
            </text>
            <rect x="708" y="528" width="174" height="40" rx="20" fill={BRAND_NAVY} fillOpacity="0.85" />
            <text x="795" y="554" textAnchor="middle" fill="#ffffff">
              15 salles · 3 étages
            </text>
          </g>
        </g>

        {/* Pied de carte */}
        <image href={appIcon} x="174" y="1116" width="62" height="62" />
        <text x="252" y="1144" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="26" fontWeight="700" fill="#ffffff">
          Boss Time
        </text>
        <text x="252" y="1172" fontFamily="Inter, -apple-system, Arial, sans-serif" fontSize="16" fill="#ffffff" fillOpacity="0.6">
          Le Musée des Réussites de l'Humanité
        </text>
        <text x="906" y="1158" textAnchor="end" fontFamily="'SF Mono', 'JetBrains Mono', Menlo, monospace" fontSize="22" fill="#ffffff" fillOpacity="0.85">
          {host.length > 24 ? `${host.slice(0, 23)}…` : host}
        </text>
      </svg>

      <button className="btn btn--primary" onClick={exportPng} disabled={exporting}>
        <Icon name="download" size={16} /> {exporting ? 'Génération...' : 'Télécharger la carte'}
      </button>
    </div>
  );
}
