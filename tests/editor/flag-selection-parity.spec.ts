import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import {
  CaseFlagFormFields, SearchLanguageInterpreterErrorMessage, SelectFlagTypeErrorMessage
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { RefdataCaseFlagType } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-flag/refdata-case-flag-type.enum';
import { createFlagSelectionEventHost, createFlagSelectionHost, createInterpreterHost, typeInterpreterSearch } from './flag-selection-parity-host';

function refresh(fixture: ComponentFixture<unknown>): void {
  fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
}

describe('Case flag selection parity', () => {
  it('emits parent state and optional-comment decisions for eligible selected flags', async () => {
    const parentHost = await createFlagSelectionHost();
    const parentEvents: unknown[] = [];
    const parentOptionalEvents = vi.fn();
    parentHost.component.caseFlagStateEmitter.subscribe(event => parentEvents.push(event));
    parentHost.component.flagCommentsOptionalEmitter.subscribe(parentOptionalEvents);
    (parentHost.fixture.nativeElement.querySelector('#flag-type-0') as HTMLInputElement).click();
    parentHost.fixture.detectChanges();
    expect(parentHost.component.selectedFlagType?.name).toBe('Reasonable adjustment');
    parentHost.component.onNext();
    expect(parentHost.component.flagTypes.map(flag => flag.name)).toEqual(['Child']);
    expect(parentHost.component.cachedFlagType.name).toBe('Reasonable adjustment');
    expect(parentHost.component.subJourneyIndex).toBe(1);
    expect(parentEvents).toEqual([expect.objectContaining({ isParentFlagType: true })]);
    expect(parentOptionalEvents).not.toHaveBeenCalled();
    parentHost.fixture.destroy();

    const optionalHost = await createFlagSelectionHost();
    const optionalStateEvents: unknown[] = [];
    const optionalEvents = vi.fn();
    optionalHost.component.caseFlagStateEmitter.subscribe(event => optionalStateEvents.push(event));
    optionalHost.component.flagCommentsOptionalEmitter.subscribe(optionalEvents);
    (optionalHost.fixture.nativeElement.querySelector('#flag-type-1') as HTMLInputElement).click();
    expect(optionalHost.component.selectedFlagType?.name).toBe('Potentially suicidal');
    optionalHost.component.onNext();
    expect(optionalStateEvents).toEqual([expect.objectContaining({ isParentFlagType: false })]);
    expect(optionalEvents).toHaveBeenCalledExactlyOnceWith(null);
    optionalHost.fixture.destroy();

    const mandatoryHost = await createFlagSelectionHost();
    const mandatoryEvents = vi.fn();
    mandatoryHost.component.flagCommentsOptionalEmitter.subscribe(mandatoryEvents);
    (mandatoryHost.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement).click();
    mandatoryHost.component.onNext();
    expect(mandatoryEvents).not.toHaveBeenCalled();
    mandatoryHost.fixture.destroy();
  });

  it('filters Other and enforces party visibility checkbox rules', async () => {
    const externalHost = await createFlagSelectionHost({ external: true, visibilityFeature: true });
    expect(externalHost.fixture.nativeElement.querySelectorAll('input[type="radio"]')).toHaveLength(2);
    expect(Array.from(externalHost.fixture.nativeElement.querySelectorAll('label.govuk-radios__label'))
      .map((label: Element) => label.textContent?.trim()))
      .toEqual(['Reasonable adjustment', 'Potentially suicidal']);
    expect(externalHost.fixture.nativeElement.querySelector('#is-visible-externally')).toBeNull();
    externalHost.fixture.destroy();

    const supportedParty = await createFlagSelectionHost({ visibilityFeature: true });
    (supportedParty.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement).click();
    supportedParty.fixture.detectChanges();
    expect(supportedParty.component.selectedFlagType?.flagCode).toBe('OT0001');
    expect(supportedParty.component.otherFlagTypeSelected).toBe(true);
    const visibility = supportedParty.fixture.nativeElement.querySelector('#is-visible-externally') as HTMLInputElement;
    expect(visibility).not.toBeNull();
    visibility.click();
    expect(supportedParty.component.formGroup.get(CaseFlagFormFields.IS_VISIBLE_INTERNALLY_ONLY)?.value).toBe(true);
    supportedParty.fixture.destroy();

    const unsupportedParty = await createFlagSelectionHost({ visibilityFeature: false });
    (unsupportedParty.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement).click();
    unsupportedParty.fixture.detectChanges();
    expect(unsupportedParty.fixture.nativeElement.querySelector('#is-visible-externally')).toBeNull();
    unsupportedParty.fixture.destroy();

    const caseLevel = await createFlagSelectionHost({ caseLevel: true, visibilityFeature: true });
    (caseLevel.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement).click();
    caseLevel.fixture.detectChanges();
    expect(caseLevel.fixture.nativeElement.querySelector('#is-visible-externally')).toBeNull();
    expect(caseLevel.component.isCaseLevelFlag).toBe(true);
    caseLevel.fixture.destroy();
  });

  it('renders the no-selection error on the flag-type screen', async () => {
    const host = await createFlagSelectionEventHost();
    try {
      await userEvent.click(host.fixture.nativeElement.querySelector('#continue-flag-selection'));
      host.fixture.detectChanges();

      const error = host.fixture.nativeElement.querySelector('#flag-type-not-selected-error-message') as HTMLElement;
      expect(error).not.toBeNull();
      expect(error.textContent).toContain(SelectFlagTypeErrorMessage.FLAG_TYPE_NOT_SELECTED);
      expect(host.fixture.componentInstance.lastFlagState?.errorMessages).toContainEqual(expect.objectContaining({
        description: SelectFlagTypeErrorMessage.FLAG_TYPE_NOT_SELECTED
      }));
    } finally {
      host.fixture.destroy();
    }
  });

  it('renders the required Other-description error on invalid continuation', async () => {
    const host = await createFlagSelectionEventHost();
    try {
      const otherOption = host.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement;
      await userEvent.click(otherOption);
      host.fixture.detectChanges();

      await userEvent.click(host.fixture.nativeElement.querySelector('#continue-flag-selection'));
      host.fixture.detectChanges();

      const error = host.fixture.nativeElement.querySelector('#flag-type-error-message') as HTMLElement;
      expect(error).not.toBeNull();
      expect(error.textContent).toContain(SelectFlagTypeErrorMessage.FLAG_TYPE_NOT_ENTERED);
      expect(host.fixture.componentInstance.lastFlagState?.errorMessages).toContainEqual(expect.objectContaining({
        fieldId: 'other-flag-type-description', description: SelectFlagTypeErrorMessage.FLAG_TYPE_NOT_ENTERED
      }));
    } finally {
      host.fixture.destroy();
    }
  });

  it('resolves party flag types using the case-type service code', async () => {
    const host = await createFlagSelectionHost({ useCaseTypeLookup: true });
    expect(host.serviceLookup).toHaveBeenCalledWith('case-type');
    expect(host.refdata).toHaveBeenCalledWith('resolved-service', RefdataCaseFlagType.PARTY, true, false);
    host.fixture.destroy();
  });

});

describe('Case flag interpreter parity', () => {
  const languages = [
    { key: 'FRA1', value: 'French1', value_cy: 'Ffrangeg1' },
    { key: 'FRA2', value: 'French2', value_cy: 'Ffrangeg2' },
    { key: 'FRA3', value: 'French3', value_cy: 'Ffrangeg3' },
    { key: 'GB', value: 'English', value_cy: '' },
    { key: 'CY', value: '', value_cy: 'Cymraeg' },
  ];

  it('filters languages in source order and falls back between locales', async () => {
    const host = await createInterpreterHost({ languages });
    let filtered: typeof languages = [];
    host.component.filteredLanguages$.subscribe(items => { filtered = items; });
    const search = host.component.formGroup.get('languageSearchTerm');

    search?.setValue('fre');
    expect(filtered.map(language => language.key)).toEqual(['FRA1', 'FRA2', 'FRA3']);
    host.language.next('cy');
    search?.setValue('ffr');
    expect(filtered.map(language => language.key)).toEqual(['FRA1', 'FRA2', 'FRA3']);
    search?.setValue('fre');
    expect(filtered).toEqual([]);
    expect(host.component.noResults).toBe(true);
    search?.setValue('Cym');
    expect(filtered.map(language => language.key)).toEqual(['CY']);
    expect(host.component.displayLanguage({ key: 'GB', value: 'English', value_cy: '' })).toBe('English');
    host.language.next('en');
    expect(host.component.displayLanguage({ key: 'CY', value: '', value_cy: 'Cymraeg' })).toBe('Cymraeg');
    host.fixture.destroy();
  });

  it('reports no matches in component state and suppresses filtered options below three characters', async () => {
    const host = await createInterpreterHost({ languages });
    let filtered: typeof languages = [];
    host.component.filteredLanguages$.subscribe(items => { filtered = items; });
    const search = host.component.formGroup.get('languageSearchTerm');

    search?.setValue('ger');
    expect(filtered).toEqual([]);
    expect(host.component.noResults).toBe(true);
    expect(host.component.searchTerm).toBe('ger');
    search?.setValue('ge');
    expect(filtered).toEqual([]);
    expect(host.component.noResults).toBe(true);
    expect(host.component.searchTerm).toBe('ge');
    host.fixture.destroy();
  });

  it('accepts 80 manual characters and rejects 81', async () => {
    const host = await createInterpreterHost({ languages });
    const toggle = host.fixture.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement;
    toggle.click();
    host.fixture.detectChanges();
    const manual = host.component.formGroup.get('manualLanguageEntry');
    manual?.setValue('x'.repeat(80));
    host.component.onNext();
    expect(host.component.errorMessages).toEqual([]);
    manual?.setValue('x'.repeat(81));
    host.component.onNext();
    expect(host.component.errorMessages).toEqual([expect.objectContaining({ fieldId: 'manual-language-entry' })]);
    host.fixture.destroy();
  });

  it('renders matching English and Welsh options and keeps English-only values selectable in Welsh', async () => {
    const host = await createInterpreterHost({ languages });
    typeInterpreterSearch(host, 'fre');
    expect(Array.from(document.querySelectorAll('mat-option')).map(option => option.textContent?.trim()))
      .toEqual(['French1', 'French2', 'French3']);

    host.language.next('cy');
    typeInterpreterSearch(host, 'ffr');
    expect(Array.from(document.querySelectorAll('mat-option')).map(option => option.textContent?.trim()))
      .toEqual(['Ffrangeg1', 'Ffrangeg2', 'Ffrangeg3']);

    host.language.next('en');
    typeInterpreterSearch(host, 'eng');
    expect(document.querySelectorAll('mat-option')).toHaveLength(1);
    const englishOption = document.querySelector('mat-option');
    expect(englishOption?.textContent).toContain('English');
    expect(englishOption?.getAttribute('aria-disabled')).toBe('false');

    host.language.next('cy');
    typeInterpreterSearch(host, 'eng');
    expect(document.querySelectorAll('mat-option')).toHaveLength(1);
    const welshFallbackOption = document.querySelector('mat-option');
    expect(welshFallbackOption?.textContent).toContain('English');
    expect(welshFallbackOption?.getAttribute('aria-disabled')).toBe('false');
    host.fixture.destroy();
  });

  it('renders disabled no-results options for unmatched English and Welsh searches', async () => {
    const host = await createInterpreterHost({ languages });
    typeInterpreterSearch(host, 'ffr');
    expect(document.querySelectorAll('mat-option')).toHaveLength(1);
    const englishNoResults = document.querySelector('mat-option');
    expect(englishNoResults?.textContent).toContain('No results found');
    expect(englishNoResults?.getAttribute('aria-disabled')).toBe('true');

    host.language.next('cy');
    typeInterpreterSearch(host, 'fre');
    expect(document.querySelectorAll('mat-option')).toHaveLength(1);
    const welshNoResults = document.querySelector('mat-option');
    expect(welshNoResults?.textContent).toContain('No results found');
    expect(welshNoResults?.getAttribute('aria-disabled')).toBe('true');

    host.language.next('en');
    typeInterpreterSearch(host, 'ger');
    expect(document.querySelectorAll('mat-option')).toHaveLength(1);
    const unmatchedLanguage = document.querySelector('mat-option');
    expect(unmatchedLanguage?.textContent).toContain('No results found');
    expect(unmatchedLanguage?.getAttribute('aria-disabled')).toBe('true');
    host.fixture.destroy();
  });

  it('keeps the autocomplete panel hidden while the search is below three characters', async () => {
    const host = await createInterpreterHost({ languages });
    typeInterpreterSearch(host, 'en');
    const panel = document.querySelector('.mat-autocomplete-panel-extend');
    expect(panel).not.toBeNull();
    expect(panel?.classList).toContain('mat-mdc-autocomplete-hidden');
    expect(document.querySelectorAll('mat-option')).toHaveLength(0);
    host.fixture.destroy();
  });

  it('renders the page title in the selected language and falls back when a translation is missing', async () => {
    const host = await createInterpreterHost({ languages });
    const title = host.fixture.nativeElement.querySelector('.govuk-label--m') as HTMLElement;
    expect(title.textContent).toContain('Language Interpreter');

    host.language.next('cy');
    refresh(host.fixture);
    expect(title.textContent).toContain('Cyfieithydd');

    host.component.flagType.name_cy = null;
    refresh(host.fixture);
    expect(title.textContent).toContain('Language Interpreter');

    host.language.next('en');
    refresh(host.fixture);
    host.component.flagType.name = null;
    host.component.flagType.name_cy = 'Cyfieithydd';
    refresh(host.fixture);
    expect(title.textContent).toContain('Cyfieithydd');

    host.component.flagType.name = 'Language Interpreter';
    refresh(host.fixture);
    host.language.next('en');
    refresh(host.fixture);
    expect(title.textContent).toContain('Language Interpreter');
    host.language.next('cy');
    refresh(host.fixture);
    expect(title.textContent).toContain('Cyfieithydd');
    host.fixture.destroy();
  });

  it('renders an error when no interpreter language is selected', async () => {
    const host = await createInterpreterHost({ languages });
    host.component.onNext();
    refresh(host.fixture);
    expect(host.fixture.nativeElement.querySelector('#language-not-selected-error-message')?.textContent)
      .toContain(SearchLanguageInterpreterErrorMessage.LANGUAGE_NOT_ENTERED);
    expect(host.component.errorMessages).toEqual([expect.objectContaining({ fieldId: 'languageSearchTerm' })]);
    host.fixture.destroy();
  });

  it('renders manual entry errors at 81 characters and clears them at the limit or when hidden', async () => {
    const host = await createInterpreterHost({ languages });
    const toggle = host.fixture.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement;
    toggle.click();
    host.fixture.detectChanges();
    expect(host.fixture.nativeElement.querySelector('#manual-language-entry')).not.toBeNull();

    host.component.onNext();
    refresh(host.fixture);
    expect(host.fixture.nativeElement.querySelector('#language-not-entered-error-message')?.textContent)
      .toContain(SearchLanguageInterpreterErrorMessage.LANGUAGE_NOT_ENTERED);
    expect(host.fixture.nativeElement.querySelector('#language-not-selected-error-message')).toBeNull();

    const manual = host.fixture.nativeElement.querySelector('#manual-language-entry') as HTMLInputElement;
    manual.value = 'x'.repeat(81);
    manual.dispatchEvent(new Event('input'));
    host.component.onNext();
    refresh(host.fixture);
    expect(host.fixture.nativeElement.querySelector('#language-char-limit-error-message')?.textContent)
      .toContain(SearchLanguageInterpreterErrorMessage.LANGUAGE_CHAR_LIMIT_EXCEEDED);
    expect(host.fixture.nativeElement.querySelector('#language-not-selected-error-message')).toBeNull();

    manual.value = 'x'.repeat(80);
    manual.dispatchEvent(new Event('input'));
    host.component.onNext();
    refresh(host.fixture);
    expect(host.component.errorMessages).toHaveLength(0);
    expect(host.fixture.nativeElement.querySelector('#language-not-selected-error-message')).toBeNull();
    expect(host.fixture.nativeElement.querySelector('#language-not-entered-error-message')).toBeNull();
    expect(host.fixture.nativeElement.querySelector('#language-char-limit-error-message')).toBeNull();

    manual.value = 'Portuguese';
    manual.dispatchEvent(new Event('input'));
    toggle.click();
    host.fixture.detectChanges();
    expect(host.component.formGroup.get('manualLanguageEntry')?.value).toBeNull();
    expect(host.fixture.nativeElement.querySelector('#manual-language-entry')).toBeNull();
    host.fixture.destroy();
  });

  it('validates before advancing and rejects simultaneous reference and manual entries', async () => {
    const host = await createInterpreterHost({ languages });
    const search = host.component.formGroup.get('languageSearchTerm');
    const onNext = vi.spyOn(host.component, 'onNext');
    const childNext = vi.fn();
    host.component.journeyPageNumber = 1;
    host.component.journeyEndPageNumber = 2;
    host.component.childJourney = { next: childNext } as never;

    search?.setValue(languages[0]);
    host.component.next();
    expect(onNext).toHaveBeenCalledOnce();
    expect(childNext).toHaveBeenCalledOnce();

    search?.setValue('Arabic');
    host.component.next();
    expect(onNext).toHaveBeenCalledTimes(2);
    expect(childNext).toHaveBeenCalledOnce();
    expect(host.component.errorMessages).toEqual([expect.objectContaining({ fieldId: 'languageSearchTerm' })]);

    (host.fixture.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement).click();
    host.fixture.detectChanges();
    host.component.formGroup.get('manualLanguageEntry')?.setValue('Portuguese');
    search?.setValue(languages[0]);
    host.component.next();
    expect(onNext).toHaveBeenCalledTimes(3);
    expect(childNext).toHaveBeenCalledOnce();
    expect(host.component.errorMessages).toEqual([expect.objectContaining({
      description: SearchLanguageInterpreterErrorMessage.LANGUAGE_ENTERED_IN_BOTH_FIELDS,
      fieldId: 'languageSearchTerm'
    })]);
    host.fixture.destroy();
  });
});
