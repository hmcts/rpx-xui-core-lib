import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { provideRouter } from '@angular/router';
import { NgxEditorModule } from 'ngx-editor';
import { DateInputModule } from '@hmcts/rpx-xui-core-lib/case/editor-date';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  AddressModel, AddressesService, CaseFieldService, FieldWriteComponent, FocusElementModule,
  FormValidatorsService, LabelSubstitutorModule, MoneyGbpInputComponent, PaletteService, PaletteUtilsModule,
  Profile, ProfileNotifier, RemoveDialogComponent, WriteAddressFieldComponent, WriteCollectionFieldComponent,
  WriteComplexFieldComponent, WriteDateContainerFieldComponent, WriteDateFieldComponent,
  WriteDynamicListFieldComponent, WriteDynamicRadioListFieldComponent, WriteEmailFieldComponent,
  WriteMoneyGbpFieldComponent, WriteMultiSelectListFieldComponent, WriteRichTextAreaFieldComponent, WriteTextFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, FieldTypeSanitiser, FormValueService, PALETTE_REGISTRY,
  provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {} from '@vitest/browser/matchers';
import { BehaviorSubject, of } from 'rxjs';

export const registered = true;
const fixtures: ComponentFixture<CollectionHost>[] = [];
const choices = () => [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }];

function child(id: string, type = 'Text'): CaseField {
  return Object.assign(new CaseField(), {
    id, label: id, display_context: 'OPTIONAL', field_type: { id: type, type }
  });
}

function collection(): CaseField {
  const selection = child('choice', 'DynamicList');
  selection.list_items = choices();
  return Object.assign(new CaseField(), {
    id: 'items', label: 'Item', display_context: 'OPTIONAL',
    display_context_parameter: 'COLLECTION(allowInsert,allowDelete)',
    acls: [{ role: 'editor', create: true, read: true, update: true, delete: true }],
    field_type: { id: 'Collection', type: 'Collection', collection_field_type: {
      id: 'Item', type: 'Complex', complex_fields: [child('name'), selection]
    } },
    value: [
      { id: 'saved-a', value: { name: 'First', choice: 'a' } },
      { id: 'saved-b', value: { name: 'Second', choice: 'b' } },
      { id: 'saved-c', value: { name: 'Trydydd', choice: 'a' } }
    ]
  });
}

@Component({ standalone: false, template: `
  <ccd-field-write *ngIf="visible" [caseField]="field" [formGroup]="form"
    [caseFields]="[field]" [isExpanded]="expanded" [idPrefix]="prefix" />
` })
class CollectionHost {
  @Input() visible = true;
  expanded = false;
  prefix = 'edit_';
  field = collection();
  form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Cadw’r testun') });
}

