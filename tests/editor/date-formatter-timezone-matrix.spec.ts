import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CaseField, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatePipe, ReadDateFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';
import { createDateFormatter } from './date-formatter-parity-support';

export const registered = true;

interface TimezoneOverrideSession {
  send(method: 'Emulation.setTimezoneOverride', parameters: { timezoneId: string }): Promise<unknown>;
}

const timezoneCases = [
  {
    timezoneId: 'UTC',
    summerTimestamp: '26 Jul 2017, 8:10:05 PM',
    winterBoundaryTimestamp: '1 Jan 2017, 2:30:00 AM'
  },
  {
    timezoneId: 'Europe/London',
    summerTimestamp: '26 Jul 2017, 9:10:05 PM',
    winterBoundaryTimestamp: '1 Jan 2017, 2:30:00 AM'
  },
  {
    timezoneId: 'America/Los_Angeles',
    summerTimestamp: '26 Jul 2017, 1:10:05 PM',
    winterBoundaryTimestamp: '31 Dec 2016, 6:30:00 PM'
  }
] as const;

describe('DateFormatter Toolkit timezone portability', () => {
  it('renders local timestamps using the active timezone and its seasonal offset', async () => {
    const session = cdp() as unknown as TimezoneOverrideSession;
    const formatter = createDateFormatter();

    try {
      for (const { timezoneId, summerTimestamp, winterBoundaryTimestamp } of timezoneCases) {
        await session.send('Emulation.setTimezoneOverride', { timezoneId });
        expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(timezoneId);

        expect(formatter.transform('2017-07-26T20:10:05Z', 'local', null)).toBe(summerTimestamp);
        expect(formatter.transform('2017-01-01T02:30:00Z', 'local', null)).toBe(winterBoundaryTimestamp);
      }
    } finally {
      await session.send('Emulation.setTimezoneOverride', { timezoneId: '' });
    }
  });
});

describe('ReadDateField Toolkit timezone portability', () => {
  it('keeps the rendered UTC wall time stable across browser timezones', async () => {
    const session = cdp() as unknown as TimezoneOverrideSession;
    const originalTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const timezoneIds = ['UTC', 'Europe/London', 'America/Los_Angeles'] as const;
    const displayedValues = [
      ['2017-07-26T20:10:05Z', '26 Jul 2017, 8:10:05 PM'],
      ['2017-01-01T02:30:00Z', '1 Jan 2017, 2:30:00 AM']
    ] as const;
    const mountedFixtures: ComponentFixture<ReadDateFieldComponent>[] = [];

    try {
      await TestBed.configureTestingModule({
        imports: [CommonModule, ReactiveFormsModule],
        declarations: [ReadDateFieldComponent, DatePipe],
        providers: [FormatTranslatorService]
      }).compileComponents();

      for (const timezoneId of timezoneIds) {
        await session.send('Emulation.setTimezoneOverride', { timezoneId });
        expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(timezoneId);

        for (const [timestamp, expectedText] of displayedValues) {
          const fixture = TestBed.createComponent(ReadDateFieldComponent);
          fixture.componentInstance.caseField = {
            id: 'readOnlyDateTime',
            label: 'Date and time',
            display_context: 'OPTIONAL',
            field_type: { id: 'Date', type: 'Date' },
            dateTimeDisplayFormat: null,
            value: timestamp
          } as CaseField;
          fixture.componentInstance.formGroup = new FormGroup({});
          fixture.detectChanges();
          mountedFixtures.push(fixture);
          expect(fixture.nativeElement.textContent.trim()).toBe(expectedText);
          fixture.destroy();
          mountedFixtures.pop();
        }
      }
    } finally {
      mountedFixtures.forEach(fixture => fixture.destroy());
      TestBed.resetTestingModule();
      await session.send('Emulation.setTimezoneOverride', { timezoneId: '' });
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(originalTimezone);
    }
  });
});
