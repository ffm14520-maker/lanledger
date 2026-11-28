import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTanglishUtterance } from './tanglishNormalize';

test('normalizeTanglishUtterance converts spoken Tamil number words and colloquial retail verbs', () => {
  assert.equal(
    normalizeTanglishUtterance('Ramesh ainooru roobai arisi kadam vaangunaaru kanakula podunga'),
    'Ramesh 500 rooba arisi kadan vaanginaan kanakkula podu',
  );
  assert.equal(
    normalizeTanglishUtterance('Aavin paal aayirathi irunooru rubai chelavu kuduthaen'),
    'Aavin paal 1200 rooba selavu kuduthen',
  );
  assert.equal(
    normalizeTanglishUtterance('Ramesh evlo baakki tharanumga'),
    'Ramesh evvalavu bakki tharanum',
  );
});
