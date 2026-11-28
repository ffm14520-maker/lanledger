import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTanglishBalanceReadout,
  isLikelyTanglishOrTamil,
  normalizeTanglishUtterance,
} from './tanglish';

test('normalizeTanglishUtterance converts spoken Tamil number words to digits', () => {
  assert.equal(
    normalizeTanglishUtterance('Ramesh ainooru ruba arisi kadam vanginan'),
    'Ramesh 500 rooba arisi kadan vaanginaan',
  );
  assert.equal(
    normalizeTanglishUtterance('Milk supply-ku aayirathi irunooru roobai chelavu koduthen'),
    'Milk supply-ku 1200 rooba selavu kuduthen',
  );
  assert.equal(
    normalizeTanglishUtterance('Karthik anju nooru rubees backy tiruppi koduthan'),
    'Karthik 500 rooba bakki thiruppi kuduthaan',
  );
});

test('isLikelyTanglishOrTamil detects Tanglish keywords and Tamil Unicode script', () => {
  assert.equal(isLikelyTanglishOrTamil('Ramesh 500 rooba arisi kadan vaanginaan'), true);
  assert.equal(isLikelyTanglishOrTamil('ரமேஷ் எவ்வளவு பாக்கி தரணும்?'), true);
  assert.equal(isLikelyTanglishOrTamil('Ramesh bought 500 rupees of rice on credit'), false);
});

test('buildTanglishBalanceReadout produces natural Tanglish speech text', () => {
  assert.equal(
    buildTanglishBalanceReadout({
      customerName: 'Ramesh',
      balanceOwed: 1150,
      shopName: 'Sri Murugan Store',
    }),
    'Ramesh innum ₹1,150 bakki tharanum.',
  );
  assert.equal(
    buildTanglishBalanceReadout({
      customerName: 'Suresh',
      balanceOwed: 0,
      shopName: 'Sri Murugan Store',
    }),
    'Suresh kanakkula bakki illa, ellaam settle aayiduchu.',
  );
});
