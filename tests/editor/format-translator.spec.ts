import { describe, expect, it } from 'vitest';
import { FormatTranslatorService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-fields/format-translator.service';

export const registered = true;

describe('FormatTranslatorService migration contract', () => {
  const service = new FormatTranslatorService();

  it('translates date tokens and preserves literal handling', () => {
    expect(service.translate("yyyy-MM-dd 'at' HH:mm")).toBe('YYYY-MM-DD  HH:mm');
    expect(service.showOnlyDates('yyyy-MM-dd')).toBe('YYYY-MM-DD');
  });

  it('marks unsupported nanosecond tokens', () => {
    expect(service.translate('nN')).toBe('***n******N***');
  });

  it('matches Toolkit date-time formatting and unsupported token cases', () => {
    expect(service.translate('dd MMM yyyy HH:mm:ss')).toBe('DD MMM YYYY HH:mm:ss');
    expect(service.translate('dYecFKkVOxX')).toBe('DYEEWHhzzZZ');
    expect(service.translate('AnN')).toBe('A***n******N***');
  });

  it('maps remaining tokens and skips quoted date tokens', () => {
    expect(service.translate('ecFKkaVOxX')).toBe('EEWHhAzzZZ');
    expect(service.translate("'quoted d' d")).toBe(' D');
    expect(service.translate("dd MMM yyyy' cool date format bro dd MMM yyyy'")).toBe('DD MMM YYYY');
    expect(service.translate("dd MMM ' cool date format bro dd MMM yyyy'yyyy")).toBe('DD MMM YYYY');
    expect(service.translate("dd MMM yyyy' cool' 'date' 'format bro dd MMM yyyy'")).toBe('DD MMM YYYY  ');
    expect(service.translate("dd MMM ''yyyy''")).toBe('DD MMM YYYY');
  });

  it('removes time tokens while retaining the date portion', () => {
    expect(service.removeTime('  yyyy-MM-dd HH:mm:ss.SSS  ')).toBe('yyyy-MM-dd .');
    expect(service.showOnlyDates('yy-MM-dd')).toBe('YY-MM-DD');
  });

  it('classifies date and time formats at both sides of each token boundary', () => {
    expect(service.hasDate('yyyy-MM-dd')).toBe(true);
    expect(service.hasDate('yyyy-MM')).toBe(false);
    expect(service.is24Hour('HH:mm')).toBe(true);
    expect(service.is24Hour('hh:mm')).toBe(false);
    expect(service.hasNoDay('yyyy-MM')).toBe(true);
    expect(service.hasNoDay('yyyy')).toBe(false);
    expect(service.hasNoDayAndMonth('yyyy')).toBe(true);
    expect(service.hasNoDayAndMonth('yyyy-MM')).toBe(false);
    expect(service.hasHours('HH')).toBe(true);
    expect(service.hasHours('HH:mm')).toBe(false);
    expect(service.hasMinutes('HH:mm')).toBe(true);
    expect(service.hasMinutes('mm')).toBe(false);
    expect(service.hasSeconds('ss')).toBe(true);
    expect(service.hasSeconds('mm')).toBe(false);
  });
});
