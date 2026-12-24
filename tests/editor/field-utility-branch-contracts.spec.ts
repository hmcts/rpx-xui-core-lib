import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService, IsReadOnlyAndNotCollectionPipe, IsReadOnlyPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { FieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/fields-filter.pipe';

export const registered = true;

function field(id: string, type: string, value: unknown = null, extra: Record<string, unknown> = {}): CaseField {
  return Object.assign(new CaseField(), {
    id, label: '', value,
    field_type: Object.assign(new FieldType(), { id: type, type, complex_fields: [] }),
    ...extra,
  });
}

@Component({
  selector: 'read-label-test-host',
  standalone: false,
  template: '<ccd-field-read-label [caseField]="caseField" [withLabel]="withLabel"><span>Field value</span></ccd-field-read-label>'
})
class ReadLabelTestHost {
  caseField = field('name', 'Text', 'Ada', { label: 'Person name', metadata: true });
  withLabel = true;
}

async function renderLabels(inputs: Array<{ caseField: CaseField; withLabel: boolean }>) {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    declarations: [ReadLabelTestHost],
    providers: [{
      provide: RpxTranslationService,
      useValue: { getTranslation$: (value: string) => of(value) }
    }]
  }).compileComponents();
  const fixtures = inputs.map(({ caseField, withLabel }) => {
    const fixture = TestBed.createComponent(ReadLabelTestHost);
    fixture.componentInstance.caseField = caseField;
    fixture.componentInstance.withLabel = withLabel;
    fixture.detectChanges();
    return fixture;
  });
  await Promise.all(fixtures.map(fixture => fixture.whenStable()));
  fixtures.forEach(fixture => fixture.detectChanges());
  return fixtures;
}

