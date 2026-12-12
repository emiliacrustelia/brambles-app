#!/usr/bin/env node
// Builds assets/sounds/<set>/{key,correct,timeup}.wav (PLAN §6.10, inc3-02).
//
// Pencil, chime and pop are processed from the CC0 Kenney "Interface Sounds" 1.0 pack (see
// assets/sounds/LICENSES.md); stone is generated here (damped low sines plus a short noise burst,
// seeded, so the output is byte-identical on every run). Output is mono 16-bit 22.05 kHz WAV,
// trimmed to at most 0.4 s, softened and loudness-matched.
//
// Usage: node scripts/build-sounds.mjs <dir with the unpacked Kenney Audio/*.ogg>
// The Kenney folder is required (the script rebuilds all four sets) and so is macOS `afconvert`,
// which decodes the Ogg sources. Only the stone set is made without them.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RATE = 22050;
const MAX_S = 0.38;
const TARGET_RMS = 0.06; // about -24 dBFS: soft and even across sets
const PEAK_CEILING = 0.4;
const OUT = resolve(import.meta.dirname, '../assets/sounds');

/** set -> clip -> Kenney file (without extension), or null for generated. */
const SOURCES = {
  pencil: { key: 'scratch_003', correct: 'scratch_001', timeup: 'scratch_004' },
  chime: { key: 'select_001', correct: 'glass_002', timeup: 'bong_001' },
  pop: { key: 'pluck_001', correct: 'drop_001', timeup: 'drop_004' },
  stone: { key: null, correct: null, timeup: null },
};

function readWav(file) {
  const b = readFileSync(file);
  let p = 12;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'data') {
      const n = Math.min(size, b.length - p - 8) / 2;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = b.readInt16LE(p + 8 + i * 2) / 32768;
      return out;
    }
    p += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}

function writeWav(file, samples) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  writeFileSync(file, b);
}

/** Trim, soften (one-pole low-pass at about 5 kHz), fade in 4 ms and out 80 ms, match loudness. */
function finish(input) {
  const n = Math.min(input.length, Math.floor(MAX_S * RATE));
  const x = input.slice(0, n);
  const a = 1 - Math.exp((-2 * Math.PI * 5000) / RATE);
  let y = 0;
  for (let i = 0; i < n; i++) {
    y += a * (x[i] - y);
    x[i] = y;
  }
  const fin = Math.floor(0.004 * RATE);
  const fout = Math.min(n, Math.floor(0.08 * RATE));
  for (let i = 0; i < fin; i++) x[i] *= i / fin;
  for (let i = 0; i < fout; i++) x[n - 1 - i] *= i / fout;
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    sum += x[i] * x[i];
    peak = Math.max(peak, Math.abs(x[i]));
  }
  const rms = Math.sqrt(sum / n) || 1;
  const gain = Math.min(TARGET_RMS / rms, PEAK_CEILING / (peak || 1));
  for (let i = 0; i < n; i++) x[i] *= gain;
  return x;
}

/** Seeded noise, so the generated clips never change between runs. */
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** A soft knock: damped sine at `hz` plus a short low-passed noise burst, starting at `at` s. */
function knock(buf, at, hz, decayS, amp, seed) {
  const rnd = lcg(seed);
  const start = Math.floor(at * RATE);
  let lp = 0;
  for (let i = 0; start + i < buf.length; i++) {
    const t = i / RATE;
    const tone = Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decayS);
    lp += 0.12 * (rnd() - lp);
    const burst = lp * Math.exp(-t / 0.006) * 2;
    buf[start + i] += amp * (tone + 0.35 * burst);
  }
}

function generateStone(clip) {
  const buf = new Float32Array(Math.floor(MAX_S * RATE));
  if (clip === 'key') knock(buf, 0, 190, 0.035, 1, 11);
  else if (clip === 'correct') {
    knock(buf, 0, 170, 0.04, 0.9, 21);
    knock(buf, 0.11, 230, 0.05, 1, 22);
  } else {
    knock(buf, 0, 140, 0.07, 1, 31);
    knock(buf, 0.16, 110, 0.09, 0.8, 32);
  }
  return buf;
}

function main() {
  const dir = process.argv[2];
  const tmp = mkdtempSync(join(tmpdir(), 'sounds-'));
  try {
    for (const [set, clips] of Object.entries(SOURCES)) {
      mkdirSync(join(OUT, set), { recursive: true });
      for (const [clip, src] of Object.entries(clips)) {
        let raw;
        if (src === null) raw = generateStone(clip);
        else {
          if (!dir) throw new Error('usage: node scripts/build-sounds.mjs <Kenney Audio dir>');
          const wav = join(tmp, `${src}.wav`);
          execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', join(dir, `${src}.ogg`), wav]);
          raw = readWav(wav);
        }
        writeWav(join(OUT, set, `${clip}.wav`), finish(raw));
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

main();
