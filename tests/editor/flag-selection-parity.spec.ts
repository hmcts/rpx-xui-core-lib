import { describe, expect, it, vi } from 'vitest';
import { CaseFlagFormFields } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';
import { RefdataCaseFlagType } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-flag/refdata-case-flag-type.enum';
import { createFlagSelectionHost, createInterpreterHost } from './flag-selection-parity-host';

describe('Case flag selection parity', () => {
  it('emits parent state and optional-comment decisions for eligible selected flags', async () => {
    const parentHost = await createFlagSelectionHost();
    const parentEvents: unknown[] = [];
    parentHost.component.caseFlagStateEmitter.subscribe(event => parentEvents.push(event));
    (parentHost.fixture.nativeElement.querySelector('#flag-type-0') as HTMLInputElement).click();
    parentHost.fixture.detectChanges();
    parentHost.component.onNext();
    expect(parentHost.component.flagTypes.map(flag => flag.name)).toEqual(['Child']);
    expect(parentHost.component.cachedFlagType.name).toBe('Reasonable adjustment');
    expect(parentHost.component.subJourneyIndex).toBe(1);
    expect(parentEvents).toEqual([expect.objectContaining({ isParentFlagType: true })]);
    parentHost.fixture.destroy();

    const optionalHost = await createFlagSelectionHost();
    const optionalEvents = vi.fn();
    optionalHost.component.flagCommentsOptionalEmitter.subscribe(optionalEvents);
    (optionalHost.fixture.nativeElement.querySelector('#flag-type-1') as HTMLInputElement).click();
    optionalHost.component.onNext();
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
    expect(externalHost.fixture.nativeElement.querySelector('#is-visible-externally')).toBeNull();
    externalHost.fixture.destroy();

    const supportedParty = await createFlagSelectionHost({ visibilityFeature: true });
    (supportedParty.fixture.nativeElement.querySelector('#flag-type-2') as HTMLInputElement).click();
    supportedParty.fixture.detectChanges();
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
});
