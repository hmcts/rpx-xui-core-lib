import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadComponent, FieldReadModule, READ_FIELD_RESOLVER, PALETTE_REGISTRY, ReadComplexFieldCollectionTableComponent, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SortOrder } from '../../projects/core-lib/case/editor-source/lib/shared/domain';

import { SearchResultReadResolver } from '../../projects/core-lib/case/search-results/search-result-read-resolver';

export const registered = true;

function field(id: string, type = 'Text', children?: CaseField[]): CaseField {
  return Object.assign(new CaseField(), { id, label: id, display_context: 'READONLY',
    field_type: Object.assign(new FieldType(), { id, type, complex_fields: children }) });
}

function tableField(column = 'Name', sortType = 'Text'): CaseField {
  const name = field('Name', sortType);
  const amount = field('Amount', 'Number');
  const address = field('BusinessAddress', 'Complex', [field('Street'), field('Town')]);
  const link = field('SomeCaseLink', 'Complex', [field('CaseReference')]);
  link.field_type.id = 'CaseLink';
  return Object.assign(field('Companies', 'Complex', [name, amount, address, link]), {
    label: 'Companies', display_context_parameter: `#TABLE(${column}, Amount)`,
    value: [
      { id: 'saved-z', value: { Name: 'Zulu', Amount: 10, BusinessAddress: { Street: '10 Test Street', Town: 'Caerdydd' }, SomeCaseLink: { CaseReference: '1234567890123456' } } },
      { id: 'saved-a', value: { Name: 'Alpha', Amount: 2, BusinessAddress: { Street: '22 Other Road', Town: 'Abertawe' }, SomeCaseLink: { CaseReference: '6543210987654321' } } }
    ]
  });
}

let fixture: ComponentFixture<ReadComplexFieldCollectionTableComponent> | undefined;
afterEach(() => { fixture?.destroy(); fixture = undefined; vi.restoreAllMocks(); });

async function mount(definition = tableField(), searchResolver = false) {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    providers: [...(searchResolver ? [{ provide: READ_FIELD_RESOLVER, useClass: SearchResultReadResolver }] : []), provideRouter([]), provideCoreMarkdown(), PaletteService,
      { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: RpxTranslationService, useValue: { language$: new BehaviorSubject('en'), language: 'en', getTranslation$: (value: string) => of(value) } }]
  }).compileComponents();
  fixture = TestBed.createComponent(ReadComplexFieldCollectionTableComponent);
  fixture.componentInstance.caseField = definition;
  document.body.appendChild(fixture.nativeElement);
  await render(fixture);
  return fixture;
}

async function render(fixture: ComponentFixture<ReadComplexFieldCollectionTableComponent>) {
  fixture.changeDetectorRef.markForCheck();
  for (const reader of fixture.debugElement.queryAll(By.directive(FieldReadComponent))) {
    reader.injector.get(ChangeDetectorRef).markForCheck();
  }
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}
function headings(fixture: ComponentFixture<ReadComplexFieldCollectionTableComponent>): HTMLElement[] {
  return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tr.accordion-heading'));
}
function cells(row: HTMLElement): string[] {
  return Array.from(row.querySelectorAll(':scope > td')).slice(0, -1).map(cell => cell.textContent!.trim());
}

