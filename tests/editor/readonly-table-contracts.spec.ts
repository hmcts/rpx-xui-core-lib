import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { FieldReadModule, READ_FIELD_RESOLVER, PALETTE_REGISTRY, ReadComplexFieldCollectionTableComponent, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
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
