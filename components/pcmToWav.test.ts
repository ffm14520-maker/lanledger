import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapPcm16AsWav } from './pcmToWav';

test('wrapPcm16AsWav produces a valid 44-byte RIFF/WAVE header for 24kHz mono PCM16', () => {
  const pcm = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06]);
  const wav = wrapPcm16AsWav(pcm, 24000, 1);
  assert.equal(wav.byteLength, 44 + pcm.byteLength);

  const header = String.fromCharCode(...wav.slice(0, 4));
  const wave = String.fromCharCode(...wav.slice(8, 12));
  const fmt = String.fromCharCode(...wav.slice(12, 16));
  const data = String.fromCharCode(...wav.slice(36, 40));

  assert.equal(header, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(fmt, 'fmt ');
  assert.equal(data, 'data');

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(4, true), 36 + pcm.byteLength);
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 24000); // sample rate
  assert.equal(view.getUint32(28, true), 48000); // byte rate
  assert.equal(view.getUint16(34, true), 16); // bits per sample
  assert.equal(view.getUint32(40, true), pcm.byteLength);
  assert.deepEqual(Array.from(wav.slice(44)), [1, 2, 3, 4, 5, 6]);
});
