import { useEffect, useState } from 'react';

/* =====================================================================
   Defi Brandak : ecran de lancement (gabarit "splash" du pack).
   Il reste affiche au moins 3 secondes, le temps de joindre l'API du
   musee, puis s'efface en fondu.
   ===================================================================== */

const MIN_DURATION_MS = 3000;
const HEALTH_TIMEOUT_MS = 2800;
const FADE_MS = 450;

type Link = 'pending' | 'online' | 'offline';

async function pingMuseum(): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
  try {
    const res = await fetch('/api/health', { signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [link, setLink] = useState<Link>('pending');
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let alive = true;
    const wait = new Promise((r) => window.setTimeout(r, MIN_DURATION_MS));
    const ping = pingMuseum().then((ok) => alive && setLink(ok ? 'online' : 'offline'));
    Promise.all([wait, ping]).then(() => {
      if (!alive) return;
      setLeaving(true);
      window.setTimeout(() => alive && onDone(), FADE_MS);
    });
    return () => {
      alive = false;
    };
  }, [onDone]);

  const status =
    link === 'pending' ? 'Connexion au musée…' : link === 'online' ? 'Connecté au musée' : 'Visite en mode hors ligne';

  return (
    <div className={`splash ${leaving ? 'is-leaving' : ''}`} role="status" aria-live="polite" aria-label={`Boss Time : ${status}`}>
      <img className="splash__art" src={`${import.meta.env.BASE_URL}brand/splash.jpg`} alt="" aria-hidden="true" />
      <div className="splash__content">
        <h1 className="splash__name">Boss Time</h1>
        <p className="splash__tag">Le Musée des Réussites de l'Humanité</p>
        <div className="splash__progress" aria-hidden="true">
          <span />
        </div>
        <p className="splash__status">{status}</p>
      </div>
    </div>
  );
}
