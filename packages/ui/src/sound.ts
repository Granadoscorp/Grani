import { createElement, useSyncExternalStore } from 'react';
import { Howl, Howler } from 'howler';
import { Volume2, VolumeX } from 'lucide-react';

export type SoundEvent =
  | 'cart_add'
  | 'order_sent'
  | 'order_new_merchant'
  | 'order_available_driver'
  | 'order_status_up'
  | 'order_delivered';

interface Tone {
  frequency: number;
  offset: number;
  duration: number;
  waveform: OscillatorType;
}

const STORAGE_KEY = 'grani_sound_enabled';
const SOUND_VOLUME = 0.64;

const SOUND_TONES: Record<SoundEvent, readonly Tone[]> = {
  cart_add: [{ frequency: 880, offset: 0, duration: 0.11, waveform: 'sine' }],
  order_sent: [
    { frequency: 523.25, offset: 0, duration: 0.18, waveform: 'sine' },
    { frequency: 659.25, offset: 0.12, duration: 0.2, waveform: 'sine' },
    { frequency: 783.99, offset: 0.25, duration: 0.3, waveform: 'sine' },
  ],
  order_new_merchant: [
    { frequency: 659.25, offset: 0, duration: 0.2, waveform: 'triangle' },
    { frequency: 880, offset: 0.18, duration: 0.3, waveform: 'triangle' },
  ],
  order_available_driver: [
    { frequency: 587.33, offset: 0, duration: 0.16, waveform: 'triangle' },
    { frequency: 783.99, offset: 0.17, duration: 0.2, waveform: 'triangle' },
  ],
  order_status_up: [
    { frequency: 440, offset: 0, duration: 0.14, waveform: 'sine' },
    { frequency: 554.37, offset: 0.12, duration: 0.14, waveform: 'sine' },
    { frequency: 659.25, offset: 0.24, duration: 0.2, waveform: 'sine' },
  ],
  order_delivered: [
    { frequency: 523.25, offset: 0, duration: 0.2, waveform: 'sine' },
    { frequency: 659.25, offset: 0.06, duration: 0.24, waveform: 'sine' },
    { frequency: 783.99, offset: 0.12, duration: 0.34, waveform: 'sine' },
  ],
};

function readEnabledPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export class SoundManager {
  private enabled = typeof window === 'undefined' ? true : readEnabledPreference();
  private unlocked = false;
  private masterVolume = SOUND_VOLUME;
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly players = new Map<SoundEvent, Howl>();
  private readonly assetChecks = new Map<SoundEvent, Promise<boolean>>();

  constructor() {
    Howler.autoUnlock = true;
    Howler.volume(this.masterVolume);
    Howler.mute(!this.enabled);

    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this.handleFirstInteraction, { once: true });
      document.addEventListener('keydown', this.handleFirstInteraction, { once: true });
    }
  }

  public readonly getEnabled = (): boolean => this.enabled;

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public readonly setEnabled = (enabled: boolean): void => {
    if (this.enabled === enabled) return;

    this.enabled = enabled;
    Howler.mute(!enabled);
    this.masterGain?.gain.setTargetAtTime(
      enabled ? this.masterVolume : 0,
      this.masterGain.context.currentTime,
      0.015,
    );
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Audio controls remain usable when browser storage is unavailable.
    }
    this.listeners.forEach((listener) => listener());

    if (enabled) {
      this.unlock();
      this.play('cart_add');
    }
  };

  public readonly toggle = (): void => this.setEnabled(!this.enabled);

  public readonly setMasterVolume = (volume: number): void => {
    if (!Number.isFinite(volume)) return;
    this.masterVolume = Math.max(0, Math.min(1, volume));
    Howler.volume(this.masterVolume);
    this.masterGain?.gain.setTargetAtTime(
      this.enabled ? this.masterVolume : 0,
      this.masterGain.context.currentTime,
      0.015,
    );
  };

  public readonly play = (event: SoundEvent): void => {
    if (!this.enabled || !this.unlocked || this.masterVolume === 0) return;
    void this.playWhenReady(event);
  };

  private readonly handleFirstInteraction = (): void => {
    document.removeEventListener('pointerdown', this.handleFirstInteraction);
    document.removeEventListener('keydown', this.handleFirstInteraction);
    this.unlock();
  };

  private unlock(): void {
    this.unlocked = true;
    const context = this.getAudioContext();
    if (context?.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.audioContext?.state !== 'closed' && this.audioContext) return this.audioContext;

    const browserWindow = window as Window & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioContextConstructor = window.AudioContext ?? browserWindow.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    this.audioContext = new AudioContextConstructor();
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = this.enabled ? this.masterVolume : 0;
    this.masterGain.connect(this.audioContext.destination);
    return this.audioContext;
  }

  private getAssetAvailability(event: SoundEvent): Promise<boolean> {
    const cached = this.assetChecks.get(event);
    if (cached) return cached;

    const check = fetch(`/sounds/${event}.mp3`, { method: 'HEAD' })
      .then((response) => {
        const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
        return (
          response.ok &&
          (contentType.startsWith('audio/') || contentType === 'application/octet-stream')
        );
      })
      .catch(() => false);
    this.assetChecks.set(event, check);
    return check;
  }

  private async playWhenReady(event: SoundEvent): Promise<void> {
    const assetAvailable = await this.getAssetAvailability(event);
    if (!this.enabled || !this.unlocked) return;

    if (!assetAvailable) {
      this.playSynthetic(event);
      return;
    }

    const existingPlayer = this.players.get(event);
    if (existingPlayer) {
      existingPlayer.play();
      return;
    }

    let player: Howl | undefined;
    let handledLoadError = false;
    player = new Howl({
      src: [`/sounds/${event}.mp3`],
      preload: true,
      onloaderror: () => {
        if (handledLoadError) return;
        handledLoadError = true;
        if (player) this.players.delete(event);
        this.playSynthetic(event);
      },
    });
    this.players.set(event, player);
    player.play();
  }

  private playSynthetic(event: SoundEvent): void {
    if (!this.enabled || !this.unlocked || this.masterVolume === 0) return;
    const context = this.getAudioContext();
    if (!context) return;

    const schedule = () => {
      const startAt = context.currentTime;
      for (const tone of SOUND_TONES[event]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const toneStart = startAt + tone.offset;
        const peak = 0.22;

        oscillator.type = tone.waveform;
        oscillator.frequency.setValueAtTime(tone.frequency, toneStart);
        gain.gain.setValueAtTime(0.0001, toneStart);
        gain.gain.exponentialRampToValueAtTime(peak, toneStart + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + tone.duration);
        oscillator.connect(gain);
        gain.connect(this.masterGain ?? context.destination);
        oscillator.start(toneStart);
        oscillator.stop(toneStart + tone.duration + 0.02);
      }
    };

    if (context.state === 'suspended') {
      void context.resume().then(schedule).catch(() => undefined);
    } else {
      schedule();
    }
  }
}

export const soundManager = new SoundManager();

export function SoundToggle({ className = 'btn btn--ghost btn--sm' }: { className?: string }) {
  const enabled = useSyncExternalStore(
    soundManager.subscribe,
    soundManager.getEnabled,
    soundManager.getEnabled,
  );

  return createElement(
    'button',
    {
      type: 'button',
      className,
      onClick: soundManager.toggle,
      'aria-pressed': enabled,
      'aria-label': enabled ? 'Silenciar sonidos de Grani' : 'Activar sonidos de Grani',
      title: enabled ? 'Silenciar sonidos' : 'Activar sonidos',
    },
    createElement(enabled ? Volume2 : VolumeX, {
      size: 17,
      strokeWidth: 2,
      'aria-hidden': true,
    }),
    createElement('span', null, enabled ? 'Silenciar' : 'Activar sonido'),
  );
}