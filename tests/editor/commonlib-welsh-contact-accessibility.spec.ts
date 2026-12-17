import { TestBed } from '@angular/core/testing';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { AccessibilityComponent, AccessibilityModule } from '@hmcts/rpx-xui-core-lib/ui/accessibility';
import { BadgeColour, ContactDetailsComponent, ContactDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/contact-details';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

const statementPhrases = {
  'Manage Cases': 'Rheoli Achosion',
  'Manage Organisation': 'Rheoli Sefydliad',
  'is used across several services. Please use links to find contact information for each service.': 'Gwybodaeth gyswllt y gwasanaethau',
  "If you're a legal professional and need information on this website in a different format like accessible PDF, large print, easy read, audio recording or braille, you can:": 'Fformatau hygyrch i weithwyr cyfreithiol proffesiynol:',
  'email:': 'e-bost:',
  'call the service you require, as listed below.': 'Ffoniwch y gwasanaeth a restrir isod.',
  'call the service you require as listed above.': 'Ffoniwch y gwasanaeth a restrir uchod.'
};

function translationFixture(phrases: Readonly<Record<string, string>>) {
  const translate = vi.fn((phrase: string) => of(phrases[phrase] ?? phrase));
  return { provide: RpxTranslationService, useValue: { getTranslation$: translate } };
}

describe('CommonLib Welsh accessibility rendering', () => {
  for (const { application, query, label, translatedLabel } of [
    { application: 'Manage Cases', query: '?manage-case', label: 'Manage Cases', translatedLabel: statementPhrases['Manage Cases'] },
    { application: 'Manage Organisations', query: '?xui-mo-webapp', label: 'Manage Organisation', translatedLabel: statementPhrases['Manage Organisation'] }
  ]) {
    it(`translates the ${application} statement and feedback without changing contact destinations`, async () => {
      const translation = translationFixture(statementPhrases);
      await TestBed.configureTestingModule({ imports: [AccessibilityModule], providers: [translation] }).compileComponents();
      const fixture = TestBed.createComponent(AccessibilityComponent);
      const { href, pathname } = window.location;
      const previousState = window.history.state;
      try {
        window.history.replaceState(previousState, '', pathname + query);
        fixture.detectChanges();
      } finally {
        window.history.replaceState(previousState, '', href);
      }
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('h1')?.textContent?.trim()).toBe(`Accessibility statement for MyHMCTS ${translatedLabel}`);
      expect(root.querySelector('h1 + p')?.textContent?.trim()).toBe(`MyHMCTS ${translatedLabel} Gwybodaeth gyswllt y gwasanaethau`);
      expect(translation.useValue.getTranslation$).toHaveBeenCalledWith(label);
      expect(root.textContent).toContain('Fformatau hygyrch i weithwyr cyfreithiol proffesiynol:');
      expect(root.textContent).toContain('Ffoniwch y gwasanaeth a restrir isod.');
      expect(root.textContent).toContain('Ffoniwch y gwasanaeth a restrir uchod.');
      for (const email of ['HMCTSforms@justice.gov.uk', 'customer.service@justice.gov.uk']) {
        const link = root.querySelector(`a[href="mailto:${email}"]`);
        expect(link?.textContent).toBe(email);
        expect(link?.parentElement?.textContent).toContain('e-bost:');
        expect(translation.useValue.getTranslation$).not.toHaveBeenCalledWith(email);
      }
    });
  }
});

describe('CommonLib Welsh contact rendering', () => {
  it('translates configured display values while preserving contact destinations and email', async () => {
    const translation = translationFixture({
      'Help desk': 'Desg gymorth',
      'Open': 'Ar agor',
      'Support site': 'Safle cymorth',
      'England and Wales: 0300 123 4567': 'Cymru a Lloegr: 0300 123 4567',
      'Monday to Friday': 'Dydd Llun i ddydd Gwener',
      'Email:': 'E-bost:',
      'Contact:': 'Cyswllt:',
      'Phone:': 'Ffôn:',
      'Opening times:': 'Oriau agor:'
    });
    await TestBed.configureTestingModule({ imports: [ContactDetailsModule], providers: [translation] }).compileComponents();
    const fixture = TestBed.createComponent(ContactDetailsComponent);
    const email = 'help@example.test';
    const contactLink = 'https://example.test/help';
    fixture.componentRef.setInput('data', {
      title: 'Help desk',
      badgeColour: BadgeColour.BADGE_BLUE,
      badgeText: 'Open',
      email,
      contactDetails: { name: 'Support site', contactLink },
      phone: 'England and Wales: 0300 123 4567',
      openingTimes: 'Monday to Friday'
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const emailAnchor = root.querySelector(`a[href="mailto:${email}"]`);
    const supportAnchor = root.querySelector(`a[href="${contactLink}"]`);

    expect(root.querySelector('h3')?.textContent).toBe('Desg gymorth');
    expect(root.querySelector('.hmcts-badge--blue')?.textContent).toBe('Ar agor');
    expect(emailAnchor?.textContent).toBe(email);
    expect(emailAnchor?.parentElement?.textContent).toContain('E-bost:');
    expect(supportAnchor?.textContent).toBe('Safle cymorth');
    expect(supportAnchor?.getAttribute('rel')).toBe('external');
    expect(supportAnchor?.parentElement?.textContent).toContain('Cyswllt:');
    expect(root.querySelector('.phone')?.textContent).toBe('Ffôn: Cymru a Lloegr: 0300 123 4567');
    expect(root.querySelector('.opening-times')?.textContent).toBe('Oriau agor: Dydd Llun i ddydd Gwener');
    expect(translation.useValue.getTranslation$).not.toHaveBeenCalledWith(email);
    expect(translation.useValue.getTranslation$).not.toHaveBeenCalledWith(contactLink);
  });
});
