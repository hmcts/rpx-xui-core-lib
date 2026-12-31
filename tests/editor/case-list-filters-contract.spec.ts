import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import type { CaseEditValidationError } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  CaseListFiltersComponent, CaseListFiltersModule, DatetimePickerComponent, PaletteModule, WorkbasketFiltersModule
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  WORKBASKET_ALERTS, WORKBASKET_FILTER_STORAGE, WORKBASKET_INPUT_SOURCE, WORKBASKET_JURISDICTION, WorkbasketFiltersComponent
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketApplyEvent, WorkbasketFilterValidationError } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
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

  it('forwards wrapper validation errors unchanged through its public method', () => {
    const component = new CaseListFiltersComponent({ getJurisdictions: () => of([]) } as never);
    const validationErrors = vi.spyOn(component.validationErrors, 'emit');
    const errors: CaseEditValidationError[] = [
      { id: 'dateTo', message: 'Date To must be the same as or later than Date From', label: 'Date To' }
    ];

    component.onWrapperValidationErrors(errors);

    expect(validationErrors).toHaveBeenCalledOnce();
    expect(validationErrors).toHaveBeenCalledWith(errors);
    expect(validationErrors.mock.calls[0][0]).toBe(errors);
  });

  it('forwards date-range errors through the rendered wrapper and clears them before a valid Apply', async () => {
    const jurisdiction = { id: 'PROBATE', name: 'Probate', caseTypes: [{ id: 'Grant', name: 'Grant' }] };
    const setLocalStorage = vi.fn();
    await TestBed.configureTestingModule({
      imports: [CaseListFiltersModule],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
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
      // Replace only the unrelated dynamic field writers. The workbasket still imports its real date range.
      add: { imports: [UnusedDynamicWorkbasketField] }
    }).compileComponents();
    const previousUserDetails = sessionStorage.getItem('userDetails');
    const ownerHash = 'case-list-date-validation-fixture';
    sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: ownerHash }));
    onTestFinished(() => {
      if (previousUserDetails === null) {
        sessionStorage.removeItem('userDetails');
      } else {
        sessionStorage.setItem('userDetails', previousUserDetails);
      }
    });
    const fixture = TestBed.createComponent(CaseListFiltersComponent);
    const filterPanel = fixture.nativeElement as HTMLElement;
    filterPanel.style.display = 'block';
    filterPanel.style.width = '385px';
    const initialiseFormat = vi.spyOn(DatetimePickerComponent.prototype, 'setDateTimeFormat');
    fixture.componentRef.setInput('defaults', { jurisdiction_id: 'PROBATE', case_type_id: 'Grant' });
    fixture.detectChanges();
    await fixture.whenStable();

    const workbasket = fixture.debugElement.query(By.directive(WorkbasketFiltersComponent))
      .componentInstance as WorkbasketFiltersComponent;
    const datePickers = fixture.debugElement.queryAll(By.directive(DatetimePickerComponent))
      .map(node => node.componentInstance as DatetimePickerComponent);
    const dateToPicker = datePickers.find(picker => picker.caseField.id === 'dateTo');
    expect(dateToPicker).toBeDefined();
    const dateChanges = vi.fn<(value: string) => void>();
    const dateChangeSubscription = dateToPicker!.dateChange.subscribe(dateChanges);
    const validationErrors = vi.fn<(errors: WorkbasketFilterValidationError[]) => void>();
    const applied = vi.fn<(event: WorkbasketApplyEvent) => void>();
    const reset = vi.fn();
    fixture.componentInstance.validationErrors.subscribe(validationErrors);
    fixture.componentInstance.onApply.subscribe(applied);
    fixture.componentInstance.onReset.subscribe(reset);
    const view = page.elementLocator(fixture.nativeElement);
    const dateFrom = view.getByLabelText('Date From', { exact: true });
    const dateTo = view.getByLabelText('Date To', { exact: true });
    const dateFromToggle = view.getByRole('group', { name: 'Date From', exact: true })
      .getByRole('button', { name: 'Open calendar', exact: true });
    const dateToToggle = view.getByRole('group', { name: 'Date To', exact: true })
      .getByRole('button', { name: 'Open calendar', exact: true });
    const apply = view.getByRole('button', { name: 'Apply filter', exact: true });
    const error = { id: 'dateTo', message: 'Date To must be the same as or later than Date From' };

    try {
      expect(datePickers).toHaveLength(2);
      // Each picker formats on init and again in its deferred initializer.
      await vi.waitFor(() => {
        for (const picker of datePickers) {
          expect(initialiseFormat.mock.contexts.filter(context => context === picker)).toHaveLength(2);
        }
      }, { timeout: 3_000 });

      expect(view.getByRole('button', { name: 'Open calendar', exact: true }).elements()).toHaveLength(2);
      for (const [id, toggle] of [['dateFrom-picker-opener', dateFromToggle], ['dateTo-picker-opener', dateToToggle]] as const) {
        const hosts = fixture.nativeElement.querySelectorAll(`#${id}`);
        expect(hosts).toHaveLength(1);
        expect(hosts[0].contains(toggle.element())).toBe(true);
      }
      expect(fixture.nativeElement.querySelector('#pickerOpener')).toBeNull();

      // The desktop case-filter panel caps the available width at 385px.
      const panelBounds = filterPanel.getBoundingClientRect();
      const fromBounds = dateFrom.element().getBoundingClientRect();
      const toBounds = dateTo.element().getBoundingClientRect();
      expect(fromBounds.left).toBeGreaterThanOrEqual(panelBounds.left);
      expect(fromBounds.right).toBeLessThanOrEqual(toBounds.left);
      expect(toBounds.right).toBeLessThanOrEqual(panelBounds.right);

      (dateTo.element() as HTMLInputElement).focus();
      await userEvent.keyboard('[Tab]');
      await expect.element(dateToToggle).toHaveFocus();
      expect(dateChanges).toHaveBeenLastCalledWith('');
      expect(workbasket.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });

      await dateFrom.fill('15/11/26');
      await userEvent.keyboard('[Tab]');
      await expect.element(dateFromToggle).toHaveFocus();
      await dateFromToggle.click();

      const calendar = page.getByRole('dialog');
      await expect.element(calendar).toBeVisible();
      const day = calendar.getByRole('gridcell').filter({ hasText: /^\s*16\s*$/ }).getByRole('button');
      await expect.element(day).toBeVisible();
      (day.element() as HTMLButtonElement).focus();
      await expect.element(day).toHaveFocus();
      await userEvent.keyboard('[Enter]');

      const confirm = calendar.getByRole('button', { name: 'Confirm', exact: true });
      await expect.element(confirm).toBeVisible();
      (confirm.element() as HTMLButtonElement).focus();
      await expect.element(confirm).toHaveFocus();
      await userEvent.keyboard('[Enter]');
      await expect.element(dateFrom).toHaveValue('16/11/26');

      await dateTo.fill('01/11/26');
      await userEvent.keyboard('[Tab]');
      await expect.element(dateTo).toHaveAttribute('aria-invalid', 'true');
      await expect.element(dateTo).toHaveAttribute('aria-describedby', expect.stringMatching(/(?:^| )dateTo-error(?: |$)/));
      await expect.element(view.getByText(error.message, { exact: true })).toBeVisible();
      expect(validationErrors).toHaveBeenLastCalledWith([error]);
      expect(dateChanges).toHaveBeenLastCalledWith('2026-11-01T00:00:00.000');

      validationErrors.mockClear();
      (apply.element() as HTMLButtonElement).focus();
      await userEvent.keyboard('[Enter]');
      expect(validationErrors).toHaveBeenCalledExactlyOnceWith([error]);
      expect(applied).toHaveBeenCalledTimes(1);
      expect(validationErrors).toHaveBeenCalledBefore(applied);
      expect(applied.mock.lastCall?.[0].selected.formGroup?.invalid).toBe(true);
      expect(setLocalStorage).not.toHaveBeenCalled();

      const reportedError = validationErrors.mock.lastCall?.[0][0];
      expect(reportedError?.id).toBe('dateTo');
      expect(fixture.nativeElement.querySelectorAll('#dateFrom')).toHaveLength(1);
      expect(fixture.nativeElement.querySelectorAll('#dateTo')).toHaveLength(1);
      expect(document.getElementById('dateFrom')).toBe(dateFrom.element());
      const errorTarget = document.getElementById(reportedError?.id ?? '');
      expect(errorTarget).toBe(dateTo.element());
      await expect.element(dateTo).toBeEnabled();
      errorTarget!.focus();
      expect(document.activeElement).toBe(errorTarget);

      await dateTo.fill('17/11/26');
      await userEvent.keyboard('[Tab]');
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
      expect(applied.mock.lastCall?.[0].queryParams).toEqual({ jurisdiction: 'PROBATE', 'case-type': 'Grant' });

      const resetButton = view.getByRole('button', { name: 'Reset filter', exact: true });
      (resetButton.element() as HTMLButtonElement).focus();
      await userEvent.keyboard('[Enter]');
      await expect.element(dateFrom).toHaveValue('');
      await expect.element(dateTo).toHaveValue('');
      await vi.waitFor(() => expect(reset).toHaveBeenCalledExactlyOnceWith(true));
      expect(workbasket.formGroup.getRawValue()).toEqual({ dateFrom: null, dateTo: null });
    } finally {
      initialiseFormat.mockRestore();
      dateChangeSubscription.unsubscribe();
      fixture.destroy();
    }
  }, 45_000);
});
