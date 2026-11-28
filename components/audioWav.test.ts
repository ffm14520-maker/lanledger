import test from 'node:test';
import assert from 'node:assert/strict';
import { downsampleTo16kHz, encodeMonoWav } from './audioWav';

test('encodeMonoWav generates a valid RIFF/WAVE 16-bit mono header and payload', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const wav = encodeMonoWav(samples, 16000);
  assert.equal(wav.byteLength, 44 + samples.length * 2);

  const bytes = new Uint8Array(wav);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...bytes.slice(8, 12)), 'WAVE');
  assert.equal(String.fromCharCode(...bytes.slice(12, 16)), 'fmt ');
  assert.equal(String.fromCharCode(...bytes.slice(36, 40)), 'data');

  const view = new DataView(wav);
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // sampleRate
  assert.equal(view.getUint16(34, true), 16); // bitsPerSample
});

test('downsampleTo16kHz reduces 48kHz PCM cleanly by 3x', () => {
  const input = new Float32Array(4800).fill(0.25);
  const output = downsampleTo16kHz(input, 48000);
  assert.equal(output.length, 1600);
  assert.ok(Math.abs(output[0] - 0.25) < 0.0001);
});
