import { ROOM_MUSIC } from '../data/roomMusicData';
import { RoomSynth } from './roomSynth';

/* =====================================================================
   Moteur audio de Boss Time (Web Audio API, aucune dependance).
   - Ambiance musee : trio jazz swing (contrebasse, ride, balais, Rhodes).
   - Salle Rave : boucle Hard-Tech / Acid Techno synthetisee en direct
     (kick sature, charleston, clap, ligne de basse acide 303).
   - Rooftop : le morceau Bongololo (public/audio/bongololo.mp3) en boucle.
   ===================================================================== */

type Track = 'none' | 'ambient' | 'hardtech' | 'afro' | 'room';
/** Lieu ou se trouve le visiteur : decide de la musique a (re)lancer */
type Scene = { kind: 'museum' } | { kind: 'room'; id: number } | { kind: 'rave' } | { kind: 'roof' };


const BPM = 152;
const STEPS_PER_BEAT = 4;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.12;

// Ligne acide : demi-tons relatifs a La1 (55 Hz). null = silence.
const ACID_PATTERN: (number | null)[] = [0, 0, 12, 0, 3, null, 0, 15, 0, 7, 0, 12, null, 10, 0, 3];
const ACID_ACCENTS = new Set([2, 7, 11, 13]);
const ACID_SLIDES = new Set([3, 9, 14]);

// Jazz : tempo medium swing et grille de 8 mesures en Fa (notes MIDI).
const JAZZ_BPM = 112;
interface JazzChord {
  root: number;
  minor: boolean;
  voicing: number[];
}
const JAZZ_PROGRESSION: JazzChord[] = [
  { root: 43, minor: true, voicing: [58, 62, 65, 69] }, // Gm9
  { root: 36, minor: false, voicing: [58, 64, 69, 74] }, // C13
  { root: 41, minor: false, voicing: [57, 60, 64, 67] }, // Fmaj9
  { root: 38, minor: true, voicing: [53, 57, 60, 64] }, // Dm9
  { root: 43, minor: true, voicing: [58, 62, 65, 69] }, // Gm9
  { root: 36, minor: false, voicing: [58, 64, 69, 74] }, // C13
  { root: 41, minor: false, voicing: [57, 60, 64, 67] }, // Fmaj9
  { root: 38, minor: false, voicing: [54, 60, 64, 69] }, // D9
];
const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

