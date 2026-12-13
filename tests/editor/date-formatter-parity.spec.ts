import { describe, expect, it } from 'vitest';
import { createDateFormatter, expectedLocalHour } from './date-formatter-parity-support';

export const registered = true;

describe('DateFormatter Toolkit parity', () => {
  const formatter = createDateFormatter();

  it('should render correct date if UTC date in yyyy-mm-dd format', () => {
    expect(formatter.transform('2017-07-26', null, null)).toBe('26 Jul 2017');
  });

  it('should render correct date if UTC date in yyyy-mm-ddZ format', () => {
    expect(formatter.transform('2017-07-26Z', null, null)).toBe('26 Jul 2017');
  });

  it('should render correct date if UTC date in yyyy-mm-dd format and format is short', () => {
    expect(formatter.transform('2017-07-26', null, 'short')).toBe('26 Jul 2017');
  });

  it('should render yyyy-mm-dd only if UTC date in incomplete yyyy-mm-ddThh:mm:ss format with hh only', () => {
    expect(formatter.transform('2017-07-26T12', null, null)).toBe('26 Jul 2017');
  });

  it('should render yyyy-mm-dd only if UTC date in incomplete yyyy-mm-ddThh:mm:ss format with hh and mm only', () => {
    expect(formatter.transform('2017-07-26T12:23', null, null)).toBe('26 Jul 2017');
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss AM format', () => {
    expect(formatter.transform('2017-07-26T09:09:05', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(9)}:09:05 AM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss noon format', () => {
    expect(formatter.transform('2017-07-26T12:09:05', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(12)}:09:05 PM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss PM format', () => {
    const firstPass = formatter.transform('2017-07-26T20:10:05', 'local', null);
    expect(firstPass).toBe(`26 Jul 2017, ${expectedLocalHour(8)}:10:05 PM`);
    expect(formatter.transform(firstPass, 'local', null)).toBe(firstPass);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss midnight format', () => {
    expect(formatter.transform('2017-07-26T00:10:05', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(12)}:10:05 AM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm AM format', () => {
    expect(formatter.transform('2017-07-26T09:09:05+00:00', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(9)}:09:05 AM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm PM format', () => {
    expect(formatter.transform('2017-07-26T20:10:05+00:00', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(8)}:10:05 PM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ AM format', () => {
    expect(formatter.transform('2017-07-26T09:09:05Z', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(9)}:09:05 AM`);
  });

  it('should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ format', () => {
    expect(formatter.transform('2017-07-26T20:10:05Z', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(8)}:10:05 PM`);
  });

  it('should render correct date if short format specified for UTC date with time', () => {
    expect(formatter.transform('2017-07-26T20:10:05Z', 'utc', 'short')).toBe('26 Jul 2017');
  });

  it('should render correct date for local zone with time', () => {
    expect(formatter.transform('2017-07-26T20:10:05Z', 'local', null))
      .toBe(`26 Jul 2017, ${expectedLocalHour(8)}:10:05 PM`);
  });

  it('should render correct date if short format specified for UTC date without time', () => {
    expect(formatter.transform('2017-07-26Z', null, 'short')).toBe('26 Jul 2017');
  });

  it('should format dates according to format', () => {
    expect(formatter.transform('2017-07-26', null, 'DD MMM YY')).toBe('26 Jul 17');
  });

  it('should format times according to format 12h', () => {
    expect(formatter.transform('2017-07-26', null, 'hh:mm:ss.SSS')).toBe('12:00:00.000');
  });

  it('should format times according to format 24h', () => {
    expect(formatter.transform('2017-07-26', null, 'HH:mm:ss.SSS')).toBe('00:00:00.000');
  });

  it('should format date times according to format', () => {
    expect(formatter.transform('2017-07-26T19:09:05', null, 'DD MMMM yyyy HH:mm:ss.SSS'))
      .toBe('26 July 2017 19:09:05.000');
  });

  it('should handle null dates', () => {
    expect(formatter.transform(null as never, null, null)).toBeNull();
  });

  it('should handle non-ISO BST dates', () => {
    expect(formatter.transform('Apr 10 2019', null, null)).toBe('10 Apr 2019');
  });

  it('should handle non-ISO GMT dates', () => {
    expect(formatter.transform('Jan 10 2019', null, null)).toBe('10 Jan 2019');
  });

  it('should handle already formatted BST date', () => {
    const firstPass = formatter.transform('2019-04-10', null, null);
    expect(firstPass).toBe('10 Apr 2019');
    expect(formatter.transform(firstPass, null, null)).toBe(firstPass);
  });

  it('should handle already formatted GMT date', () => {
    const firstPass = formatter.transform('2019-01-10', null, null);
    expect(firstPass).toBe('10 Jan 2019');
    expect(formatter.transform(firstPass, null, null)).toBe(firstPass);
  });

  it('should handle invalid dates', () => {
    expect(formatter.transform('Bob', null, null)).toBeNull();
  });
});
