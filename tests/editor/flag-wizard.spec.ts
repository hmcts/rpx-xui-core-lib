import { describe, expect, it } from 'vitest';
import { createFlagWriterFixture, interpreterFlagTypes } from './flag-writer-host';

describe('Case flag writer rendered journey', () => {
  it('uses each previously selected nested flag as the localized next-step heading', async () => {
    const { fixture, refdata, locale } = await createFlagWriterFixture();
    const next = (): void => {
      fixture.componentInstance.next();
      fixture.detectChanges();
    };
    const selectFlag = (): void => {
      const input = fixture.nativeElement.querySelector('ccd-select-flag-type input[type="radio"]') as HTMLInputElement;
      expect(input).not.toBeNull();
      input.click();
      fixture.detectChanges();
    };

    (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    next();
    refdata.next([{ name: 'Root', childFlags: [{
      name: 'Reasonable adjustment', name_cy: 'Addasiad rhesymol', flagCode: 'RA', isParent: true, Path: ['Root'], childFlags: [{
        name: 'Language interpreter', name_cy: 'Dehonglydd iaith', flagCode: 'LI', isParent: true,
        Path: ['Root', 'Reasonable adjustment'], childFlags: [{
          name: 'I need help with forms', name_cy: 'Mae angen help gyda ffurflenni', flagCode: 'FORM-HELP', isParent: false,
          Path: ['Root', 'Reasonable adjustment', 'Language interpreter']
        }]
      }]
    }] }]);
    fixture.detectChanges();

    selectFlag();
    next();
    const heading = fixture.nativeElement.querySelector('#flag-type-heading') as HTMLElement;
    expect(heading.textContent).toContain('Reasonable adjustment');
    locale.next('cy');
    fixture.detectChanges();
    expect(heading.textContent).toContain('Addasiad rhesymol');

    selectFlag();
    next();
    expect(heading.textContent).toContain('Dehonglydd iaith');
    locale.next('en');
    fixture.detectChanges();
    expect(heading.textContent).toContain('Language interpreter');
    fixture.destroy();
  });

  it('renders the stored Welsh flag title when Welsh is selected before the flag is chosen', async () => {
    const { fixture, refdata } = await createFlagWriterFixture('cy');
    (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    refdata.next([{ name: 'Root', childFlags: [{
      name: 'Reasonable adjustment', name_cy: 'Addasiad rhesymol', flagCode: 'RA', isParent: true,
      Path: ['Root'], childFlags: [{ name: 'Child', flagCode: 'CHILD', isParent: false, Path: ['Root', 'Reasonable adjustment'] }]
    }] }]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('ccd-select-flag-type input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('#flag-type-heading') as HTMLElement;
    expect(heading.textContent).toContain('Addasiad rhesymol');
    fixture.destroy();
  });

  it('keeps the flag selection title unchanged until Next', async () => {
    const { fixture, refdata } = await createFlagWriterFixture();
    (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    refdata.next([{ name: 'Root', childFlags: [{
      name: 'Reasonable adjustment', name_cy: 'Addasiad rhesymol', flagCode: 'RA', isParent: true,
      Path: ['Root'], childFlags: [{ name: 'Child', flagCode: 'CHILD', isParent: false, Path: ['Root', 'Reasonable adjustment'] }]
    }] }]);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('#flag-type-heading') as HTMLElement;
    const initialTitle = heading.textContent?.trim();
    (fixture.nativeElement.querySelector('ccd-select-flag-type input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    expect(heading.textContent?.trim()).toBe(initialTitle);

    fixture.componentInstance.next();
    fixture.detectChanges();
    expect(heading.textContent).toContain('Reasonable adjustment');
    fixture.destroy();
  });

  it('falls back to the English flag title when Welsh text is missing', async () => {
    const { fixture, refdata } = await createFlagWriterFixture('cy');
    (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    refdata.next([{ name: 'Root', childFlags: [{
      name: 'English only adjustment', name_cy: '', flagCode: 'RA-EN', isParent: true,
      Path: ['Root'], childFlags: [{ name: 'Child', flagCode: 'CHILD', isParent: false, Path: ['Root', 'English only adjustment'] }]
    }] }]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('ccd-select-flag-type input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    const heading = fixture.nativeElement.querySelector('#flag-type-heading') as HTMLElement;
    expect(heading.textContent).toContain('English only adjustment');
    fixture.destroy();
  });

  it('moves focus from the error summary to the location radios', async () => {
    const { fixture } = await createFlagWriterFixture();
    fixture.componentInstance.next();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.govuk-error-summary__list a') as HTMLAnchorElement;
    const radios = fixture.nativeElement.querySelector('#conditional-radios-list') as HTMLDivElement;

    expect(link.getAttribute('href')).toBe('#conditional-radios-list');
    link.click();

    expect(document.activeElement).toBe(radios);
    fixture.destroy();
  });

  it('moves focus from the error summary to the flag-type radios', async () => {
    const { fixture, refdata } = await createFlagWriterFixture();
    (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    refdata.next([{ name: 'Root', childFlags: [{ name: 'New concern', flagCode: 'NEW', isParent: false,
      flagComment: true, Path: ['Root', 'New concern'] }] }]);
    fixture.detectChanges();

    fixture.componentInstance.next();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.govuk-error-summary__list a') as HTMLAnchorElement;
    const radios = fixture.nativeElement.querySelector('#conditional-radios-list') as HTMLDivElement;
    expect(link.getAttribute('href')).toBe('#conditional-radios-list');
    link.click();

    expect(document.activeElement).toBe(radios);
    fixture.destroy();
  });

  it('preserves persisted details through the real writer location type and comment stages', async () => {
    const { fixture, flags, refdata, reviewRequested } = await createFlagWriterFixture();
    expect(fixture.nativeElement.querySelector('ccd-select-flag-location')).not.toBeNull();
    expect(fixture.componentInstance.formGroup.errors).toEqual({ notAllCaseFlagStagesCompleted: true });
    const selectRadio = (): void => {
      const input = fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement;
      expect(input).not.toBeNull();
      input.click();
      fixture.detectChanges();
    };
    selectRadio();
    fixture.componentInstance.next();
    fixture.detectChanges();
    refdata.next([{ name: 'Root', childFlags: [{ name: 'New concern', flagCode: 'NEW', isParent: false, flagComment: true, Path: ['Root', 'New concern'] }] }]);
    fixture.detectChanges();
    selectRadio();
    fixture.componentInstance.next();
    fixture.detectChanges();
    expect(flags.value.details).toHaveLength(1);
    expect(flags.formatted_value.details).toHaveLength(1);
    const comment = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    expect(comment).not.toBeNull();
    comment.value = 'Synthetic safety concern';
    comment.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.componentInstance.next();
    fixture.detectChanges();
    expect(reviewRequested()).toBe(true);
    expect(flags.value.details).toHaveLength(2);
    expect(flags.value.details[0].id).toBe('existing');
    expect(flags.value.details[1].value.name).toBe('New concern');
    expect(fixture.componentInstance.formGroup.valid).toBe(true);
    fixture.destroy();
  });
});

async function openInterpreter(language: 'en' | 'cy') {
  const host = await createFlagWriterFixture(language);
  const { fixture, refdata } = host;
  const next = (): void => {
    fixture.componentInstance.next();
    fixture.detectChanges();
  };
  (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
  fixture.detectChanges();
  next();
  refdata.next(interpreterFlagTypes());
  fixture.detectChanges();
  (fixture.nativeElement.querySelector('input[type="radio"]') as HTMLInputElement).click();
  fixture.detectChanges();
  next();
  return { ...host, next, writer: fixture.componentInstance };
}

describe('Case flag interpreter selection', () => {
  it('requires an option even when the search text matches exactly', async () => {
    const { fixture, writer, next } = await openInterpreter('en');
    const search = writer.caseFlagParentFormGroup.get('languageSearchTerm');
    search.setValue('Arabic');
    next();
    expect(fixture.nativeElement.querySelector('ccd-search-language-interpreter')).not.toBeNull();
    expect(writer.errorMessages).toEqual([expect.objectContaining({ fieldId: 'languageSearchTerm' })]);
    search.setValue(writer.flagType.listOfValues[0]);
    next();
    expect(fixture.nativeElement.querySelector('ccd-add-comments')).not.toBeNull();
    expect(writer.errorMessages).toEqual([]);
    fixture.destroy();
  });

  it('keeps reference language values in their own locale fields', async () => {
    const welsh = await openInterpreter('cy');
    const search = welsh.writer.caseFlagParentFormGroup.get('languageSearchTerm');
    search.setValue(welsh.writer.flagType.listOfValues[0]);
    expect(welsh.writer.populateNewFlagDetailInstance()).toMatchObject({
      subTypeKey: 'AR', subTypeValue: 'Arabic', subTypeValue_cy: null
    });
    search.setValue(welsh.writer.flagType.listOfValues[1]);
    expect(welsh.writer.populateNewFlagDetailInstance()).toMatchObject({
      subTypeKey: 'CY', subTypeValue: 'Welsh', subTypeValue_cy: 'Cymraeg'
    });
    welsh.fixture.destroy();

    const english = await openInterpreter('en');
    english.writer.caseFlagParentFormGroup.get('languageSearchTerm').setValue(english.writer.flagType.listOfValues[2]);
    expect(english.writer.populateNewFlagDetailInstance()).toMatchObject({
      subTypeKey: 'TEST-CY-ONLY', subTypeValue: null, subTypeValue_cy: 'Iaith brawf'
    });
    english.fixture.destroy();
  });

  it('keeps manual entry separate from search text', async () => {
    const { fixture, writer, next } = await openInterpreter('cy');
    const form = writer.caseFlagParentFormGroup;
    (fixture.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement).click();
    fixture.detectChanges();
    next();
    expect(writer.errorMessages).toEqual([expect.objectContaining({ fieldId: 'manual-language-entry' })]);
    form.get('manualLanguageEntry').setValue('Portuguese');
    form.get('languageSearchTerm').setValue('Arabic');
    next();
    expect(writer.errorMessages).toEqual([expect.objectContaining({ fieldId: 'languageSearchTerm' })]);
    form.get('languageSearchTerm').setValue('');
    next();
    expect(writer.errorMessages).toEqual([]);
    expect(writer.populateNewFlagDetailInstance()).toMatchObject({
      subTypeKey: null, subTypeValue: null, subTypeValue_cy: 'Portuguese'
    });
    fixture.destroy();
  });
});