describe('Readonly collection table public composition', () => {
  it('keeps search-result cell readers stable across unchanged checks', async () => {
    const original = SearchResultReadResolver.prototype.resolve;
    let creations = 0;
    vi.spyOn(SearchResultReadResolver.prototype, 'resolve').mockImplementation(function (this: SearchResultReadResolver, definition: CaseField) {
      if (++creations > 50) throw new Error('Unchanged collection cells recreated more than 50 readers');
      return original.call(this, definition);
    });
    const mounted = await mount(tableField(), true);
    const readers = Array.from((mounted.nativeElement as HTMLElement).querySelectorAll('ccd-read-text-field'));
    expect(readers.length).toBeGreaterThan(0);
    const initial = creations;
    for (let i = 0; i < 3; i++) await render(mounted);
    expect(creations).toBe(initial);
    const current = Array.from((mounted.nativeElement as HTMLElement).querySelectorAll('ccd-read-text-field'));
    expect(current).toHaveLength(readers.length);
    current.forEach((element, index) => expect(element).toBe(readers[index]));
    expect(headings(mounted).map(cells)).toEqual([['Zulu', '10'], ['Alpha', '2']]);
    mounted.componentInstance.rows[0].Name = 'Updated';
    await render(mounted);
    expect(headings(mounted).map(cells)).toEqual([['Updated', '10'], ['Alpha', '2']]);
    expect((mounted.nativeElement as HTMLElement).contains(readers.find(element => element.textContent?.trim() === 'Alpha')!)).toBe(true);
  });

  it('reflects an in-place update to a nested collection cell', async () => {
    const definition = tableField('Name', 'DynamicList');
    const items = [{ code: 'before', label: 'Before update' }, { code: 'after', label: 'After update' }, { code: 'sibling', label: 'Sibling value' }];
    definition.value[0].value.Name = { value: items[0], list_items: items };
    definition.value[1].value.Name = { value: items[2], list_items: items };
    const mounted = await mount(definition, true);
    expect(cells(headings(mounted)[0])[0]).toContain('Before update');
    definition.value[0].value.Name.value = items[1];
    await render(mounted);
    expect(cells(headings(mounted)[0])[0]).toContain('After update');
    expect(cells(headings(mounted)[1])[0]).toContain('Sibling value');
  });

  it('sorts a collection column ascending after one Enter activation', async () => {
    const mounted = await mount(tableField('Name', 'Text'));
    const sortLink = (mounted.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.sort-widget')!;
    sortLink.focus();
    await userEvent.keyboard('[Enter]');

    expect(mounted.componentInstance.columnsHorizontalLabel.Name.sortOrder).toBe(SortOrder.ASCENDING);
    expect(headings(mounted).map(cells)).toEqual([['Alpha', '2'], ['Zulu', '10']]);
  });

  it('renders source-shaped two-column rows and expanded values through public readers', async () => {
    const children = [
      field('AddressLine2', 'Number'), field('AddressLine1'), field('AddressPostcode', 'Complex'),
      field('AddressLine4'), field('AddressLine3')
    ];
    children[2].field_type.id = 'Complex';
    children.forEach(child => { child.label = child.id === 'AddressPostcode' ? 'Post code' : `Line ${child.id.slice(-1)}`; });
    children[2].value = 'tw45ed';
    const definition = Object.assign(field('', 'Complex', children), {
      label: 'Complex Field', display_context_parameter: '#TABLE(AddressLine1, AddressLine2)',
      value: [
        { value: { label: 'SomeLabel', AddressLine1: 'Flat 9', AddressLine2: 222, AddressLine3: 333,
          AddressLine4: 555, AddressPostcode: { postcode: 'TE45ED' } } },
        { value: { label: 'Label 1', AddressLine1: 'AAFlat 10', AddressLine2: 111, AddressLine3: 444,
          AddressLine4: 666, AddressPostcode: { postcode: 'TE45ED' } } }
      ]
    });
    const mounted = await mount(definition);
    const root = mounted.nativeElement as HTMLElement;
    const header = root.querySelector('.complex-panel > table.complex-panel-table')!
      .querySelectorAll(':scope > tbody > tr:first-child > th');
    expect(header).toHaveLength(3);
    expect(Array.from(header).slice(0, 2).map(cell => cell.querySelector('span')?.textContent?.trim()))
      .toEqual(['Line 1', 'Line 2']);
    const sortControls = Array.from(root.querySelectorAll<HTMLAnchorElement>(
      '.complex-panel > table.complex-panel-table > tbody > tr:first-child > th a.sort-widget'));
    expect(sortControls).toHaveLength(2);
    expect(sortControls.map(control => control.textContent?.trim())).toEqual(['▲', '▲']);
    expect(Object.values(mounted.componentInstance.columnsHorizontalLabel as Record<string, { sortOrder: SortOrder }>)
      .map(column => column.sortOrder))
      .toEqual([SortOrder.UNSORTED, SortOrder.UNSORTED]);
    expect(headings(mounted)).toHaveLength(2);
    expect(headings(mounted).map(cells)).toEqual([['Flat 9', '222'], ['AAFlat 10', '111']]);
    const simpleReaders = headings(mounted).flatMap(row => Array.from(row.querySelectorAll('ccd-field-read')))
      .map(element => element.textContent?.trim());
    expect(simpleReaders).toEqual(['Flat 9', '222', 'AAFlat 10', '111']);
    const expandedRows = headings(mounted).map(row => row.nextElementSibling as HTMLTableRowElement);
    const expandedHeaders = expandedRows.flatMap(row =>
      Array.from(row.querySelectorAll('tr.complex-panel-simple-field > th > span, tr.complex-panel-nested-field > th > span'))
        .map(header => header.textContent?.trim()));
    expect(expandedHeaders).toEqual(['Post code', 'Line 4', 'Line 3', 'Post code', 'Line 4', 'Line 3']);
    const expandedReaders = expandedRows.flatMap(row => Array.from(row.querySelectorAll('tr.complex-panel-simple-field ccd-field-read')))
      .map(element => element.textContent?.trim());
    expect(expandedReaders).toEqual(['555', '333', '666', '444']);
    const postcode = mounted.componentInstance.columnsVerticalLabel.AddressPostcode;
    expect(postcode).toMatchObject({ label: 'Post code', type: 'Complex' });
    expect(postcode.caseField).toMatchObject({
      id: 'AddressPostcode',
      label: 'Post code',
      field_type: { id: 'Complex', type: 'Complex' },
      value: 'tw45ed'
    });
  });

  it('projects declared column order and exact row values through real field readers', async () => {
    const definition = tableField();
    definition.display_context_parameter = '#TABLE(Amount, Name)';
    const fixture = await mount(definition);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.complex-panel-title dt')?.textContent?.trim()).toBe('Companies');
    const labels = Array.from(root.querySelectorAll('table.complex-panel-table > tbody > tr:first-child > th > span'));
    expect(labels.slice(0, 2).map(label => label.textContent!.trim())).toEqual(['Amount', 'Name']);
    expect(headings(fixture).map(cells)).toEqual([['10', 'Zulu'], ['2', 'Alpha']]);
    expect(root.querySelectorAll('ccd-read-number-field')).toHaveLength(2);
    expect(root.querySelectorAll('ccd-read-text-field').length).toBeGreaterThanOrEqual(2);
    expect(fixture.componentInstance.rows[0]).toBe(definition.value[0].value);
    expect(fixture.componentInstance.rows[1]).toBe(definition.value[1].value);
  });

  it('expands distinct nested values and exact formatted case links without mixing persisted rows', async () => {
    const fixture = await mount();
    const rows = headings(fixture);
    const firstDetail = rows[0].nextElementSibling as HTMLTableRowElement;
    const secondDetail = rows[1].nextElementSibling as HTMLTableRowElement;
    expect(firstDetail.hidden).toBe(true);
    expect(secondDetail.hidden).toBe(true);
    await userEvent.click(rows[0]);
    await render(fixture);
    expect(firstDetail.hidden).toBe(false);
    expect(secondDetail.hidden).toBe(true);
    expect(firstDetail.textContent).toContain('10 Test Street');
    expect(firstDetail.textContent).toContain('Caerdydd');
    expect(firstDetail.textContent).not.toContain('22 Other Road');
    const firstLink = firstDetail.querySelector<HTMLAnchorElement>('a[href^="/v2/case/"]')!;
    expect(firstLink.getAttribute('href')).toBe('/v2/case/1234567890123456');
    expect(firstLink.textContent!.trim()).toBe('1234-5678-9012-3456');
    const originalRows = fixture.componentInstance.rows;
    const originalExpansion = fixture.componentInstance.isHidden;
    const sort = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a[aria-label="Sort Name"]')!;
    await userEvent.click(sort);
    await render(fixture);
    const ascending = headings(fixture);
    expect(ascending.map(cells)).toEqual([['Alpha', '2'], ['Zulu', '10']]);
    expect((ascending[0].nextElementSibling as HTMLTableRowElement).hidden).toBe(true);
    const movedDetail = ascending[1].nextElementSibling as HTMLTableRowElement;
    expect(movedDetail.hidden).toBe(false);
    expect(movedDetail.textContent).toContain('10 Test Street');
    expect(movedDetail.querySelector('a[href^="/v2/case/"]')?.getAttribute('href')).toBe('/v2/case/1234567890123456');

    await userEvent.click(sort);
    await render(fixture);
    const descending = headings(fixture);
    expect(descending.map(cells)).toEqual([['Zulu', '10'], ['Alpha', '2']]);
    expect((descending[0].nextElementSibling as HTMLTableRowElement).hidden).toBe(false);
    expect((descending[1].nextElementSibling as HTMLTableRowElement).hidden).toBe(true);
    expect(fixture.componentInstance.rows).toBe(originalRows);
    expect(fixture.componentInstance.isHidden).toBe(originalExpansion);

    await userEvent.click(descending[1]);
    await render(fixture);
    expect(secondDetail.hidden).toBe(false);
    expect(secondDetail.textContent).toContain('22 Other Road');
    expect(secondDetail.textContent).toContain('Abertawe');
    const secondLink = secondDetail.querySelector<HTMLAnchorElement>('a[href^="/v2/case/"]')!;
    expect(secondLink.getAttribute('href')).toBe('/v2/case/6543210987654321');
    expect(secondLink.textContent!.trim()).toBe('6543-2109-8765-4321');
    expect(firstLink.getAttribute('href')).toBe('/v2/case/1234567890123456');
    expect(headings(fixture).map(cells)).toEqual([['Zulu', '10'], ['Alpha', '2']]);
  });

  it('renders the source-shaped nested company rows through their readers and two case links', async () => {
    const address = field('BusinessAddress', 'Complex', [
      field('AddressLine1'), field('AddressLine5'), field('AddressLine4'), field('AddressLine3'), field('AddressLine2')
    ]);
    const caseLink = field('SomeCaseLink', 'Complex', [field('CaseReference')]);
    caseLink.field_type.id = 'CaseLink';
    const definition = Object.assign(field('Company Details', 'Complex', [field('Name'), caseLink, address, field('VATNumber')]), {
      display_context_parameter: '#TABLE(Name)',
      value: [
        { id: 'company-1', value: { Name: 'Company1', SomeCaseLink: { CaseReference: '1568320010661111' },
          BusinessAddress: { AddressLine1: '45 Edric House', AddressLine2: 'Page Street', AddressLine4: 'Street4', AddressLine5: 'Street5' },
          VATNumber: 'GB123456789' } },
        { id: 'company-2', value: { Name: 'Company2', SomeCaseLink: { CaseReference: '1568320010662222' },
          BusinessAddress: { AddressLine1: null, AddressLine2: '150 Boyson Road', AddressLine3: 'Blue door',
            AddressLine4: 'Street6', AddressLine5: 'Street7' }, VATNumber: '' } }
      ]
    });
    const mounted = await mount(definition);
    const root = mounted.nativeElement as HTMLElement;
    expect(headings(mounted).map(cells)).toEqual([['Company1'], ['Company2']]);
    const readers = mounted.debugElement.queryAll(By.directive(FieldReadComponent))
      .map(element => element.injector.get(FieldReadComponent).caseField);
    expect(readers.map(({ id, value }) => [id, value])).toEqual([
      ['Name', 'Company1'],
      ['AddressLine1', '45 Edric House'],
      ['AddressLine5', 'Street5'],
      ['AddressLine4', 'Street4'],
      ['AddressLine3', undefined],
      ['AddressLine2', 'Page Street'],
      ['', 'GB123456789'],
      ['Name', 'Company2'],
      ['AddressLine1', undefined],
      ['AddressLine5', 'Street7'],
      ['AddressLine4', 'Street6'],
      ['AddressLine3', 'Blue door'],
      ['AddressLine2', '150 Boyson Road']
    ]);
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('ccd-read-case-link-field a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/v2/case/1568320010661111', '/v2/case/1568320010662222'
    ]);
  });

  for (const type of ['Text', 'RichTextArea']) {
    it(`sorts ${type} rows in both directions through the actual header without losing row data`, async () => {
      const definition = tableField('Name', type);
      const fixture = await mount(definition);
      const original = [...fixture.componentInstance.rows];
      const sort = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a[aria-label="Sort Name"]')!;
      sort.click();
      await render(fixture);
      expect(headings(fixture).map(cells)).toEqual([['Alpha', '2'], ['Zulu', '10']]);
      expect(fixture.componentInstance.rows[0]).toBe(original[1]);
      expect(fixture.componentInstance.rows[1]).toBe(original[0]);
      sort.click();
      await render(fixture);
      expect(headings(fixture).map(cells)).toEqual([['Zulu', '10'], ['Alpha', '2']]);
      expect(fixture.componentInstance.rows[0]).toBe(original[0]);
      expect(fixture.componentInstance.rows[1]).toBe(original[1]);
      expect(definition.value.map((row: { id: string }) => row.id)).toEqual(['saved-z', 'saved-a']);
    });
  }

  it('sorts Number rows numerically in both directions through the actual header without losing row data', async () => {
    const definition = tableField();
    const fixture = await mount(definition);
    const original = [...fixture.componentInstance.rows];
    const sort = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a[aria-label="Sort Amount"]')!;
    sort.click();
    await render(fixture);
    expect(headings(fixture).map(cells)).toEqual([['Alpha', '2'], ['Zulu', '10']]);
    expect(fixture.componentInstance.rows[0]).toBe(original[1]);
    expect(fixture.componentInstance.rows[1]).toBe(original[0]);
    sort.click();
    await render(fixture);
    expect(headings(fixture).map(cells)).toEqual([['Zulu', '10'], ['Alpha', '2']]);
    expect(fixture.componentInstance.rows[0]).toBe(original[0]);
    expect(fixture.componentInstance.rows[1]).toBe(original[1]);
    expect(definition.value.map((row: { id: string }) => row.id)).toEqual(['saved-z', 'saved-a']);
  });
});