describe('Editor field utility branch contracts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('returns false for read-only checks when field metadata or field type is missing', () => {
    const isReadOnly = vi.fn(() => true);
    const pipe = new IsReadOnlyAndNotCollectionPipe({ isReadOnly } as never);

    expect(pipe.transform(null as unknown as CaseField)).toBe(false);
    expect(pipe.transform({} as CaseField)).toBe(false);
    expect(pipe.transform({ field_type: {} } as CaseField)).toBe(false);
    expect(isReadOnly).not.toHaveBeenCalled();
  });

  it('excludes collections and applies case-field policy to other valid field types', () => {
    const isReadOnly = vi.fn((item: CaseField) => item.display_context === 'READONLY');
    const pipe = new IsReadOnlyAndNotCollectionPipe({ isReadOnly } as never);

    expect(pipe.transform(field('rows', 'Collection', null, { display_context: 'READONLY' }))).toBe(false);
    expect(pipe.transform(field('fixed', 'Text', null, { display_context: 'READONLY' }))).toBe(true);
    expect(pipe.transform(field('answer', 'Text', null, { display_context: 'OPTIONAL' }))).toBe(false);
    expect(isReadOnly).toHaveBeenCalledTimes(2);
  });

  it('returns no fields for an invalid parent or absent child metadata', () => {
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(null as unknown as CaseField)).toEqual([]);
    expect(pipe.transform(undefined as unknown as CaseField)).toEqual([]);
    expect(pipe.transform({} as CaseField)).toEqual([]);
    expect(pipe.transform(field('parent', 'Complex', {}, { field_type: { id: 'Complex', type: 'Complex', complex_fields: null } }))).toEqual([]);
  });

  it('filters out a Complex field when its child metadata is explicitly empty', () => {
    const parent = field('applicant', 'Complex', { person: { name: 'Ada' } });
    parent.field_type.complex_fields = [];

    expect(new FieldsFilterPipe().transform(parent)).toEqual([]);
  });

  it('filters hidden conditional fields and retains visible and unconditional values', () => {
    const shown = Object.assign(field('shown', 'Text'), { show_condition: 'root.allowed="yes"' });
    const hidden = Object.assign(field('hidden', 'Text'), { show_condition: 'root.allowed="no"' });
    const ordinary = field('ordinary', 'Text');
    const parent = field('root', 'Complex', { allowed: 'yes', shown: 'visible', hidden: 'secret', ordinary: 'plain' });
    parent.field_type.complex_fields = [shown, hidden, ordinary];

    const result = new FieldsFilterPipe().transform(parent, false, undefined, true);

    expect(result.map(item => [item.id, item.value])).toEqual([['shown', 'visible'], ['ordinary', 'plain']]);
    expect(hidden.value).toBeNull();
  });

  it('keeps requested empty fields and populated labels while filtering empty unlabeled fields', () => {
    const empty = field('empty', 'Text', '');
    const label = field('heading', 'Label', null, { label: 'Summary' });
    const emptyLabel = field('empty-heading', 'Label', null, { label: '' });
    const parent = field('parent', 'Complex', {});
    parent.field_type.complex_fields = [empty, label, emptyLabel];
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(parent).map(item => item.id)).toEqual(['heading']);
    expect(pipe.transform(parent, true).map(item => item.id)).toEqual(['empty', 'heading', 'empty-heading']);
    expect(empty.value).toBe('');
  });

  it('copies only a valid parent display context to fields without one', () => {
    const child = field('answer', 'Text', 'ready');
    const parent = field('parent', 'Complex', { answer: 'ready' }, { display_context: 'OPTIONAL' });
    parent.field_type.complex_fields = [child];

    expect(new FieldsFilterPipe().transform(parent)[0].display_context).toBe('OPTIONAL');

    parent.display_context = 'UNKNOWN';
    expect(new FieldsFilterPipe().transform(parent)[0].display_context).toBeUndefined();
  });

  it('drops a complex field when all descendants are empty and retains it when a child has a value', () => {
    const nestedValue = field('name', 'Text');
    const nested = field('person', 'Complex');
    nested.field_type.complex_fields = [nestedValue];
    const parent = field('parent', 'Complex', { person: { name: '' } });
    parent.field_type.complex_fields = [nested];
    const pipe = new FieldsFilterPipe();

    expect(pipe.transform(parent)).toEqual([]);
    parent.value = { person: { name: 'Ada' } };
    expect(pipe.transform(parent).map(item => item.id)).toEqual(['person']);
  });

  it('renders a field label when enabled and hides it when disabled', async () => {
    const caseField = field('name', 'Text', 'Ada', { label: 'Person name', metadata: true });
    const [visibleFixture, hiddenFixture] = await renderLabels([
      { caseField, withLabel: true },
      { caseField, withLabel: false }
    ]);
    expect(visibleFixture.nativeElement.querySelector('.case-field__label')?.textContent.trim()).toBe('Person name');
    expect(visibleFixture.nativeElement.textContent).toContain('Field value');

    expect(hiddenFixture.nativeElement.querySelector('.case-field__label')).toBeNull();
    expect(hiddenFixture.nativeElement.textContent).toContain('Field value');
  });

  it('suppresses a requested label for Label fields', async () => {
    const [fixture] = await renderLabels([{ caseField: field('heading', 'Label', null, { label: 'Summary', metadata: true }), withLabel: true }]);
    expect(fixture.nativeElement.querySelector('.case-field__label')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Field value');
  });

  it('renders the field label for CaseLink fields', async () => {
    const caseLink = field('related', 'Complex', { CaseReference: '1234567890123456' }, { label: 'Related case', metadata: true });
    caseLink.field_type.id = 'CaseLink';
    caseLink.field_type.complex_fields = [field('CaseReference', 'Text', null, { metadata: true })];
    const [fixture] = await renderLabels([{ caseField: caseLink, withLabel: true }]);
    expect(fixture.nativeElement.querySelector('.case-field__label')?.textContent.trim()).toBe('Related case');
    expect(fixture.nativeElement.textContent).toContain('Field value');
  });

  it('uses the real read-only service to classify OPTIONAL fields', () => {
    const service = new CaseFieldService();
    const optional = field('name', 'Text', 'Ada', { display_context: 'OPTIONAL' });
    expect(new IsReadOnlyPipe(service).transform(optional)).toBe(false);
    expect(new IsReadOnlyAndNotCollectionPipe(service).transform(optional)).toBe(false);
  });

  it('rejects unknown and MANDATORY contexts in the combined read-only pipe', () => {
    const pipe = new IsReadOnlyAndNotCollectionPipe(new CaseFieldService());
    expect(pipe.transform(field('unknown', 'Text', null, { display_context: 'UNKNOWN' }))).toBe(false);
    expect(pipe.transform(field('mandatory', 'Text', null, { display_context: 'MANDATORY' }))).toBe(false);
  });
});
