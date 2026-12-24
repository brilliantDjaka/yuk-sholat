import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  MADHAB_CHOICES,
  METHOD_CHOICES,
  madhabLabel,
  methodLabel,
  normalizeCalcMethod,
  normalizeMadhab,
  resolveMadhab,
  resolveMethod,
  type MethodPresetId,
} from '../../src/methods.js';

describe('methods — normalization', () => {
  test('valid values pass through', () => {
    assert.equal(normalizeCalcMethod('kemenag'), 'kemenag');
    assert.equal(normalizeCalcMethod('auto'), 'auto');
    assert.equal(normalizeMadhab('hanafi'), 'hanafi');
    assert.equal(normalizeMadhab('auto'), 'auto');
  });

  test('unknown values fall back to auto', () => {
    assert.equal(normalizeCalcMethod('bogus'), 'auto');
    assert.equal(normalizeCalcMethod(''), 'auto');
    assert.equal(normalizeMadhab('bogus'), 'auto');
  });
});

describe('methods — country defaults', () => {
  test('Indonesia resolves to Kemenag + Shafi', () => {
    assert.equal(resolveMethod('ID', 'auto'), 'kemenag');
    assert.equal(resolveMadhab('ID', 'auto'), 'shafi');
  });

  test('country codes are case-insensitive', () => {
    assert.equal(resolveMethod('id', 'auto'), 'kemenag');
    assert.equal(resolveMadhab('pk', 'auto'), 'hanafi');
  });

  test('regional mappings', () => {
    assert.equal(resolveMethod('MY', 'auto'), 'malaysia');
    assert.equal(resolveMethod('SA', 'auto'), 'umm_al_qura');
    assert.equal(resolveMethod('AE', 'auto'), 'dubai');
    assert.equal(resolveMethod('TR', 'auto'), 'turkey');
    assert.equal(resolveMethod('US', 'auto'), 'moonsighting');
    assert.equal(resolveMethod('GB', 'auto'), 'moonsighting');
    assert.equal(resolveMethod('PK', 'auto'), 'karachi');
  });

  test('unknown or empty country falls back to MWL + Shafi', () => {
    assert.equal(resolveMethod('ZZ', 'auto'), 'mwl');
    assert.equal(resolveMethod('', 'auto'), 'mwl');
    assert.equal(resolveMadhab('ZZ', 'auto'), 'shafi');
  });

  test('explicit overrides win over country defaults', () => {
    assert.equal(resolveMethod('ID', 'mwl'), 'mwl');
    assert.equal(resolveMadhab('ID', 'hanafi'), 'hanafi');
    assert.equal(resolveMadhab('PK', 'shafi'), 'shafi');
  });
});

describe('methods — labels and choices', () => {
  test('every preset has a choice and a label', () => {
    const presetIds = METHOD_CHOICES.map((choice) => choice.id).filter(
      (id): id is MethodPresetId => id !== 'auto',
    );
    assert.ok(presetIds.length >= 12);
    for (const id of presetIds) {
      assert.ok(methodLabel(id).length > 0, `missing label for ${id}`);
    }
  });

  test('auto is the first choice for method and madhab', () => {
    assert.equal(METHOD_CHOICES[0]?.id, 'auto');
    assert.equal(MADHAB_CHOICES[0]?.id, 'auto');
  });

  test('madhab labels', () => {
    assert.equal(madhabLabel('shafi'), "Shafi'i");
    assert.equal(madhabLabel('hanafi'), 'Hanafi');
  });
});