async function mount(configure: (host: CollectionHost) => void = () => {}) {
  const notifier = new ProfileNotifier();
  notifier.announceProfile(Object.assign(new Profile(), { user: { idam: { roles: ['editor'] } } }));
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, MatDialogModule, NgxEditorModule, FieldReadModule,
      PaletteUtilsModule, LabelSubstitutorModule, FocusElementModule, RpxTranslationPipeModule, DateInputModule],
    declarations: [CollectionHost, FieldWriteComponent, WriteCollectionFieldComponent,
      WriteComplexFieldComponent, WriteTextFieldComponent, WriteDynamicListFieldComponent, WriteDynamicRadioListFieldComponent,
      WriteAddressFieldComponent, WriteEmailFieldComponent, WriteMoneyGbpFieldComponent,
      WriteMultiSelectListFieldComponent, MoneyGbpInputComponent,
      WriteDateContainerFieldComponent, WriteDateFieldComponent, WriteRichTextAreaFieldComponent, RemoveDialogComponent],
    providers: [provideRouter([]), provideNoopAnimations(), provideCoreMarkdown(),
      FormValidatorsService, CaseFieldService, PaletteService,
      { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: ProfileNotifier, useValue: notifier },
      { provide: AddressesService, useValue: {
        getMandatoryError: () => of(false), getAddressesForPostcode: () => of([])
      } },
      { provide: RpxTranslationService, useValue: {
        language$: new BehaviorSubject('en'), language: 'en', getTranslation$: (value: string) => of(value)
      } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(CollectionHost);
  fixtures.push(fixture);
  configure(fixture.componentInstance);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  const writer = fixture.debugElement.query(By.directive(WriteCollectionFieldComponent))
    .componentInstance as WriteCollectionFieldComponent;
  return { fixture, writer, notifier };
}

function root(fixture: ComponentFixture<CollectionHost>): HTMLElement { return fixture.nativeElement; }
function rows(fixture: ComponentFixture<CollectionHost>): HTMLElement[] {
  return Array.from(root(fixture).querySelectorAll<HTMLElement>('.collection-indicator > .form-group > .form-group'));
}
function input(row: HTMLElement): HTMLInputElement { return row.querySelector<HTMLInputElement>('input.form-control')!; }
function type(element: HTMLInputElement, value: string): void {
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}
async function render(fixture: ComponentFixture<CollectionHost>): Promise<void> {
  const markViews = () => {
    fixture.changeDetectorRef.markForCheck();
    for (const component of [FieldWriteComponent, WriteCollectionFieldComponent, WriteTextFieldComponent]) {
      for (const child of fixture.debugElement.queryAll(By.directive(component))) {
        child.injector.get(ChangeDetectorRef).markForCheck();
      }
    }
  };
  markViews();
  fixture.detectChanges();
  await fixture.whenStable();
  markViews();
  fixture.detectChanges();
}
async function assertTextLabels(fixture: ComponentFixture<CollectionHost>): Promise<void> {
  for (const [index, row] of rows(fixture).entries()) {
    const label = row.querySelector<HTMLLabelElement>('.collection-title label')!;
    const element = input(row);
    expect(label.htmlFor).toBe(element.id);
    await expect.element(element).toHaveAccessibleName(index ? `Item ${index + 1}` : 'Item');
    label.click();
    await render(fixture);
    expect(document.activeElement).toBe(element);
  }
}
function serialise(host: CollectionHost): Record<string, unknown> {
  const service = new FormValueService(new FieldTypeSanitiser());
  const payload = { data: service.sanitise(structuredClone(host.form.getRawValue())) };
  service.sanitiseDynamicLists([host.field], payload);
  return payload.data as Record<string, unknown>;
}
async function dialogAction(fixture: ComponentFixture<CollectionHost>, row: number, action: 'Cancel' | 'Remove'): Promise<void> {
  const opener = rows(fixture)[row].querySelector<HTMLButtonElement>('button[aria-label^="Remove"]')!;
  opener.focus();
  opener.click();
  await render(fixture);
  const overlay = TestBed.inject(OverlayContainer).getContainerElement();
  expect(overlay.querySelector('ccd-remove-dialog')).not.toBeNull();
  const button = overlay.querySelector<HTMLButtonElement>(`button[title="${action}"]`)!;
  button.focus();
  expect(document.activeElement).toBe(button);
  button.click();
  await render(fixture);
  expect(overlay.querySelector('ccd-remove-dialog')).toBeNull();
}

describe('Collection real child form contracts', () => {
  afterEach(() => {
    TestBed.inject(MatDialog, null)?.closeAll();
    for (const fixture of fixtures.splice(0)) { fixture.destroy(); fixture.nativeElement.remove(); }
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('normalizes a null initial collection value to an empty collection', async () => {
    const { fixture, writer } = await mount(host => { host.field.value = null as never; });

    expect(writer.caseField.value).toEqual([]);
    expect(rows(fixture)).toHaveLength(0);
  });

  it('hydrates real nested text and dynamic children into the owning form and exact serialized rows', async () => {
    const { fixture, writer } = await mount();
    const host = fixture.componentInstance;
    expect(writer.formArray).toBe(host.form.controls.items);
    expect(fixture.debugElement.queryAll(By.directive(WriteTextFieldComponent))).toHaveLength(3);
    expect(fixture.debugElement.queryAll(By.directive(WriteDynamicListFieldComponent))).toHaveLength(3);
    expect(rows(fixture).map(row => input(row).value)).toEqual(['First', 'Second', 'Trydydd']);
    const select = rows(fixture)[1].querySelector<HTMLSelectElement>('select')!;
    expect(select.selectedOptions[0].textContent).toBe('Beta');
    type(input(rows(fixture)[0]), 'Cyntaf wedi newid');
    await render(fixture);
    expect(serialise(host)).toEqual({ safe: 'Cadw’r testun', items: [
      { id: 'saved-a', value: { name: 'Cyntaf wedi newid', choice: { value: choices()[0], list_items: choices() } } },
      { id: 'saved-b', value: { name: 'Second', choice: { value: choices()[1], list_items: choices() } } },
      { id: 'saved-c', value: { name: 'Trydydd', choice: { value: choices()[0], list_items: choices() } } }
    ] });
    expect(host.field.value[0].value.name).toBe('First');
  });

  it('removes only the confirmed middle row while keeping surviving controls, DOM and payload values', async () => {
    const { fixture, writer } = await mount();
    const lastRow = rows(fixture)[2];
    const lastInput = input(lastRow);
    const lastControl = writer.formArray.at(2);
    const uid = writer.collItems[2].uid;
    type(lastInput, 'Cadw’r olaf');
    await dialogAction(fixture, 1, 'Remove');
    expect(writer.formArray.at(1)).toBe(lastControl);
    expect(writer.collItems[1].uid).toBe(uid);
    expect(rows(fixture)[1]).toBe(lastRow);
    expect(input(rows(fixture)[1])).toBe(lastInput);
    expect(lastInput.value).toBe('Cadw’r olaf');
    expect(rows(fixture)[1].querySelector('legend')!.textContent.trim()).toBe('Item 2');
    const payload = serialise(fixture.componentInstance);
    expect(payload.items).toEqual([
      { id: 'saved-a', value: { name: 'First', choice: { value: choices()[0], list_items: choices() } } },
      { id: 'saved-c', value: { name: 'Cadw’r olaf', choice: { value: choices()[0], list_items: choices() } } }
    ]);
    expect(payload.safe).toBe('Cadw’r testun');
    const ids = Array.from(root(fixture).querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names the real remove dialog from its question and uses viewport bounded layout', async () => {
    const { fixture, writer } = await mount();
    writer.openModal(1);
    await render(fixture);
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    await expect.element(dialog).toHaveAccessibleName('Are you sure you want to remove the item?');
    const config = TestBed.inject(MatDialog).openDialogs[0];
    expect(config.componentInstance).toBeInstanceOf(RemoveDialogComponent);
    const pane = dialog.closest<HTMLElement>('.cdk-overlay-pane')!;
    expect(pane.style.maxWidth).toBe('90vw');
    expect(pane.style.left).toBe('');
    expect(pane.style.top).toBe('');
  });

  it('keeps actual child edits and control identity when the real remove dialog is cancelled', async () => {
    const { fixture, writer } = await mount();
    const control = writer.formArray.at(0);
    const element = input(rows(fixture)[0]);
    type(element, 'Keep this edit');
    const before = serialise(fixture.componentInstance);
    await dialogAction(fixture, 0, 'Cancel');
    expect(writer.formArray.at(0)).toBe(control);
    expect(input(rows(fixture)[0])).toBe(element);
    expect(serialise(fixture.componentInstance)).toEqual(before);
    expect(document.activeElement).toBe(rows(fixture)[0].querySelector('button[aria-label^="Remove"]'));
  });

  it('adds a real child row, focuses its text input and serializes edits without changing persisted siblings', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const { fixture, writer } = await mount();
    const previous = writer.formArray.at(0);
    root(fixture).querySelector<HTMLButtonElement>('.write-collection-add-item__top')!.click();
    await render(fixture);
    const added = rows(fixture)[3];
    expect(document.activeElement).toBe(input(added));
    expect(scroll).toHaveBeenCalled();
    type(input(added), 'New row');
    await render(fixture);
    expect(writer.formArray.at(0)).toBe(previous);
    expect(serialise(fixture.componentInstance)).toMatchObject({ safe: 'Cadw’r testun', items: [
      { id: 'saved-a', value: { name: 'First' } }, { id: 'saved-b', value: { name: 'Second' } },
      { id: 'saved-c', value: { name: 'Trydydd' } }, { id: null, value: { name: 'New row' } }
    ] });
  });

  it('respects existing persisted-row delete affordances while keeping a new row removable', async () => {
    const { fixture } = await mount(host => {
      host.field.display_context_parameter = 'COLLECTION(allowInsert)';
      host.field.value.push({ value: { name: 'New', choice: 'a' } });
    });
    const buttons = rows(fixture).map(row => row.querySelector<HTMLButtonElement>('button[aria-label^="Remove"]')!);
    expect(buttons.map(button => button.disabled)).toEqual([true, true, true, false]);
    buttons[0].click();
    await render(fixture);
    expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
    expect((fixture.componentInstance.form.controls.items as FormArray).length).toBe(4);
  });

  it('releases only its profile subscription on removal and remounts with the current profile', async () => {
    const { fixture, writer, notifier } = await mount();
    const observed: Profile[] = [];
    const external = notifier.profile.subscribe(profile => observed.push(profile));
    try {
      const before = serialise(fixture.componentInstance);
      const original = writer.profileSubscription;
      fixture.componentRef.setInput('visible', false);
      await render(fixture);
      expect(original.closed).toBe(true);
      const next = Object.assign(new Profile(), { user: { idam: { roles: ['other'] } } });
      notifier.announceProfile(next);
      expect(observed.at(-1)).toBe(next);
      expect(external.closed).toBe(false);
      fixture.componentRef.setInput('visible', true);
      await render(fixture);
      const remounted = fixture.debugElement.query(By.directive(WriteCollectionFieldComponent))
        .componentInstance as WriteCollectionFieldComponent;
      expect(remounted).not.toBe(writer);
      expect(remounted.profile).toBe(next);
      expect(remounted.profileSubscription.closed).toBe(false);
      expect(remounted.collItems.every(item => item.caseField.display_context === 'READONLY')).toBe(true);
      // Explicit OPTIONAL child metadata is retained by FieldsFilterPipe, even under a READONLY complex row.
      expect(fixture.debugElement.queryAll(By.directive(WriteTextFieldComponent))).toHaveLength(3);
      expect(serialise(fixture.componentInstance)).toEqual(before);
      expect(serialise(fixture.componentInstance).safe).toBe('Cadw’r testun');
    } finally { external.unsubscribe(); }
  });

  it('keeps simple collection inputs uniquely labelled and bound to surviving payload rows after removal', async () => {
    const { fixture, writer } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'Text', type: 'Text' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: 'Cyntaf' }, { id: 'second', value: 'Ail' }, { id: 'third', value: 'Trydydd' }];
    });
    const inputs = rows(fixture).map(row => input(row));
    expect(inputs.map(element => element.value)).toEqual(['Cyntaf', 'Ail', 'Trydydd']);
    expect(new Set(inputs.map(element => element.id)).size).toBe(3);
    await assertTextLabels(fixture);
    for (const row of rows(fixture)) {
      expect(row.querySelector('ccd-write-text-field label')!.getAttribute('for')).toBe(input(row).id);
    }
    const retained = writer.formArray.at(1);
    type(inputs[1], 'Cadw’r ail');
    await dialogAction(fixture, 0, 'Remove');
    expect(writer.formArray.at(0)).toBe(retained);
    expect(input(rows(fixture)[0])).toBe(inputs[1]);
    expect(serialise(fixture.componentInstance)).toEqual({ safe: 'Cadw’r testun', items: [
      { id: 'second', value: 'Cadw’r ail' }, { id: 'third', value: 'Trydydd' }
    ] });
    const ids = Array.from(root(fixture).querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    await assertTextLabels(fixture);
    root(fixture).querySelector<HTMLButtonElement>('.write-collection-add-item__top')!.click();
    await render(fixture);
    const added = input(rows(fixture)[2]);
    expect(document.activeElement).toBe(added);
    type(added, 'New simple row');
    await render(fixture);
    expect(serialise(fixture.componentInstance)).toEqual({ safe: 'Cadw’r testun', items: [
      { id: 'second', value: 'Cadw’r ail' }, { id: 'third', value: 'Trydydd' }, { id: null, value: 'New simple row' }
    ] });
    for (const row of rows(fixture)) {
      expect(row.querySelector('ccd-write-text-field label')!.getAttribute('for')).toBe(input(row).id);
    }
    const finalIds = Array.from(root(fixture).querySelectorAll('[id]'), element => element.id);
    expect(new Set(finalIds).size).toBe(finalIds.length);
    await assertTextLabels(fixture);
  });

  it('associates non-Text simple collection headings with their rendered Email inputs', async () => {
    const { fixture } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'Email', type: 'Email' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: 'first@example.test' }, { id: 'second', value: 'second@example.test' }];
    });
    for (const [index, row] of rows(fixture).entries()) {
      const heading = row.querySelector<HTMLLabelElement>('.collection-title label')!;
      const email = row.querySelector<HTMLInputElement>('ccd-write-email-field input')!;
      expect(heading.htmlFor).toBe(email.id);
      expect(email.id).toBe(`edit_items_${index}_value`);
      heading.click();
      await render(fixture);
      expect(document.activeElement).toBe(email);
    }
  });

  it('associates the collection heading with the Money input rendered inside its CVA', async () => {
    const { fixture } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'MoneyGBP', type: 'MoneyGBP' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: '1234' }, { id: 'second', value: '5678' }];
    });
    for (const [index, row] of rows(fixture).entries()) {
      const heading = row.querySelector<HTMLLabelElement>('.collection-title label')!;
      const input = row.querySelector<HTMLInputElement>('ccd-money-gbp-input input')!;
      expect(input.id).toBe(`edit_items_${index}_value`);
      expect(heading.htmlFor).toBe(input.id);
      heading.click();
      await render(fixture);
      expect(document.activeElement).toBe(input);
    }
  });

  it('keeps compound collection choices named by the row legend and their own option labels', async () => {
    const { fixture } = await mount(host => {
      host.field.field_type.collection_field_type = {
        id: 'MultiSelectList', type: 'MultiSelectList', fixed_list_items: choices()
      } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: ['a'] }, { id: 'second', value: ['b'] }];
    });

    for (const [index, row] of rows(fixture).entries()) {
      const rowGroup = row.querySelector<HTMLElement>('fieldset.govuk-fieldset')!;
      const heading = row.querySelector('.collection-title label');
      const checkboxes = Array.from(row.querySelectorAll<HTMLInputElement>('ccd-write-multi-select-list-field input[type="checkbox"]'));

      expect(heading).toBeNull();
      await expect.element(rowGroup).toHaveAccessibleName(index ? 'Item 2' : 'Item');
      expect(checkboxes.map(checkbox => checkbox.checked)).toEqual(index ? [false, true] : [true, false]);
      for (const checkbox of checkboxes) {
        expect(row.querySelector(`label[for="${checkbox.id}"]`)).not.toBeNull();
        await expect.element(checkbox).toHaveAccessibleName(checkbox.value === 'a' ? 'Alpha' : 'Beta');
      }
    }
    const ids = Array.from(root(fixture).querySelectorAll('[id]'), element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(serialise(fixture.componentInstance)).toMatchObject({ items: [
      { value: ['a'] }, { value: ['b'] }
    ] });
  });

  it('names collection RichTextArea textboxes from the row legend and refreshes the name and id after removal', async () => {
    const { fixture } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'RichTextArea', type: 'RichTextArea' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: '<p>First note</p>' }, { id: 'second', value: '<p>Second note</p>' }];
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    await render(fixture);
    const secondEditor = rows(fixture)[1].querySelector<HTMLElement>('.ProseMirror')!;
    expect(secondEditor).not.toBeNull();
    expect(secondEditor.getAttribute('role')).toBe('textbox');
    const originalEditorId = secondEditor.id;
    expect(originalEditorId).toBe('edit_items_1_value');
    expect(secondEditor.getAttribute('aria-labelledby')).toBe('edit_items_1_collection_legend');
    await expect.element(secondEditor).toHaveAccessibleName('Item 2');

    await dialogAction(fixture, 0, 'Remove');
    await render(fixture);

    const survivingRow = rows(fixture)[0];
    const survivingEditor = survivingRow.querySelector<HTMLElement>('.ProseMirror')!;
    const legend = survivingRow.querySelector<HTMLElement>(':scope > fieldset > legend')!;
    expect(survivingEditor).toBe(secondEditor);
    expect(survivingEditor.id).not.toBe(originalEditorId);
    expect(survivingEditor.id).toBe('edit_items_0_value');
    expect(survivingEditor.getAttribute('aria-labelledby')).toBe(legend.id);
    expect(legend.id).toBe('edit_items_0_collection_legend');
    await expect.element(survivingEditor).toHaveAccessibleName('Item');
    expect(survivingEditor.textContent).toContain('Second note');
  });

  it('keeps segmented Date collection IDs unique across saved and newly added rows', async () => {
    const { fixture, writer } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'Date', type: 'Date' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [{ id: 'first', value: '2024-05-06' }, { id: 'second', value: '2024-05-07' }];
    });
    const dayIds = () => rows(fixture).map(row => row.querySelector<HTMLInputElement>('.form-group-day input')!.id);

    expect(dayIds()).toEqual(['edit_items_0_value-day', 'edit_items_1_value-day']);
    expect(new Set(dayIds()).size).toBe(2);
    expect(new Set(Array.from(root(fixture).querySelectorAll('[id]'), element => element.id)).size)
      .toBe(root(fixture).querySelectorAll('[id]').length);

    writer.addItem(false);
    await render(fixture);
    expect(dayIds()).toEqual(['edit_items_0_value-day', 'edit_items_1_value-day', 'edit_items_2_value-day']);
    expect(new Set(Array.from(root(fixture).querySelectorAll('[id]'), element => element.id)).size)
      .toBe(root(fixture).querySelectorAll('[id]').length);
  });

  it('preserves a caller prefix containing a row index when the first row is removed', async () => {
    const { fixture, writer } = await mount(host => { host.prefix = 'section_1_'; });
    const survivor = input(rows(fixture)[1]);
    const survivorControl = writer.formArray.at(1);
    expect(survivor.id).toBe('section_1_items_1_name');
    await dialogAction(fixture, 0, 'Remove');
    expect(writer.formArray.at(0)).toBe(survivorControl);
    expect(input(rows(fixture)[0])).toBe(survivor);
    expect(survivor.id).toBe('section_1_items_0_name');
    expect(input(rows(fixture)[1]).id).toBe('section_1_items_1_name');
    expect(writer.collItems.map(item => item.prefix)).toEqual(['section_1_items_0_', 'section_1_items_1_']);
    expect(serialise(fixture.componentInstance)).toEqual({ safe: 'Cadw’r testun', items: [
      { id: 'saved-b', value: { name: 'Second', choice: { value: choices()[1], list_items: choices() } } },
      { id: 'saved-c', value: { name: 'Trydydd', choice: { value: choices()[0], list_items: choices() } } }
    ] });
  });

  it('keeps dynamic radio collection options uniquely labelled and independently bound to their row', async () => {
    const { fixture, writer } = await mount(host => {
      host.field.field_type.collection_field_type = { id: 'DynamicRadioList', type: 'DynamicRadioList' } as CaseField['field_type']['collection_field_type'];
      host.field.value = [
        { id: 'row-1', value: { value: choices()[0], list_items: choices() } },
        { id: 'row-2', value: { value: choices()[1], list_items: choices() } }
      ];
    });
    const radios = Array.from(root(fixture).querySelectorAll<HTMLInputElement>('input[type=radio]'));
    expect(radios).toHaveLength(4);
    expect(new Set(radios.map(radio => radio.id)).size).toBe(4);
    expect(radios.map(radio => radio.checked)).toEqual([true, false, false, true]);
    const optionIds = radios.map(radio => radio.id);
    for (const radio of radios) {
      expect(root(fixture).querySelectorAll(`label[for="${radio.id}"]`)).toHaveLength(1);
    }
    root(fixture).querySelector<HTMLLabelElement>(`label[for="${radios[1].id}"]`)!.click();
    await render(fixture);
    expect(radios.map(radio => radio.id)).toEqual(optionIds);
    expect(writer.formArray.at(0).get('value')!.value).toBe('b');
    expect(writer.formArray.at(1).get('value')!.value).toBe('b');
    expect(radios.map(radio => radio.checked)).toEqual([false, true, false, true]);
    const output = serialise(fixture.componentInstance);
    expect(output.safe).toBe('Cadw’r testun');
    expect(output.items).toEqual([{ id: 'row-1', value: 'b' }, { id: 'row-2', value: 'b' }]);
    root(fixture).querySelector<HTMLLabelElement>(`label[for="${radios[0].id}"]`)!.click();
    await render(fixture);
    expect(radios.map(radio => radio.checked)).toEqual([true, false, false, true]);
    expect(radios.map(radio => radio.id)).toEqual(optionIds);
    expect(serialise(fixture.componentInstance).items).toEqual([{ id: 'row-1', value: 'a' }, { id: 'row-2', value: 'b' }]);
  });

  it('initializes a real nested Address writer inside a persisted collection row without losing its sibling', async () => {
    const saved = Object.assign(new AddressModel(), { AddressLine1: '10 Test Street', PostTown: 'Caerdydd', PostCode: 'CF10 1AA' });
    const { fixture } = await mount(host => {
      const address = child('home', 'Complex');
      address.field_type = { id: 'AddressUK', type: 'Complex', complex_fields: Object.keys(saved).map(id => child(id)) } as CaseField['field_type'];
      host.field.field_type.collection_field_type.complex_fields = [child('name'), address];
      host.field.value = [{ id: 'saved-home', value: { name: 'Keep name', home: saved } }];
    });
    expect(fixture.debugElement.queryAll(By.directive(WriteAddressFieldComponent))).toHaveLength(1);
    expect(root(fixture).querySelector<HTMLInputElement>('input[id$="AddressLine1"]')!.value).toBe('10 Test Street');
    type(root(fixture).querySelector<HTMLInputElement>('input[id$="AddressLine1"]')!, '20 New Street');
    await render(fixture);
    expect(serialise(fixture.componentInstance)).toMatchObject({ safe: 'Cadw’r testun', items: [
      { id: 'saved-home', value: { name: 'Keep name', home: { AddressLine1: '20 New Street', PostTown: 'Caerdydd', PostCode: 'CF10 1AA' } } }
    ] });
  });
});
