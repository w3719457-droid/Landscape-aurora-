import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";

const SOURCES = {
  shot_pistol: require("../../assets/sounds/shot_pistol.wav"),
  shot_auto: require("../../assets/sounds/shot_auto.wav"),
  shot_heavy: require("../../assets/sounds/shot_heavy.wav"),
  explosion: require("../../assets/sounds/explosion.wav"),
  punch: require("../../assets/sounds/punch.wav"),
  stab: require("../../assets/sounds/stab.wav"),
  swing: require("../../assets/sounds/swing.wav"),
  cash: require("../../assets/sounds/cash.wav"),
  pickup: require("../../assets/sounds/pickup.wav"),
  equip: require("../../assets/sounds/equip.wav"),
  door: require("../../assets/sounds/door.wav"),
  crash: require("../../assets/sounds/crash.wav"),
  step: require("../../assets/sounds/step.wav"),
  launch: require("../../assets/sounds/launch.wav"),
  throw: require("../../assets/sounds/throw.wav"),
  hurt: require("../../assets/sounds/hurt.wav"),
  passed: require("../../assets/sounds/passed.wav"),
  wasted: require("../../assets/sounds/wasted.wav"),
  splash_0: require("../../assets/sounds/splash_0.wav"),
  splash_1: require("../../assets/sounds/splash_1.wav"),
  splash_2: require("../../assets/sounds/splash_2.wav"),
  bubble: require("../../assets/sounds/bubble.wav"),
};
const RAIN = require("../../assets/sounds/rain.wav");
const ENGINE = require("../../assets/sounds/engine.wav");
const MUSIC = require("../../assets/sounds/music.wav");
const SIREN = require("../../assets/sounds/siren.wav");

export type SfxId = keyof typeof SOURCES;

const VOLUME: Partial<Record<SfxId, number>> = { step: 0.35, shot_auto: 0.7, swing: 0.5, hurt: 0.6 };
const POOL = 3;

class SoundManager {
  pools: Partial<Record<SfxId, { players: AudioPlayer[]; i: number }>> = {};
  engine: AudioPlayer | null = null;
  music: AudioPlayer | null = null;
  siren: AudioPlayer | null = null;
  rain: AudioPlayer | null = null;
  enabled = true;
  musicOn = true;
  ready = false;

  init() {
    if (this.ready) return;
    this.ready = true;
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "mixWithOthers" }).catch(() => {});
    try {
      this.engine = createAudioPlayer(ENGINE);
      this.engine.loop = true;
      this.engine.volume = 0;
      this.music = createAudioPlayer(MUSIC);
      this.music.loop = true;
      this.music.volume = 0.25;
      this.siren = createAudioPlayer(SIREN);
      this.siren.loop = true;
      this.siren.volume = 0;
      this.rain = createAudioPlayer(RAIN);
      this.rain.loop = true;
      this.rain.volume = 0;
    } catch {
      this.engine = null;
      this.music = null;
    }
  }

  play(id: string) {
    if (!this.enabled || !(id in SOURCES)) return;
    const key = id as SfxId;
    try {
      let pool = this.pools[key];
      if (!pool) {
        pool = { players: [], i: 0 };
        for (let k = 0; k < (key.startsWith("shot") || key === "step" ? POOL : 1); k++) {
          const p = createAudioPlayer(SOURCES[key]);
          p.volume = VOLUME[key] ?? 0.9;
          pool.players.push(p);
        }
        this.pools[key] = pool;
      }
      const p = pool.players[pool.i];
      pool.i = (pool.i + 1) % pool.players.length;
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // audio unavailable (e.g. browser before user gesture) — ignore
    }
  }

  setEngine(on: boolean, speed01: number) {
    const e = this.engine;
    if (!e) return;
    try {
      if (on && this.enabled) {
        if (!e.playing) e.play();
        e.volume = 0.25 + speed01 * 0.35;
        e.setPlaybackRate(0.7 + speed01 * 1.1, "low");
      } else if (e.playing) {
        e.pause();
      }
    } catch {
      // ignore
    }
  }

  setSiren(distance: number) {
    const s = this.siren;
    if (!s) return;
    try {
      if (this.enabled && distance < 160) {
        if (!s.playing) s.play();
        s.volume = Math.max(0.05, 0.55 * (1 - distance / 160));
      } else if (s.playing) s.pause();
    } catch {
      // ignore
    }
  }

  setRain(on: boolean) {
    const r = this.rain;
    if (!r) return;
    try {
      if (on && this.enabled) {
        if (!r.playing) r.play();
        r.volume = 0.35;
      } else if (r.playing) r.pause();
    } catch {
      // ignore
    }
  }

  splash() {
    this.play("splash_" + Math.floor(Math.random() * 3));
  }

  startMusic() {
    if (this.music && this.musicOn && this.enabled && !this.music.playing) this.music.play();
  }

  stopAll() {
    try {
      this.engine?.pause();
      this.music?.pause();
      this.siren?.pause();
      this.rain?.pause();
    } catch {
      // ignore
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.startMusic();
    else this.stopAll();
    return this.enabled;
  }
}

export const sound = new SoundManager();
