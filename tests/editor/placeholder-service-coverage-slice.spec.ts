import { FormControl, FormGroup } from '@angular/forms';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LabelSubstitutorDirective, PlaceholderService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { RpxLanguage, RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it } from 'vitest';

export const registered = true;

function createDirective(field: Partial<CaseField>, translations: Record<string, string> = {}, language: RpxLanguage = 'en') {
  const language$ = new BehaviorSubject<RpxLanguage>(language);
  const translationService = { language$, get language() { return language$.value; } };
  const pipe = { transform: (label: string) => language$.value === 'cy' ? translations[label] ?? label : label };
  const directive = new LabelSubstitutorDirective(
    new FieldsUtils(), new PlaceholderService(), pipe as unknown as RpxTranslatePipe,
    translationService as unknown as RpxTranslationService
  );
  directive.caseField = Object.assign(new CaseField(), field);
  return { directive, field: directive.caseField, language$ };
}

describe('Placeholder collection migration contract', () => {
  it('expands the label once per complex row in case data order', () => {
    const fields = { parties: [
      { id: 'party-2', value: { name: 'Bryn', role: 'Respondent' } },
      { id: 'party-1', value: { name: 'Ada', role: 'Applicant' } }
    ] };

    expect(new PlaceholderService().resolvePlaceholders(fields, '${parties.name}: ${parties.role}'))
      .toBe('Bryn: Respondent\n___\nAda: Applicant');
  });

  it('substitutes display labels for multi-select values and omits an unanswered field', () => {
    const fields: Record<string, unknown> = {
      choices: ['P', 'I'], 'choices---LABEL': ['Phone', 'In person'], detail: null
    };

    expect(new PlaceholderService().resolvePlaceholders(fields, 'Selected: ${choices}; details: ${detail}.'))
      .toBe('Selected: Phone, In person; details: .');
  });
});

describe('Label substitution migration contract', () => {
  it('interpolates current disabled form values after each language change and releases the subscription on destroy', () => {
    const template = 'For ${person}';
    const hint = 'Check ${person}';
    const { directive, field, language$ } = createDirective({ label: template, hint_text: hint }, { [template]: 'Ar gyfer ${person}' });
    const person = new FormControl({ value: 'Ada', disabled: true });
    directive.formGroup = new FormGroup({ person });

    directive.ngOnInit();
    expect(field).toMatchObject({ label: 'For Ada', hint_text: 'Check Ada', originalLabel: template, isTranslated: false });

    person.setValue('Bryn');
    language$.next('cy');
    expect(field).toMatchObject({ label: 'Ar gyfer Bryn', hint_text: 'Check Bryn', originalLabel: template, isTranslated: true });

    person.setValue('Ceri');
    language$.next('en');
    expect(field).toMatchObject({ label: 'For Ceri', hint_text: 'Check Ceri', isTranslated: false });

    directive.ngOnDestroy();
    language$.next('cy');
    expect(field).toMatchObject({ label: template, hint_text: hint, isTranslated: false });
  });

  it('leaves the resolved label available to the render pipe when both Welsh translations exist', () => {
    const template = 'For ${person}';
    const { directive, field } = createDirective({ label: template }, {
      [template]: 'Ar gyfer ${person}', 'For Ada': 'I Ada'
    }, 'cy');
    directive.formGroup = new FormGroup({ person: new FormControl('Ada') });

    directive.ngOnInit();
    expect(field).toMatchObject({ label: 'For Ada', originalLabel: template, isTranslated: false });
    directive.ngOnDestroy();
  });

  it('removes a NOCACHE marker in the middle of a placeholder before resolving it', () => {
    const { directive, field } = createDirective({ label: 'Data: ${prefix[NOCACHE]fieldName}' });
    directive.formGroup = new FormGroup({ prefixfieldName: new FormControl('value123') });

    directive.ngOnInit();
    expect(field).toMatchObject({ label: 'Data: value123', noCacheLabel: 'Data: ${prefixfieldName}' });
    directive.ngOnDestroy();
  });

  it('removes a NOCACHE marker at the end of a placeholder before resolving it', () => {
    const { directive, field } = createDirective({ label: 'Info: ${fieldName[NOCACHE]}' });
    directive.formGroup = new FormGroup({ fieldName: new FormControl('info') });

    directive.ngOnInit();
    expect(field).toMatchObject({ label: 'Info: info', noCacheLabel: 'Info: ${fieldName}' });
    directive.ngOnDestroy();
  });

  it('removes NOCACHE markers from multiple placeholders before resolving them', () => {
    const { directive, field } = createDirective({ label: '${[NOCACHE]field1} and ${[NOCACHE]field2}' });
    directive.formGroup = new FormGroup({ field1: new FormControl('value1'), field2: new FormControl('value2') });

    directive.ngOnInit();
    expect(field).toMatchObject({ label: 'value1 and value2', noCacheLabel: '${field1} and ${field2}' });
    directive.ngOnDestroy();
  });

  it('does not cache a marker-only placeholder and lets the real resolver clear its missing field', () => {
    const label = 'Value: ${[NOCACHE]}';
    const { directive, field } = createDirective({ label });
    directive.formGroup = new FormGroup({});

    directive.ngOnInit();
    expect(field.label).toBe('Value: ');
    expect(field.noCacheLabel).toBeUndefined();
    directive.ngOnDestroy();
  });

  it('refreshes a no-cache label with the new form owner and retains the literal marker outside the placeholder', () => {
    const template = 'For ${[NOCACHE]person} [NOCACHE]';
    const first = createDirective({ label: template });
    first.directive.formGroup = new FormGroup({ person: new FormControl('Ada') });
    first.directive.ngOnInit();
    expect(first.field).toMatchObject({ label: 'For Ada [NOCACHE]', noCacheLabel: 'For ${person} [NOCACHE]' });

    const second = createDirective(first.field);
    second.directive.formGroup = new FormGroup({ person: new FormControl('Bryn') });
    second.directive.ngOnInit();
    expect(second.field).toMatchObject({ label: 'For Bryn [NOCACHE]', noCacheLabel: 'For ${person} [NOCACHE]' });

    const readOnly = createDirective(first.field);
    readOnly.directive.ngOnInit();
    expect(readOnly.field.label).toBe('For Ada [NOCACHE]');

    first.directive.ngOnDestroy();
    second.directive.ngOnDestroy();
    readOnly.directive.ngOnDestroy();
  });

  it('substitutes only the search result value using the first matching context field', () => {
    const label = 'Label ${person}';
    const hint = 'Hint ${person}';
    const { directive, field } = createDirective({ label, hint_text: hint, value: 'Result for ${person}' });
    directive.contextFields = ['Ada', 'Bryn'].map(value => Object.assign(new CaseField(), {
      id: 'person', value, field_type: { id: 'Text', type: 'Text' }
    }));
    directive.elementsToSubstitute = ['value'];

    directive.ngOnInit();
    expect(field).toMatchObject({ value: 'Result for Ada', label, hint_text: hint });
    directive.ngOnDestroy();
  });
});
