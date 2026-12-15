import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import {
  CaseListFiltersComponent, CaseListFiltersModule, PaletteModule, WorkbasketFiltersModule
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  WORKBASKET_ALERTS, WORKBASKET_FILTER_STORAGE, WORKBASKET_INPUT_SOURCE, WORKBASKET_JURISDICTION
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketApplyEvent, WorkbasketFilterValidationError } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { READ_ACCESS } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/access-types.model';

@Component({ selector: 'ccd-field-write', template: '' })
class UnusedDynamicWorkbasketField {
  readonly caseField = input<unknown>();
  readonly formGroup = input<unknown>();
  readonly isExpanded = input<boolean>();
  readonly isInSearchBlock = input<boolean>();
}

describe('Case list filters compatibility contract', () => {
  it('hides the wrapper when no jurisdictions are available', () => {
    const getJurisdictions = vi.fn().mockReturnValue(of([]));
    const component = new CaseListFiltersComponent({ getJurisdictions } as never);

    component.ngOnInit();

    expect(getJurisdictions).toHaveBeenCalledWith(READ_ACCESS);
    expect(component.isVisible).toBe(false);
    expect(component.jurisdictions).toEqual([]);
  });

  it('retains jurisdictions and exposes the wrapper when data is available', () => {
    const jurisdictions = [{ id: 'CIVIL', name: 'Civil' }] as never[];
    const component = new CaseListFiltersComponent({
      getJurisdictions: vi.fn().mockReturnValue(of(jurisdictions))
    } as never);

    component.ngOnInit();

    expect(component.isVisible).toBe(true);
    expect(component.jurisdictions).toBe(jurisdictions);
  });

  it('forwards wrapper apply and reset payloads unchanged', () => {
    const component = new CaseListFiltersComponent({ getJurisdictions: () => of([]) } as never);
    const apply = vi.spyOn(component.onApply, 'emit');
    const reset = vi.spyOn(component.onReset, 'emit');
    const payload = { jurisdiction: 'CIVIL', page: 2 };

    component.onWrapperApply(payload);
    component.onWrapperReset(payload);

    expect(apply).toHaveBeenCalledWith(payload);
    expect(reset).toHaveBeenCalledWith(payload);
  });

  it('forwards date-range errors through the rendered wrapper and clears them before a valid Apply', async () => {
    const jurisdiction = { id: 'PROBATE', name: 'Probate', caseTypes: [{ id: 'Grant', name: 'Grant' }] };
    const setLocalStorage = vi.fn();
    await TestBed.configureTestingModule({
      imports: [CaseListFiltersModule],
      providers: [
        provideRouter([]),
        { provide: DefinitionsService, useValue: { getJurisdictions: () => of([jurisdiction]) } },
        { provide: WORKBASKET_INPUT_SOURCE, useValue: { getWorkbasketInputs: () => of([]) } },
        { provide: WORKBASKET_JURISDICTION, useValue: { announceSelectedJurisdiction: vi.fn() } },
        { provide: WORKBASKET_ALERTS, useValue: { isPreserveAlerts: () => false, setPreserveAlerts: vi.fn() } },
        {
          provide: WORKBASKET_FILTER_STORAGE,
          useValue: { getLocalStorage: (): null => null, setLocalStorage, removeLocalStorage: vi.fn() }
        },
        { provide: RpxTranslationService, useValue: { getTranslation$: (label: string) => of(label) } }
      ]
    }).overrideModule(WorkbasketFiltersModule, {
      remove: { imports: [PaletteModule] },
      // Native dates do not use the dynamic field writers or their viewer dependencies.
      add: { imports: [UnusedDynamicWorkbasketField] }
    }).compileComponents();
    const fixture = TestBed.createComponent(CaseListFiltersComponent);
    fixture.componentRef.setInput('defaults', { jurisdiction_id: 'PROBATE', case_type_id: 'Grant' });
    fixture.detectChanges();
    await fixture.whenStable();

    const validationErrors = vi.fn<(errors: WorkbasketFilterValidationError[]) => void>();
    const applied = vi.fn<(event: WorkbasketApplyEvent) => void>();
    fixture.componentInstance.validationErrors.subscribe(validationErrors);
    fixture.componentInstance.onApply.subscribe(applied);
    const view = page.elementLocator(fixture.nativeElement);
    const dateFrom = view.getByLabelText('Date From', { exact: true });
    const dateTo = view.getByLabelText('Date To', { exact: true });
    const apply = view.getByRole('button', { name: 'Apply filter', exact: true });
    const error = { id: 'dateTo', message: 'Date To must be the same as or later than Date From' };

    const previousUserDetails = sessionStorage.getItem('userDetails');
    const ownerHash = 'case-list-date-validation-fixture';
    sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: ownerHash }));
    try {
      await dateFrom.fill('2026-11-16');
      await dateTo.fill('2026-11-01');
      await expect.element(dateTo).toHaveAttribute('aria-invalid', 'true');
      expect(validationErrors).toHaveBeenLastCalledWith([error]);

      validationErrors.mockClear();
      (apply.element() as HTMLButtonElement).focus();
      await userEvent.keyboard('[Enter]');
      expect(validationErrors).toHaveBeenCalledExactlyOnceWith([error]);
      expect(applied).toHaveBeenCalledTimes(1);
      expect(validationErrors).toHaveBeenCalledBefore(applied);
      expect(applied.mock.lastCall?.[0].selected.formGroup?.invalid).toBe(true);
      expect(setLocalStorage).not.toHaveBeenCalled();

      await dateTo.fill('2026-11-17');
      await expect.element(dateTo).not.toHaveAttribute('aria-invalid', 'true');
      expect(validationErrors).toHaveBeenLastCalledWith([]);
      (apply.element() as HTMLButtonElement).focus();
      await userEvent.keyboard('[Enter]');

      const bounds = { dateFrom: '2026-11-16T00:00:00.000', dateTo: '2026-11-17T23:59:59.999' };
      expect(applied).toHaveBeenCalledTimes(2);
      const correctedForm = applied.mock.lastCall?.[0].selected.formGroup;
      expect(correctedForm?.valid).toBe(true);
      expect(correctedForm?.getRawValue()).toEqual(bounds);
      expect(setLocalStorage).toHaveBeenCalledWith(
        'workbasket-filter-form-group-value', JSON.stringify({ ownerHash, value: JSON.stringify(bounds) })
      );
    } finally {
      if (previousUserDetails === null) {
        sessionStorage.removeItem('userDetails');
      } else {
        sessionStorage.setItem('userDetails', previousUserDetails);
      }
      fixture.destroy();
    }
  }, 45_000);
});
