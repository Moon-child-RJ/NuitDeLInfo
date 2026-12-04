import { useState, type FormEvent } from 'react';
import { ONBOARDING_SLIDES } from '../../data/onboardingData';
import { OnboardingArt } from './Illustrations';
import { PenguinGuide } from '../visual-novel/PenguinGuide';
import { Icon } from '../common/Icon';
import type { PenguinConfig } from '../../types/museum';
import { MuseumBackdrop } from '../scenery/MuseumBackdrop';
import '../scenery/scenery.css';
import './brandak.css';

/* =====================================================================
   Defi Brandak : ecran d'accueil structure selon les gabarits
   d'onboarding (illustration, titre, texte, pagination, CTA),
   suivi d'une carte de profil pour saisir le pseudonyme.
   ===================================================================== */

interface OnboardingScreenProps {
  penguin: PenguinConfig;
  onComplete: (username: string) => void;
}

export function OnboardingScreen({ penguin, onComplete }: OnboardingScreenProps) {
  const [index, setIndex] = useState(0);
  const [name, setName] = useState('');
  const total = ONBOARDING_SLIDES.length;
  const onProfile = index >= total;
  const slide = ONBOARDING_SLIDES[Math.min(index, total - 1)];
  const trimmed = name.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed.length > 0) onComplete(trimmed.slice(0, 32));
  };

  return (
    <div className="onboarding">
      <div className="scenery" aria-hidden="true"><MuseumBackdrop /></div>
      <div className="onboarding__brand">
        <img className="onboarding__logo" src={`${import.meta.env.BASE_URL}brand/app-icon-192.png`} alt="" width={44} height={44} />
        <div>
          <strong>Boss Time</strong>
          <span className="onboarding__tagline">Le Musée des Réussites de l'Humanité</span>
        </div>
      </div>

      <main className="onboarding__card panel" aria-live="polite">
        {!onProfile ? (
          <div key={index} className="onboarding__slide rise-in">
            <div className="onboarding__art">
              <OnboardingArt kind={slide.illustration} />
            </div>
            <span className="eyebrow">{slide.eyebrow}</span>
            <h1 className="onboarding__title">{slide.title}</h1>
            <p className="onboarding__text">{slide.text}</p>
          </div>
        ) : (
          <form className="onboarding__slide onboarding__profile rise-in" onSubmit={submit}>
            <span className="eyebrow">Carte de visiteur</span>
            <div className="profile-card">
              <div className="profile-card__avatar">
                <PenguinGuide config={penguin} expression="happy" size={86} idPrefix="onb-" />
              </div>
              <div className="profile-card__body">
                <span className="profile-card__label mono">VISITEUR TEMPOREL</span>
                <strong className="profile-card__name">{trimmed || 'Votre nom'}</strong>
                <span className="profile-card__meta">Accès : 3 étages, 15 portes</span>
              </div>
              <span className="profile-card__badge">
                <Icon name="clock" size={14} /> 2046
              </span>
            </div>
            <label className="onboarding__label" htmlFor="visitor-name">
              Comment vous appelez-vous, voyageur ?
            </label>
            <input
              id="visitor-name"
              className="onboarding__input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              placeholder="Pseudonyme"
              autoComplete="nickname"
              autoFocus
            />
            <button type="submit" className="btn btn--primary onboarding__cta" disabled={!trimmed}>
              Entrer dans le musée <Icon name="arrow-right" size={16} />
            </button>
          </form>
        )}

        <footer className="onboarding__footer">
          <div className="onboarding__dots" role="tablist" aria-label="Progression">
            {[...Array(total + 1)].map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === index}
                aria-label={i < total ? `Étape ${i + 1}` : 'Carte de visiteur'}
                className={`onboarding__dot ${i === index ? 'is-active' : ''}`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          {!onProfile && (
            <div className="onboarding__nav">
              <button className="btn btn--ghost btn--sm" onClick={() => setIndex(total)}>
                Passer
              </button>
              <button className="btn btn--primary btn--sm" onClick={() => setIndex((i) => i + 1)}>
                Suivant <Icon name="arrow-right" size={14} />
              </button>
            </div>
          )}
        </footer>
      </main>

      <p className="onboarding__credit">
        Nuit de l'Info 2026 / 20e édition. Musée ouvert à toutes et tous : navigation complète au clavier.
      </p>
    </div>
  );
}