// Rooftop : morceau Bongololo joue en boucle (fichier dans public/audio).
const ROOFTOP_TRACK_URL = `${import.meta.env.BASE_URL}audio/bongololo.mp3`;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private distortion: WaveShaperNode | null = null;

  private track: Track = 'none';
  private volume = 0.7;
  private muted = false;

  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  private bar = 0;
  private acidOsc: OscillatorNode | null = null;
  private acidFilter: BiquadFilterNode | null = null;
  private acidGain: GainNode | null = null;

  private jazzTimer: number | null = null;
  private jazzNextTime = 0;
  private jazzStep = 0;
  private userSilenced = false;
  private resumeTimer: number | null = null;

  private subscribers = new Set<() => void>();
  private scene: Scene = { kind: 'museum' };
  private roomSynth: RoomSynth | null = null;
  private roomStyle = '';


  /* ---------------- Etat public ---------------- */

  get currentTrack(): Track {
    return this.track;
  }
  /** Style musical en cours dans une salle (affiche dans la scene) */
  get currentStyle(): string {
    if (this.track === 'room') return this.roomStyle;
    if (this.track === 'afro') return 'Bongololo · afro house';
    return '';
  }
  get isMuted(): boolean {
    return this.muted;
  }
  get currentVolume(): number {
    return this.volume;
  }

  subscribe(fn: () => void): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }
  private notify() {
    this.subscribers.forEach((fn) => fn());
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  /* ---------------- Initialisation ---------------- */

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 4;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.ambientBus = ctx.createGain();
      this.ambientBus.gain.value = 0;

      this.musicBus.connect(this.master);
      this.ambientBus.connect(this.master);
      this.master.connect(compressor);
      compressor.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.distortion = ctx.createWaveShaper();
      this.distortion.curve = this.makeDistortionCurve(38);
      this.distortion.oversample = '2x';
      this.distortion.connect(this.musicBus);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 1024;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  /* ---------------- Controles ---------------- */

  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, value));
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    this.notify();
  }

  setMuted(value: boolean) {
    this.muted = value;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(value ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    this.notify();
  }

  toggleMute() {
    this.setMuted(!this.muted);
  }

  /** Coupe tout instantanement (sortie de la salle Rave). */
  stopAll() {
    this.stopHardTech();
    this.stopAfro();
    this.stopRoom();
    this.stopAmbient();
    this.track = 'none';
    this.notify();
  }

  /* ---------------- Ambiance musee : trio jazz swing ---------------- */

  /**
   * Boucle jazz synthetisee : contrebasse en walking bass, ride swing,
   * balais sur 2 et 4, accords facon Rhodes et quelques notes de vibraphone.
   * Grille de 8 mesures en Fa majeur (ii-V-I).
   */
  playAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambientBus) return;
    this.userSilenced = false;
    this.stopHardTech();
    this.stopAfro();
    this.stopRoom();
    if (this.track === 'ambient') return;
    this.track = 'ambient';

    this.ambientBus.gain.cancelScheduledValues(ctx.currentTime);
    this.ambientBus.gain.setValueAtTime(0, ctx.currentTime);
    this.ambientBus.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 1.8);

    this.jazzStep = 0;
    this.jazzNextTime = ctx.currentTime + 0.08;
    this.jazzTimer = window.setInterval(() => this.jazzScheduler(), LOOKAHEAD_MS);
    this.notify();
  }

  /** Relance le jazz si le visiteur ne l'a pas coupe lui-meme (premier geste sur la map). */
  autoStartAmbient() {
    if (this.track === 'none' && !this.userSilenced) this.playAmbient();
  }

  /** Coupe la musique a la demande du visiteur : elle ne redemarre plus seule. */
  silence() {
    this.userSilenced = true;
    this.stopAll();
  }

  private stopAmbient() {
    if (this.jazzTimer !== null) {
      clearInterval(this.jazzTimer);
      this.jazzTimer = null;
    }
    if (this.ambientBus && this.ctx) {
      this.ambientBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.ambientBus.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    if (this.track === 'ambient') this.track = 'none';
  }

  private jazzScheduler() {
    const ctx = this.ctx;
    if (!ctx || this.track !== 'ambient') return;
    const third = 60 / JAZZ_BPM / 3;
    while (this.jazzNextTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      this.playJazzStep(this.jazzStep, this.jazzNextTime, third * 3);
      this.jazzNextTime += third;
      this.jazzStep = (this.jazzStep + 1) % (JAZZ_PROGRESSION.length * 12);
    }
  }

  /** Un pas = un tiers de temps (croche de triolet) : 12 pas par mesure. */
  private playJazzStep(stepIndex: number, t: number, beat: number) {
    const barIndex = Math.floor(stepIndex / 12);
    const inBar = stepIndex % 12;
    const beatInBar = Math.floor(inBar / 3);
    const sub = inBar % 3; // 0 = sur le temps, 2 = croche swing
    const chord = JAZZ_PROGRESSION[barIndex];
    const next = JAZZ_PROGRESSION[(barIndex + 1) % JAZZ_PROGRESSION.length];

    if (sub === 0) {
      // Contrebasse : walking bass, note d'approche chromatique sur le 4e temps
      const r = chord.root;
      const line = [r, r + (chord.minor ? 3 : 4), r + 7, next.root + (Math.random() < 0.5 ? -1 : 1)];
      if (beatInBar === 2 && Math.random() < 0.35) line[2] = r + 12;
      this.jazzBass(midiToHz(line[beatInBar]), t, beat);

      // Ride sur chaque temps, balais et charleston au pied sur 2 et 4
      this.jazzRide(t, 0.09);
      if (beatInBar % 2 === 1) {
        this.jazzBrush(t);
        this.jazzHat(t);
      }
    } else if (sub === 2) {
      // "ding-da-ding" : la croche swing sur 2 et 4
      if (beatInBar % 2 === 1) this.jazzRide(t, 0.05);
    }

    // Comping facon Rhodes : rythme Charleston (1 et "et" de 2), parfois anticipe
    const comp =
      (inBar === 0 && Math.random() < 0.8) ||
      (inBar === 5 && Math.random() < 0.75) ||
      (inBar === 11 && Math.random() < 0.2);
    if (comp) this.jazzChord(inBar === 11 ? next.voicing : chord.voicing, t, inBar === 5 ? beat * 0.9 : beat * 1.6);

    // Vibraphone : quelques notes de l'accord, rares et legeres
    if ((sub === 0 || sub === 2) && Math.random() < 0.12) {
      const pool = chord.voicing;
      this.jazzVibe(midiToHz(pool[Math.floor(Math.random() * pool.length)] + 12), t);
    }
  }

  private jazzBass(freq: number, t: number, beat: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    sub.type = 'sine';
    osc.frequency.value = freq;
    sub.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 0.98);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(g).connect(this.ambientBus!);
    osc.start(t);
    sub.start(t);
    osc.stop(t + beat);
    sub.stop(t + beat);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, out?: GainNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(filter).connect(g).connect(out ?? this.ambientBus!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + decay + 0.02);
  }

  private jazzRide(t: number, peak: number) {
    this.noiseHit(t, 'highpass', 6500, 0.7, peak * 0.7, 0.002, 0.45);
    // timbre metallique de la cymbale
    const ctx = this.ctx!;
    [5120, 7340].forEach((f) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = f;
      g.gain.setValueAtTime(peak * 0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(this.ambientBus!);
      o.start(t);
      o.stop(t + 0.32);
    });
  }

  private jazzBrush(t: number) {
    this.noiseHit(t - 0.03, 'bandpass', 2600, 0.8, 0.05, 0.05, 0.16);
  }

  private jazzHat(t: number) {
    this.noiseHit(t, 'highpass', 8000, 1, 0.035, 0.002, 0.05);
  }

  private jazzChord(voicing: number[], t: number, length: number) {
    const ctx = this.ctx!;
    voicing.forEach((note, i) => {
      const freq = midiToHz(note);
      const at = t + i * 0.008; // leger arpege de la main
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.045, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.018, at + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, at + length);
      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.value = freq;
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.value = freq * 2.01;
      bellGain.gain.setValueAtTime(0.35, at);
      bellGain.gain.exponentialRampToValueAtTime(0.01, at + 0.3);
      body.connect(g);
      bell.connect(bellGain).connect(g);
      g.connect(this.ambientBus!);
      body.start(at);
      bell.start(at);
      body.stop(at + length + 0.05);
      bell.stop(at + length + 0.05);
    });
  }

  private jazzVibe(freq: number, t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const trem = ctx.createOscillator();
    const tremGain = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    trem.frequency.value = 5.5;
    tremGain.gain.value = 0.012;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    trem.connect(tremGain).connect(g.gain);
    o.connect(g).connect(this.ambientBus!);
    o.start(t);
    trem.start(t);
    o.stop(t + 1.65);
    trem.stop(t + 1.65);
  }

  /* ---------------- Hard-Tech / Acid ---------------- */

  playHardTech() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus || !this.distortion) return;
    this.stopAmbient();
    this.stopAfro();
    this.stopRoom();
    if (this.track === 'hardtech') return;
    this.track = 'hardtech';

    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0.9, ctx.currentTime);

    // Voix acide persistante (permet les glissandos)
    this.acidOsc = ctx.createOscillator();
    this.acidOsc.type = 'sawtooth';
    this.acidOsc.frequency.value = 55;
    this.acidFilter = ctx.createBiquadFilter();
    this.acidFilter.type = 'lowpass';
    this.acidFilter.Q.value = 17;
    this.acidFilter.frequency.value = 300;
    this.acidGain = ctx.createGain();
    this.acidGain.gain.value = 0;
    this.acidOsc.connect(this.acidFilter).connect(this.acidGain).connect(this.distortion);
    this.acidOsc.start();

    this.step = 0;
    this.bar = 0;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS);
    this.notify();
  }

  private stopHardTech() {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.acidOsc) {
      try {
        this.acidOsc.stop();
      } catch {
        /* deja arrete */
      }
      this.acidOsc.disconnect();
      this.acidOsc = null;
    }
    this.acidFilter?.disconnect();
    this.acidGain?.disconnect();
    this.acidFilter = null;
    this.acidGain = null;
    if (this.track === 'hardtech' && this.musicBus && this.ctx) {
      // Coupure instantanee demandee par le cahier des charges
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    if (this.track === 'hardtech') this.track = 'none';
  }

  private scheduler() {
    if (!this.ctx) return;
    const stepDuration = 60 / BPM / STEPS_PER_BEAT;
    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_S) {
      this.scheduleStep(this.step, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private scheduleStep(step: number, t: number, stepDuration: number) {
    if (step % 4 === 0) this.kick(t);
    if (step % 4 === 2) this.hat(t, 0.16, 0.05);
    if (step % 2 === 1) this.hat(t, 0.05, 0.02);
    if (step === 4 || step === 12) this.clap(t);
    // Rafale de toms en fin de phrase de 4 mesures
    if (this.bar % 4 === 3 && step >= 12) this.kick(t, 0.5);
    this.acid(step, t, stepDuration);
  }

  private kick(t: number, level = 1) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(1.1 * level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g).connect(this.distortion!);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  private hat(t: number, level: number, decay: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(hp).connect(g).connect(this.musicBus!);
    src.start(t);
    src.stop(t + decay + 0.02);
  }

  private clap(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    [0, 0.012, 0.024].forEach((offset) => {
      g.gain.setValueAtTime(0.45, t + offset);
      g.gain.exponentialRampToValueAtTime(0.05, t + offset + 0.01);
    });
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(bp).connect(g).connect(this.musicBus!);
    src.start(t);
    src.stop(t + 0.22);
  }

  private acid(step: number, t: number, stepDuration: number) {
    if (!this.acidOsc || !this.acidFilter || !this.acidGain) return;
    const note = ACID_PATTERN[step];
    const gain = this.acidGain.gain;
    if (note === null) {
      gain.setTargetAtTime(0, t, 0.01);
      return;
    }
    const freq = 55 * Math.pow(2, note / 12);
    const slide = ACID_SLIDES.has(step);
    if (slide) this.acidOsc.frequency.linearRampToValueAtTime(freq, t + stepDuration * 0.8);
    else this.acidOsc.frequency.setValueAtTime(freq, t);

    const accent = ACID_ACCENTS.has(step);
    // Le filtre s'ouvre progressivement sur 8 mesures, comme un knob tourne a la main
    const sweep = 0.5 + 0.5 * Math.sin((this.bar * 16 + step) / 40);
    const peak = 500 + sweep * 2600 + (accent ? 900 : 0);
    const f = this.acidFilter.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(peak, t);
    f.exponentialRampToValueAtTime(220, t + stepDuration * 0.9);

    gain.cancelScheduledValues(t);
    gain.setValueAtTime(accent ? 0.34 : 0.22, t);
    if (!slide) gain.setTargetAtTime(0.02, t + stepDuration * 0.6, 0.02);
  }

  /* ---------------- Musique selon le lieu ---------------- */

  /**
   * Le visiteur change de lieu : chaque salle a sa musique, le toit son
   * afro house, la salle Rave sa hard-tech et le reste du musee son jazz.
   * Rien ne demarre si le visiteur a coupe la musique lui-meme.
   */
  enterScene(scene: Scene) {
    this.scene = scene;
    if (!this.userSilenced) this.playScene(false);
  }

  /** Retour dans les galeries : la musique du lieu s'arrete et le jazz reprend. */
  leaveScene() {
    // Sortie de la salle Rave : coupure nette puis jazz 1,5 s plus tard (cahier des charges CESI)
    const delay = this.scene.kind === 'rave' ? 1500 : 900;
    this.scene = { kind: 'museum' };
    const resume = !this.userSilenced;
    if (this.track !== 'ambient') this.stopAll();
    if (this.resumeTimer !== null) clearTimeout(this.resumeTimer);
    if (resume) {
      this.resumeTimer = window.setTimeout(() => {
        this.resumeTimer = null;
        if (this.track === 'none' && this.scene.kind === 'museum') this.playAmbient();
      }, delay);
    }
  }

  /** Premier geste du visiteur (marche, clic) : demarre la musique du lieu si besoin. */
  autoStartScene() {
    if (this.userSilenced) return;
    if (this.track === 'none') this.playScene(false);
    else if (this.track === 'afro') this.playAfroHouse();
    else this.ensureContext();
  }

  /** Lance la musique du lieu actuel (bouton son du HUD). */
  playScene(fromUser = true) {
    if (fromUser) this.userSilenced = false;
    const s = this.scene;
    if (s.kind === 'room') this.playRoom(s.id);
    else if (s.kind === 'roof') this.playAfroHouse();
    else if (s.kind === 'rave') this.playHardTech();
    else this.playAmbient();
  }

  playRoom(id: number) {
    const preset = ROOM_MUSIC[id];
    const ctx = this.ensureContext();
    if (!ctx || !preset || !this.master || !this.noiseBuffer) return;
    if (this.track === 'room' && this.roomStyle === preset.style) return;
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.stopAmbient();
    this.stopHardTech();
    this.stopAfro();
    this.stopRoom();
    this.roomSynth = new RoomSynth(ctx, this.master, this.noiseBuffer, preset);
    this.roomSynth.start();
    this.roomStyle = preset.style;
    this.track = 'room';
    this.notify();
  }

  private stopRoom() {
    this.roomSynth?.stop();
    this.roomSynth = null;
    if (this.track === 'room') this.track = 'none';
  }

  /* ---------------- Afro house (rooftop) ---------------- */

  private afroAudio: HTMLAudioElement | null = null;
  private afroSource: MediaElementAudioSourceNode | null = null;

  /**
   * Rooftop : le morceau Bongololo tourne en boucle. Il passe par le bus
   * musique (volume, coupure et vumetre du HUD) et n'est jamais relance
   * depuis le debut quand Popo marche : on reprend la ou il en etait.
   */
  playAfroHouse() {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus) return;
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    if (this.track === 'afro') {
      // deja en cours : on relance seulement si le navigateur l'avait bloque
      if (this.afroAudio?.paused) void this.afroAudio.play().catch(() => undefined);
      return;
    }
    this.stopAmbient();
    this.stopHardTech();
    this.stopRoom();
    this.track = 'afro';

    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0, ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 1.2);
    this.startRooftopTrack(ctx);
    this.notify();
  }

  private startRooftopTrack(ctx: AudioContext) {
    if (!this.afroAudio) {
      const audio = new Audio(ROOFTOP_TRACK_URL);
      audio.loop = true;
      audio.preload = 'auto';
      this.afroAudio = audio;
      try {
        this.afroSource = ctx.createMediaElementSource(audio);
        this.afroSource.connect(this.musicBus!);
      } catch {
        // sans Web Audio, l'element joue directement
        this.afroSource = null;
      }
    }
    void this.afroAudio.play().catch(() => undefined);
  }

  private stopAfro() {
    this.afroAudio?.pause();

    if (this.track === 'afro') {
      if (this.musicBus && this.ctx) {
        this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
        this.musicBus.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      this.track = 'none';
    }
  }
}

export const audioEngine = new AudioEngine();

// Outils de developpement : etat audio inspectable depuis la console et les tests
if (import.meta.env.DEV) (window as unknown as { __audio: AudioEngine }).__audio = audioEngine;
