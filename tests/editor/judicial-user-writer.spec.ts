import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { CaseField, CaseNotifier, SessionStorageService, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseFlagRefdataService, FieldLabelPipe, FirstErrorPipe, FormValidatorsService, WriteJudicialUserFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  FieldTypeSanitiser, FormValueService, IsCompoundPipe, JudicialUserModel, JurisdictionService
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { PageValidationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/page-validation.service';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

export const registered = true;

function user(name: string, personalCode = name.toLowerCase()): JudicialUserModel {
  return {
    fullName: name, personalCode, idamId: `id-${personalCode}`, emailId: `${personalCode}@example.test`,
    isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: name, surname: name, title: 'Judge'
  };
}
const incompleteJudicialLabels: { person: JudicialUserModel; display: string }[] = [
  { person: { ...user('No Email', 'no-email'), emailId: null }, display: 'No Email' },
  { person: { ...user('No Name', 'no-name'), fullName: null }, display: ' (no-name@example.test)' },
  { person: { ...user('No Label', 'no-label'), fullName: null, emailId: null }, display: '' }
];

function judicialField(): CaseField {
  const children = ['idamId', 'personalCode'].map(id => Object.assign(new CaseField(), {
    id, label: id, display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }
  }));
  return Object.assign(new CaseField(), {
    id: 'Judge', label: 'Judicial person', display_context: 'MANDATORY', value: null,
    field_type: { id: 'JudicialUser', type: 'Complex', complex_fields: children }
  });
}
@Component({
  standalone: false,
  providers: [RpxTranslatePipe],
  template: `
    <ccd-write-judicial-user-field *ngIf="visible" [caseField]="field" [formGroup]="form" [parent]="parent" />
    <button type="button">Next case field</button>
  `
})
class JudicialHost {
  @Input() visible = true;
  field = judicialField();
  form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Cadw’r testun') });
  parent?: FormGroup;
}
interface Search {
  term: string;
  service: string;
  response: Subject<JudicialUserModel[]>;
  released: boolean;
}
interface Options {
  optional?: boolean;
  saved?: { idamId: string; personalCode: string | null };
  caseTypeFailure?: boolean;
  caseTypeEmpty?: boolean;
  caseTypeNull?: boolean;
  serviceNameFailure?: boolean;
  notifiedCaseType?: string;
  nested?: boolean;
}
function render(fixture: ComponentFixture<JudicialHost>): void {
  fixture.changeDetectorRef.markForCheck();
  for (const child of fixture.debugElement.queryAll(By.directive(WriteJudicialUserFieldComponent))) {
    child.injector.get(ChangeDetectorRef).markForCheck();
  }
  fixture.detectChanges();
}
async function mount(options: Options = {}) {
  const selected = new BehaviorSubject({ id: 'JUR', currentCaseType: { id: 'CaseType-trial' } });
  const caseView = new BehaviorSubject<unknown>(options.notifiedCaseType ? {
    case_type: { id: options.notifiedCaseType, jurisdiction: { id: 'CASE-JUR' } }
  } : null);
  const hydration = new Subject<JudicialUserModel[]>();
  const hydrationRequests: string[][] = [];
  const searches: Search[] = [];
  const jurisdiction = {
    getSelectedJurisdiction: () => selected,
    searchJudicialUsersByPersonalCodes: vi.fn((codes: string[]) => {
      hydrationRequests.push(codes);
      return hydration.asObservable();
    }),
    searchJudicialUsers: vi.fn((term: string, service: string) => {
      const request: Search = { term, service, response: new Subject<JudicialUserModel[]>(), released: false };
      searches.push(request);
      return new Observable<JudicialUserModel[]>(observer => {
        const subscription = request.response.subscribe(observer);
        return () => { request.released = true; subscription.unsubscribe(); };
      });
    })
  };
  const reference = {
    getHmctsServiceDetailsByCaseType: vi.fn((id: string) => {
      if (options.caseTypeFailure) return throwError(() => new Error(`No service for ${id}`));
      if (options.caseTypeEmpty) return of([]);
      if (options.caseTypeNull) return of(null);
      return of([{ service_code: 'CASE-SERVICE' }]);
    }),
    getHmctsServiceDetailsByServiceName: vi.fn((name: string) => options.serviceNameFailure
      ? throwError(() => new Error(`No service for ${name}`)) : of([{ service_code: `FALLBACK-${name}` }]))
  };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule, MatInputModule, NoopAnimationsModule],
    declarations: [JudicialHost, WriteJudicialUserFieldComponent, FieldLabelPipe, FirstErrorPipe],
    providers: [IsCompoundPipe, FormValidatorsService,
      { provide: JurisdictionService, useValue: jurisdiction },
      { provide: CaseFlagRefdataService, useValue: reference },
      { provide: CaseNotifier, useValue: { caseView } },
      { provide: SessionStorageService, useValue: {} },
      { provide: RpxTranslationService, useValue: {
        getTranslation$: (value: string) => of(value),
        getTranslationWithReplacements$: (phrase: string, replacements: Record<string, string>) =>
          of(phrase.replace('%FIELDLABEL%', replacements.FIELDLABEL))
      } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(JudicialHost);
  if (options.nested) {
    const nestedParent = new FormGroup({});
    fixture.componentInstance.form = new FormGroup<Record<string, AbstractControl>>({ Parent: nestedParent });
    fixture.componentInstance.parent = nestedParent;
  }
  if (options.optional) fixture.componentInstance.field.display_context = 'OPTIONAL';
  if (options.saved) fixture.componentInstance.field.value = {
    idamId: options.saved.idamId, personalCode: options.saved.personalCode
  };
  render(fixture);
  const writer = () => fixture.debugElement.query(By.directive(WriteJudicialUserFieldComponent))?.componentInstance as WriteJudicialUserFieldComponent;
  const input = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input')!;
  const payload = () => {
    const host = fixture.componentInstance;
    const data = structuredClone(host.form.getRawValue());
    const serializer = new FormValueService(new FieldTypeSanitiser());
    serializer.clearNonCaseFields(data, [host.field, Object.assign(new CaseField(), { id: 'safe' })]);
    return serializer.sanitise(data) as Record<string, unknown>;
  };
  const type = (text: string) => {
    input().focus();
    input().value = text;
    input().dispatchEvent(new Event('input', { bubbles: true }));
    render(fixture);
  };
  const request = async (text: string) => {
    const count = searches.length;
    type(text);
    await vi.waitFor(() => expect(searches).toHaveLength(count + 1), { timeout: 3000 });
    return searches[count];
  };
  const select = async (person: JudicialUserModel) => {
    const option = () => Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find(item => item.textContent?.includes(person.fullName));
    await vi.waitFor(() => { render(fixture); expect(option()).toBeDefined(); });
    option()!.click();
    render(fixture);
    await fixture.whenStable();
  };
  return { fixture, writer, input, payload, type, request, select, selected, caseView, hydration, hydrationRequests, jurisdiction, reference, searches };
}

describe('Judicial writer real control lifecycle', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('removes nested autocomplete helpers while retaining declared case fields with similar names', () => {
    const declaredSuffixField = Object.assign(new CaseField(), {
      id: 'Notes_judicialUserControl', field_type: { id: 'Text', type: 'Text' }
    });
    const nestedField = Object.assign(new CaseField(), {
      id: 'Parent', field_type: { id: 'Complex', type: 'Complex', complex_fields: [judicialField(), declaredSuffixField] }
    });
    const collectionField = Object.assign(new CaseField(), {
      id: 'Rows', field_type: {
        id: 'Collection', type: 'Collection',
        collection_field_type: { id: 'Complex', type: 'Complex', complex_fields: [judicialField()] }
      }
    });
    const opaqueField = Object.assign(new CaseField(), {
      id: 'Opaque', field_type: { id: 'Custom', type: 'Custom' }
    });
    const incompleteComplexField = Object.assign(new CaseField(), {
      id: 'Incomplete', field_type: { id: 'Complex', type: 'Complex', complex_fields: [] }
    });
    const data = {
      Parent: {
        Judge: { idamId: null as string | null, personalCode: null as string | null },
        Judge_judicialUserControl: 'unselected query',
        Notes_judicialUserControl: 'declared case value'
      },
      Rows: [{ id: 'row-1', value: {
        Judge: { idamId: null as string | null, personalCode: null as string | null }, Judge_judicialUserControl: 'unselected query'
      } }, { id: 'malformed-row', value: 'retain unknown collection value' }],
      Opaque: { arbitrary: { custom: 'preserve' } },
      Incomplete: { unknownShape: 'preserve incomplete schema data' },
      undeclared: 'remove'
    };

    new FormValueService(new FieldTypeSanitiser()).clearNonCaseFields(data, [
      nestedField, collectionField, opaqueField, incompleteComplexField
    ]);

    expect(data).toEqual({
      Parent: {
        Judge: { idamId: null as string | null, personalCode: null as string | null },
        Notes_judicialUserControl: 'declared case value'
      },
      Rows: [
        { id: 'row-1', value: { Judge: { idamId: null as string | null, personalCode: null as string | null } } },
        { id: 'malformed-row', value: 'retain unknown collection value' }
      ],
      Opaque: { arbitrary: { custom: 'preserve' } },
      Incomplete: { unknownShape: 'preserve incomplete schema data' }
    });
  });

  for (const optional of [false, true]) it(`registers ${optional ? 'optional' : 'mandatory'} auxiliary validation without changing case keys or a safe sibling`, async () => {
    const h = await mount({ optional });
    const host = h.fixture.componentInstance;
    const control = host.form.controls.Judge_judicialUserControl;
    expect(control).toBe(h.writer().judicialUserControl);
    expect(Reflect.get(control, 'caseField')).toBe(host.field);
    expect(Reflect.get(control, 'component')).toBe(h.writer());
    expect(control.hasError('required')).toBe(!optional);
    expect(h.writer().complexGroup.get('idamId')!.validator).toBeNull();
    expect(h.writer().complexGroup.get('personalCode')!.validator).toBeNull();
    if (!optional) {
      host.field.label = 'Judicial User';
      h.writer().errors = { required: true };
      render(h.fixture);
      expect((h.fixture.nativeElement as HTMLElement).querySelector('.error-message')?.textContent)
        .toContain('Judicial User is required');
    }
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });
  });

  it('uses the base case type and service-name fallback before selecting actual identity data', async () => {
    const h = await mount({ caseTypeFailure: true });
    h.type('Ad');
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(h.searches).toHaveLength(0);
    const search = await h.request('Ada');
    expect(h.reference.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('CaseType');
    expect(h.reference.getHmctsServiceDetailsByServiceName).toHaveBeenCalledWith('JUR');
    expect(search.service).toBe('FALLBACK-JUR');
    const ada = user('Ada');
    search.response.next([ada]);
    render(h.fixture);
    await h.select(ada);
    expect(h.input().value).toBe('Ada (ada@example.test)');
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: ada.idamId, personalCode: ada.personalCode } });
  });

  it.each([
    ['empty service details', { caseTypeEmpty: true }],
    ['null service details', { caseTypeNull: true }]
  ] as const)('uses the service-name fallback when the primary lookup returns %s', async (_description, options) => {
    const h = await mount(options);
    const search = await h.request('Ada');

    expect(h.reference.getHmctsServiceDetailsByServiceName).toHaveBeenCalledWith('JUR');
    expect(search.service).toBe('FALLBACK-JUR');
  });

  it('keeps autocomplete alive when both service lookups fail and a later lookup recovers', async () => {
    const h = await mount({ caseTypeFailure: true, serviceNameFailure: true });
    h.type('Ada');
    await vi.waitFor(() => expect(h.writer().invalidSearchTerm).toBe(true), { timeout: 3000 });
    expect(h.searches).toHaveLength(0);

    vi.mocked(h.reference.getHmctsServiceDetailsByCaseType)
      .mockReturnValueOnce(of([{ service_code: 'RECOVERED-SERVICE' }]));
    const recovered = await h.request('Bobby');
    expect(recovered.service).toBe('RECOVERED-SERVICE');
    const bobby = user('Bobby');
    recovered.response.next([bobby]);
    render(h.fixture);
    await h.select(bobby);

    expect(h.writer().invalidSearchTerm).toBe(false);
    expect(h.payload().Judge).toEqual({ idamId: bobby.idamId, personalCode: bobby.personalCode });
  });

  it('reports a search failure without terminating the later successful autocomplete search', async () => {
    const h = await mount();
    const input = page.getByRole('combobox', { name: 'Judicial person', exact: true });

    const unmatched = await h.request('Nobody');
    expect(unmatched.term).toBe('Nobody');
    unmatched.response.next([]);
    render(h.fixture);
    await expect.element(page.getByRole('option', { name: 'No results found', exact: true })).toBeVisible();
    await expect.element(input).toHaveValue('Nobody');
    await userEvent.keyboard('[Tab]');
    await expect.element(page.getByRole('button', { name: 'Next case field', exact: true })).toHaveFocus();
    await expect.element(input).toHaveValue('');
    expect(h.writer().judicialUserControl.hasError('required')).toBe(true);
    expect(h.fixture.componentInstance.form.invalid).toBe(true);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });

    const failed = await h.request('failure');
    expect(failed.term).toBe('failure');
    failed.response.error(new Error('Synthetic search unavailable'));
    render(h.fixture);
    expect(h.writer().invalidSearchTerm).toBe(true);
    expect(h.writer().noResults).toBe(false);
    const errorOption = page.getByRole('option', { name: 'Invalid search term', exact: true });
    await expect.element(errorOption).toBeVisible();
    await expect.element(errorOption).toHaveAttribute('aria-disabled', 'true');

    const next = await h.request('Bobby');
    expect(next.term).toBe('Bobby');
    const bobby = user('Bobby');
    next.response.next([bobby]);
    render(h.fixture);
    await page.getByRole('option', { name: 'Bobby (bobby@example.test)', exact: true }).click();
    render(h.fixture);
    await expect.element(input).toHaveValue('Bobby (bobby@example.test)');
    expect(h.writer().invalidSearchTerm).toBe(false);
    expect(h.writer().judicialUserControl.valid).toBe(true);
    expect(h.fixture.componentInstance.form.valid).toBe(true);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: bobby.idamId, personalCode: bobby.personalCode } });
  });

  it('clears unselected judicial text even when a named option is visible', async () => {
    const h = await mount();
    const input = page.getByRole('combobox', { name: 'Judicial person', exact: true });
    const ada = user('Ada');
    (await h.request('Ada')).response.next([ada]);
    render(h.fixture);

    await expect.element(page.getByRole('option', { name: 'Ada (ada@example.test)' })).toBeVisible();
    await expect.element(input).toHaveValue('Ada');
    await userEvent.keyboard('[Tab]');
    await expect.element(page.getByRole('button', { name: 'Next case field', exact: true })).toHaveFocus();

    await expect.element(input).toHaveValue('');
    expect(h.writer().judicialUserControl.value).toBeNull();
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });

    const bobby = user('Bobby');
    (await h.request('Bobby')).response.next([bobby]);
    render(h.fixture);
    await page.getByRole('option', { name: 'Bobby (bobby@example.test)', exact: true }).click();
    render(h.fixture);
    await expect.element(input).toHaveValue('Bobby (bobby@example.test)');
    expect(h.payload().Judge).toEqual({ idamId: bobby.idamId, personalCode: bobby.personalCode });

    const replacement = await h.request('Ada');
    expect(replacement.term).toBe('Ada');
    replacement.response.next([ada]);
    render(h.fixture);
    await expect.element(page.getByRole('option', { name: 'Ada (ada@example.test)', exact: true })).toBeVisible();
    await expect.element(input).toHaveValue('Ada');
    expect(h.fixture.componentInstance.form.invalid).toBe(true);

    await userEvent.keyboard('[Tab]');
    await expect.element(page.getByRole('button', { name: 'Next case field', exact: true })).toHaveFocus();
    await expect.element(input).toHaveAttribute('aria-expanded', 'false');
    await expect.element(input).toHaveValue('');
    expect(h.writer().judicialUserControl.hasError('required')).toBe(true);
    expect(h.fixture.componentInstance.field.value).toBeNull();
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });
  });

  it('replaces both serialized identities when a second real autocomplete option is selected', async () => {
    const saved = user('Saved');
    const h = await mount({ saved });
    expect(h.hydration.observed).toBe(true);
    const ada = user('Ada');
    const firstSearch = await h.request('Ada');
    expect(h.hydration.observed).toBe(false);
    firstSearch.response.next([ada]);
    render(h.fixture);
    await h.select(ada);
    const bobby = user('Bobby');
    (await h.request('Bobby')).response.next([bobby]);
    render(h.fixture);
    await h.select(bobby);
    h.hydration.next([saved]);
    render(h.fixture);
    await expect.element(page.getByRole('combobox', { name: 'Judicial person', exact: true }))
      .toHaveValue('Bobby (bobby@example.test)');
    expect(h.hydration.observed).toBe(false);
    expect(h.writer().judicialUserControl.value).toEqual(bobby);
    expect(h.fixture.componentInstance.field.value).toEqual({ idamId: bobby.idamId, personalCode: bobby.personalCode });
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: bobby.idamId, personalCode: bobby.personalCode } });
  });

  it('clears a selected identity when later text is not selected from the autocomplete', async () => {
    const h = await mount();
    const ada = user('Ada');
    (await h.request('Ada')).response.next([ada]);
    render(h.fixture);
    await h.select(ada);
    expect(h.payload().Judge).toEqual({ idamId: ada.idamId, personalCode: ada.personalCode });

    const unmatched = await h.request('Unmatched replacement');
    unmatched.response.next([]);
    render(h.fixture);
    expect(h.writer().judicialUserSelected).toBe(false);
    expect(h.writer().judicialUserControl.hasError('required')).toBe(true);
    h.writer().onAutocompleteClosed();
    render(h.fixture);

    expect(h.writer().judicialUserSelected).toBe(false);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });
  });

  it('defers clearing unmatched JudicialUser text while the autocomplete panel is open', async () => {
    const h = await mount();
    h.type('Nobody');
    const control = h.writer().judicialUserControl;
    const setValue = vi.spyOn(control, 'setValue');
    Object.defineProperty(h.writer().autocompleteTrigger, 'panelOpen', { configurable: true, value: true });

    h.writer().onBlur({ relatedTarget: null });
    render(h.fixture);
    expect(setValue).not.toHaveBeenCalledWith(null);
    expect(control.value).toBe('Nobody');
    expect(h.input().value).toBe('Nobody');

    h.writer().onAutocompleteClosed();
    render(h.fixture);
    expect(setValue).toHaveBeenCalledWith(null);
    expect(control.value).toBeNull();
  });

  it('reports unselected nested JudicialUser text through its containing Complex form group', async () => {
    const h = await mount({ optional: true, nested: true });
    const child = h.fixture.componentInstance.field;
    const parent = Object.assign(new CaseField(), {
      id: 'Parent', label: 'Parent', display_context: 'OPTIONAL',
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [child] }
    });
    const page = Object.assign(new WizardPage(), { case_fields: [parent] });
    const validation = new PageValidationService({
      isReadOnly: () => false, isOptional: () => true, isMandatory: () => false
    } as unknown as ConstructorParameters<typeof PageValidationService>[0]);
    vi.spyOn(validation, 'isHidden').mockReturnValue(false);

    h.writer().judicialUserControl.setValue('Unmatched search text');

    expect(validation.getInvalidFields(page, new FormGroup({ data: h.fixture.componentInstance.form })).map(field => field.id))
      .toEqual(['Parent']);
    expect(h.fixture.componentInstance.parent!.get('Judge_judicialUserControl')?.invalid).toBe(true);
    expect(h.fixture.componentInstance.form.get('Judge_judicialUserControl')).toBeNull();
    const nestedPayload = structuredClone(h.fixture.componentInstance.form.getRawValue());
    new FormValueService(new FieldTypeSanitiser()).clearNonCaseFields(nestedPayload, [parent]);
    expect(nestedPayload).toEqual({ Parent: { Judge: { idamId: null, personalCode: null } } });
  });

  it('hydrates a saved personal code only once and displays its real name without replacing host identity data', async () => {
    const ada = user('Ada');
    const h = await mount({ saved: ada });
    expect(h.hydrationRequests).toEqual([[ada.personalCode]]);
    expect(h.hydration.observed).toBe(true);
    h.hydration.next([ada]);
    render(h.fixture);
    await h.fixture.whenStable();
    expect(h.hydration.observed).toBe(false);
    expect(h.input().value).toBe('Ada (ada@example.test)');
    h.input().focus();
    h.input().blur();
    render(h.fixture);
    h.writer().onAutocompleteClosed();
    render(h.fixture);
    expect(h.input().value).toBe('Ada (ada@example.test)');
    expect(h.fixture.componentInstance.field.value).toEqual({ idamId: ada.idamId, personalCode: ada.personalCode });
    h.hydration.next([user('Ignored')]);
    render(h.fixture);
    expect(h.writer().judicialUserControl.value).toEqual(ada);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: ada.idamId, personalCode: ada.personalCode } });
  });

  it('skips saved-user hydration when the persisted personal code is null', async () => {
    const load = vi.spyOn(WriteJudicialUserFieldComponent.prototype, 'loadJudicialUser');
    const saved: NonNullable<Options['saved']> = { idamId: 'id-without-personal-code', personalCode: null };
    const h = await mount({ saved });
    await h.fixture.whenStable();

    expect(load).not.toHaveBeenCalled();
    expect(h.jurisdiction.searchJudicialUsersByPersonalCodes).not.toHaveBeenCalled();
    expect(h.hydration.observed).toBe(false);
    expect(h.input().value).toBe('');
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: saved });
  });

  it('ignores a direct load with a null personal code and keeps the empty control', async () => {
    const h = await mount();
    h.writer().judicialUserControl.setValue(null);
    h.writer().loadJudicialUser(null);
    render(h.fixture);
    await h.fixture.whenStable();

    expect(h.jurisdiction.searchJudicialUsersByPersonalCodes).not.toHaveBeenCalled();
    expect(h.writer().judicialUserControl.value).toBeNull();
    expect(h.input().value).toBe('');
  });

  it('displays only available name and email values in the selected input', async () => {
    const h = await mount();

    for (const { person, display } of incompleteJudicialLabels) {
      expect(h.writer().displayJudicialUser(person)).toBe(display);
      h.writer().judicialUserControl.setValue(person, { emitEvent: false });
      render(h.fixture);
      await h.fixture.whenStable();
      expect(h.input().value).toBe(display);
    }
  });

  it('returns undefined when direct display formatting receives a null judicial user', async () => {
    const h = await mount();
    expect(h.writer().displayJudicialUser(null as unknown as JudicialUserModel)).toBeUndefined();
  });

  it('renders actual autocomplete options without placeholders for missing names or emails', async () => {
    const h = await mount();
    const options = page.getByRole('listbox').getByRole('option');

    for (const { person, display } of incompleteJudicialLabels) {
      const search = await h.request(person.personalCode);
      expect(search.term).toBe(person.personalCode);
      search.response.next([person]);
      await vi.waitFor(() => {
        render(h.fixture);
        const renderedOptions = options.elements();
        expect(renderedOptions).toHaveLength(1);
        // Toolkit preserves one projected space on either side of the label.
        expect(renderedOptions[0].textContent).toBe(` ${display} `);
      });
    }
  });

  it('clears a hydrated identity after unmatched replacement text loses focus', async () => {
    const ada = user('Ada');
    const h = await mount({ saved: ada });
    h.hydration.next([ada]);
    render(h.fixture);
    await h.fixture.whenStable();
    expect(h.payload().Judge).toEqual({ idamId: ada.idamId, personalCode: ada.personalCode });

    (await h.request('Unmatched replacement')).response.next([]);
    render(h.fixture);
    h.input().focus();
    h.input().blur();
    h.writer().onAutocompleteClosed();
    render(h.fixture);

    await h.fixture.whenStable();
    expect(h.input().value).toBe('');
    expect(h.writer().judicialUserControl.hasError('required')).toBe(true);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });
  });

  it('clears the raw field and both identity controls when a hydrated judicial user is manually deleted', async () => {
    const ada = user('Ada');
    const h = await mount({ saved: ada });
    h.hydration.next([ada]);
    render(h.fixture);
    await h.fixture.whenStable();
    expect(h.fixture.componentInstance.field.value).toEqual({ idamId: ada.idamId, personalCode: ada.personalCode });
    expect(h.input().value).toBe('Ada (ada@example.test)');

    h.type('');
    expect(h.input().value).toBe('');
    expect(h.fixture.componentInstance.field.value).toEqual({ idamId: ada.idamId, personalCode: ada.personalCode });
    h.input().blur();
    render(h.fixture);
    await h.fixture.whenStable();

    expect(h.fixture.componentInstance.field.value).toBeNull();
    expect(h.writer().complexGroup.get('idamId')?.value).toBeNull();
    expect(h.writer().complexGroup.get('personalCode')?.value).toBeNull();
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: null, personalCode: null } });
  });

  it('uses case-view identity ahead of filter identity and releases both notifier subscriptions on removal', async () => {
    const h = await mount({ notifiedCaseType: 'ViewedCase-test' });
    h.reference.getHmctsServiceDetailsByServiceName.mockClear();
    const request = await h.request('Ada');
    expect(h.reference.getHmctsServiceDetailsByCaseType).toHaveBeenCalledWith('ViewedCase');
    expect(h.reference.getHmctsServiceDetailsByServiceName).not.toHaveBeenCalled();
    expect(request.service).toBe('CASE-SERVICE');
    const old = h.writer();
    h.fixture.componentRef.setInput('visible', false);
    render(h.fixture);
    expect(h.selected.observed).toBe(false);
    expect(h.caseView.observed).toBe(false);
    expect(request.released).toBe(true);
    h.selected.next({ id: 'Changed', currentCaseType: { id: 'ChangedCase' } });
    expect(old.caseType).toBe('ViewedCase');
    expect(h.fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('cancels an older valid search and keeps only the newer actual options selectable', async () => {
    const h = await mount();
    const first = await h.request('Ada');
    const second = await h.request('Bobby');
    expect(first.released).toBe(true);
    const bobby = user('Bobby');
    second.response.next([bobby]);
    first.response.next([user('Stale Ada')]);
    render(h.fixture);
    expect(document.body.textContent).not.toContain('Stale Ada');
    await h.select(bobby);
    expect(h.payload()).toEqual({ safe: 'Cadw’r testun', Judge: { idamId: bobby.idamId, personalCode: bobby.personalCode } });
  });

  it('replaces the auxiliary control on remount and ignores changes to the removed control', async () => {
    const h = await mount();
    const old = h.writer().judicialUserControl;
    h.fixture.componentRef.setInput('visible', false);
    render(h.fixture);
    h.fixture.componentRef.setInput('visible', true);
    render(h.fixture);
    expect(h.writer().judicialUserControl).not.toBe(old);
    expect(h.fixture.componentInstance.form.controls.Judge_judicialUserControl).toBe(h.writer().judicialUserControl);
    old.setValue('Detached old search');
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(h.searches).toHaveLength(0);
    expect(h.writer().judicialUserControl.value).toBeNull();
    expect(h.fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });
});
