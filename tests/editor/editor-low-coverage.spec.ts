import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { CollectionCreateCheckerService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/collection/collection-create-checker.service';
import { QueryWriteDateInputComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/query-management/components/query-write/query-write-date-input/query-write-date-input.component';
import { TaskAssignedComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/task-assigned/task-assigned.component';
import { CaseCreateComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-create/case-create.component';
import { CaseProgressComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-progress/case-progress.component';
import { CaseEditFormComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-form/case-edit-form.component';
import { ConfirmFlagStatusComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/confirm-flag-status/confirm-flag-status.component';
import { WriteOrderSummaryFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/order-summary/write-order-summary-field.component';
import { CaseViewComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-view/case-view.component';
import { DatetimePickerComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/datetime-picker/datetime-picker.component';
import moment from 'moment';

export const registered = true;

describe('Editor low-coverage behavior contracts', () => {
  it('configures date, hour, minute and year-only picker formats', () => {
    const createPicker = (type: string, format: string, methods: Record<string, unknown> = {}) => {
      const service = {
        removeTime: (value: string) => value.replace(' HH:mm', ''),
        hasSeconds: () => false,
        hasHours: () => false,
        hasMinutes: () => false,
        is24Hour: () => true,
        hasDate: () => false,
        hasNoDay: () => false,
        hasNoDayAndMonth: () => false,
        ...methods
      };
      const picker = Object.assign(Object.create(DatetimePickerComponent.prototype), {
        formatTranslationService: service,
        caseField: { field_type: { type } },
        dateTimeEntryFormat: format,
        checkTime: true,
        showSeconds: false,
        hideMinutes: true,
        disableMinute: true,
        hideTime: true,
        enableMeridian: false,
        startView: 'month',
        yearSelection: false,
        momentFormat: 'YYYY-MM-DDTHH:mm:ss.SSS'
      }) as DatetimePickerComponent;
      picker.configureDatePicker(format);
      return picker;
    };

    const date = createPicker('Date', 'YYYY-MM-DD HH:mm', { hasDate: () => true });
    expect(date.hideTime).toBe(true);
    expect(date.checkTime).toBe(false);
    expect(date.dateTimeEntryFormat).toBe('YYYY-MM-DD');
    expect(Reflect.get(date, 'momentFormat')).toBe('YYYY-MM-DD');

    const seconds = createPicker('DateTime', 'YYYY-MM-DD HH:mm:ss', {
      hasSeconds: () => true, hasHours: () => true, is24Hour: () => false
    });
    expect(seconds.showSeconds).toBe(true);
    expect(seconds.hideMinutes).toBe(false);
    expect(seconds.disableMinute).toBe(false);
    expect(seconds.hideTime).toBe(false);
    expect(seconds.enableMeridian).toBe(true);

    const minutes = createPicker('DateTime', 'HH:mm', { hasHours: () => false, hasMinutes: () => true, is24Hour: () => false });
    expect(minutes.hideMinutes).toBe(false);
    expect(minutes.hideTime).toBe(false);
    expect(minutes.enableMeridian).toBe(true);

    const year = createPicker('DateTime', 'YYYY', { hasNoDay: () => true, hasNoDayAndMonth: () => true });
    expect(year.startView).toBe('multi-year');
    expect(year.yearSelection).toBe(true);
  });

  it('applies picker date bounds and preserves valid, invalid and empty typed input', () => {
    const picker = Object.assign(Object.create(DatetimePickerComponent.prototype), {
      formatTranslationService: {},
      minimumDate: new Date('1800-01-01T00:00:00.000Z'),
      maximumDate: null,
      momentFormat: 'YYYY-MM-DD',
      dateTimeEntryFormat: 'YYYY-MM-DD',
      dateControl: new FormControl(''),
      dateChange: new EventEmitter<string>(),
      inputElement: { nativeElement: { value: '' } },
      ngxMatDateFormats: { parse: { dateInput: '' }, display: { dateInput: '' } }
    }) as DatetimePickerComponent;
    const min = new Date('1900-01-01T00:00:00.000Z');
    const max = new Date('2100-01-01T00:00:00.000Z');
    const changes: string[] = [];
    picker.dateChange.subscribe((value: string) => changes.push(value));

    expect(picker.minDate({ field_type: { min } } as never)).toEqual(min);
    expect(picker.maxDate({ field_type: { max } } as never)).toEqual(max);
    expect(picker.minDate({ field_type: { min: '1900-01-01' } } as never)).toEqual(min);
    expect(picker.maxDate({ field_type: { max: '2100-01-01' } } as never)).toEqual(max);

    picker.inputElement.nativeElement.value = '2024-02-29';
    picker.valueChanged();
    expect(picker.dateControl.value).toBe('2024-02-29');
    picker.inputElement.nativeElement.value = 'not a date';
    picker.focusOut();
    expect(picker.dateControl.value).toBe('not a date');
    expect(picker.inputElement.nativeElement.value).toBe('not a date');
    picker.inputElement.nativeElement.value = '';
    picker.valueChanged();
    expect(picker.dateControl.value).toBe('');
    expect(changes).toEqual(['2024-02-29', 'not a date', '']);

    picker.dateTimeEntryFormat = 'DD/MM/YYYY';
    picker.focusIn();
    const dateFormats = Reflect.get(picker, 'ngxMatDateFormats') as { parse: { dateInput: string }; display: { dateInput: string } };
    expect(dateFormats.parse.dateInput).toBe('DD/MM/YYYY');
    picker.toggleClick();
    expect(dateFormats.display.dateInput).toBe('DD/MM/YYYY');
  });

  it('commits selected years and months only for the matching picker view', () => {
    const patchValue = vi.fn();
    const close = vi.fn();
    const valueChanged = vi.fn();
    const picker = Object.assign(Object.create(DatetimePickerComponent.prototype), {
      startView: 'month', yearSelection: true,
      dateControl: { patchValue }, datetimePicker: { close }, valueChanged
    }) as DatetimePickerComponent;
    const selection = moment('2024-02-01T00:00:00.000Z');

    picker.yearSelected(selection);
    picker.monthSelected(selection);
    expect(patchValue).not.toHaveBeenCalled();

    picker.startView = 'multi-year';
    picker.yearSelected(selection);
    expect(patchValue).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    picker.monthSelected(selection);
    expect(patchValue).toHaveBeenCalledTimes(3);
    expect(close).toHaveBeenCalledTimes(2);
    expect(valueChanged).toHaveBeenCalledTimes(2);
  });

  it('applies create access recursively through complex and collection fields', () => {
    const allowed = { acls: [{ role: 'caseworker', create: true }], display_context: 'READ', field_type: { type: 'Text' } };
    const denied = { acls: [{ role: 'other', create: true }], display_context: 'READ', field_type: { type: 'Text' } };
    const nestedAllowed = { acls: [{ role: 'caseworker', create: true }], display_context: 'READ', field_type: { type: 'Text' } };
    const nestedDenied = { acls: [] as unknown[], display_context: 'READ', field_type: { type: 'Text' } };
    const root = {
      display_context: 'OPTIONAL',
      field_type: {
        type: 'Complex',
        complex_fields: [
          allowed,
          denied,
          { display_context: 'OPTIONAL', acls: [] as unknown[], field_type: { type: 'Complex', complex_fields: [nestedAllowed, nestedDenied] } },
          { display_context: 'OPTIONAL', acls: [] as unknown[], field_type: { type: 'Collection', collection_field_type: { complex_fields: [nestedAllowed] } } }
        ]
      }
    };
    const service = new CollectionCreateCheckerService();

    service.setDisplayContextForChildren(root as never, { user: { idam: { roles: ['caseworker'] } } } as never);

    expect(allowed.display_context).toBe('OPTIONAL');
    expect(denied.display_context).toBe('READ');
    expect(nestedAllowed.display_context).toBe('OPTIONAL');
    expect(nestedDenied.display_context).toBe('READ');
  });

  it('keeps collection creation checks safe for empty and non-container fields', () => {
    const service = new CollectionCreateCheckerService();
    const profile = { user: { idam: { roles: [] as string[] } } };

    expect(() => service.setDisplayContextForChildren({ field_type: { type: 'Text' } } as never, profile as never)).not.toThrow();
    expect(() => service.setDisplayContextForChildren({ field_type: { type: 'Complex', complex_fields: [] } } as never, profile as never)).not.toThrow();
    expect(() => service.setDisplayContextForChildren({ field_type: { type: 'Collection', collection_field_type: { complex_fields: [] } } } as never, profile as never)).not.toThrow();
  });

  it('initializes flag status choices and validates the conditional reason before advancing', () => {
    const journeyCollection = { journeyPageNumber: 4 };
    const childNext = vi.fn();
    const emitted = vi.fn();
    const component = new ConfirmFlagStatusComponent({
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => journeyCollection
    } as never);
    component.formGroup = new FormGroup({});
    component.defaultStatus = 'Not approved';
    component.caseFlagStateEmitter = { emit: emitted } as never;
    component.childJourney = { next: childNext } as never;
    component.journeyPageNumber = 0;
    component.journeyEndPageNumber = 1;

    component.ngOnInit();
    expect(component.formGroup.get('selectedStatus')?.value).toBe('NOT_APPROVED');
    expect(component.flagCreationStatuses).not.toContain('INACTIVE');
    expect(journeyCollection.journeyPageNumber).toBe(3);
    component.next();
    expect(component.statusReasonNotEnteredErrorMessage).toBeTruthy();
    expect(childNext).not.toHaveBeenCalled();

    component.formGroup.get('selectedStatus')?.setValue('ACTIVE');
    component.formGroup.get('statusReason')?.setValue('x'.repeat(201));
    component.onNext();
    expect(component.statusReasonCharLimitErrorMessage).toBeTruthy();
    expect(component.errorMessages).toHaveLength(1);

    component.formGroup.get('selectedStatus')?.setValue('ACTIVE');
    component.formGroup.get('statusReason')?.setValue('Reviewed');
    component.next();
    expect(component.errorMessages).toEqual([]);
    expect(childNext).toHaveBeenCalledOnce();
    expect(emitted).toHaveBeenCalledTimes(3);
  });

  it('builds an order-summary form with payment values and fee rows', () => {
    let registered: FormGroup;
    const component = Object.assign(Object.create(WriteOrderSummaryFieldComponent.prototype), {
      caseField: {
        value: {
          PaymentReference: 'payment-1',
          PaymentTotal: '12.50',
          Fees: [{ value: { FeeCode: 'FEE1', FeeAmount: '12.50', FeeDescription: 'Application', FeeVersion: '1' } }]
        }
      },
      registerControl: (group: FormGroup) => { registered = group; return group; }
    }) as WriteOrderSummaryFieldComponent;

    component.ngOnInit();

    expect(registered.get('PaymentReference')?.value).toBe('payment-1');
    expect(registered.get('PaymentTotal')?.value).toBe('12.50');
    expect(registered.get('Fees.0.value.FeeCode')?.value).toBe('FEE1');
    expect(registered.get('Fees.0.value.FeeDescription')?.value).toBe('Application');
  });

  it('loads case and draft views, announces navigation and filters authorization alerts', async () => {
    const navigation = new Subject<string>();
    const navigationTriggered = vi.fn();
    const caseNotifier = { announceCase: vi.fn() };
    const caseDetails = { case_id: 'case-1', case_type: { id: 'benefit' } };
    const draftDetails = { case_id: 'DRAFT-1', case_type: { id: 'benefit' } };
    const getCaseViewV2 = vi.fn(() => of(caseDetails));
    const getDraft = vi.fn(() => of(draftDetails));
    const alert = vi.fn();
    const component = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'case-1',
      navigationNotifierService: { navigation },
      navigationTriggered: { emit: navigationTriggered },
      caseNotifier,
      casesService: { getCaseViewV2 },
      draftService: { getDraft },
      alertService: { error: alert }
    }) as CaseViewComponent;

    expect(component.isDataLoaded()).toBe(false);
    component.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(component.isDataLoaded()).toBe(true);
    expect(getCaseViewV2).toHaveBeenCalledWith('case-1');
    expect(caseNotifier.announceCase).toHaveBeenCalledOnce();
    navigation.next('back');
    expect(navigationTriggered).toHaveBeenCalledWith('back');
    component.ngOnDestroy();
    expect(navigation.observed).toBe(false);

    const draft = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'DRAFT-1',
      navigationNotifierService: { navigation: new Subject<string>() },
      navigationTriggered: { emit: vi.fn() },
      caseNotifier,
      casesService: { getCaseViewV2 },
      draftService: { getDraft },
      alertService: { error: alert }
    }) as CaseViewComponent;
    draft.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(getDraft).toHaveBeenCalledWith('DRAFT-1');
    expect(draft.isDataLoaded()).toBe(true);
    draft.ngOnDestroy();

    const unauthorized = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'denied', casesService: { getCaseViewV2: () => throwError(() => ({ status: 401 })) },
      alertService: { error: alert }, navigationNotifierService: { navigation: new Subject<string>() },
      navigationTriggered: { emit: vi.fn() }
    }) as CaseViewComponent;
    unauthorized.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(alert).not.toHaveBeenCalled();

    const unavailable = Object.assign(Object.create(CaseViewComponent.prototype), {
      case: 'unavailable', casesService: { getCaseViewV2: () => throwError(() => ({ status: 500 })) },
      alertService: { error: alert }, navigationNotifierService: { navigation: new Subject<string>() },
      navigationTriggered: { emit: vi.fn() }
    }) as CaseViewComponent;
    unavailable.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(alert).toHaveBeenCalledWith({ phrase: 'Unable to load case details. Please try again.' });
    unavailable.ngOnDestroy();
  });

  it('implements the date control value accessor for valid values, invalid values and disabled state', () => {
    const component = new QueryWriteDateInputComponent();
    const changed = vi.fn();
    const touched = vi.fn();
    component.registerOnChange(changed);
    component.registerOnTouched(touched);

    component.writeValue(new Date(2024, 1, 29));
    expect([component.day, component.month, component.year]).toEqual([29, 2, 2024]);
    component.updateDate();
    expect(changed).toHaveBeenLastCalledWith(new Date(2024, 1, 29));
    expect(touched).toHaveBeenCalledOnce();

    component.writeValue(new Date('invalid'));
    expect([component.day, component.month, component.year]).toEqual([null, null, null]);
    component.day = 0;
    component.month = 2;
    component.year = 2024;
    component.updateDate();
    expect(changed).toHaveBeenLastCalledWith(null);
    expect(touched).toHaveBeenCalledTimes(2);

    component.day = 31;
    component.month = 2;
    component.year = 2026;
    component.updateDate();
    expect(changed).toHaveBeenLastCalledWith(null);
    expect(changed).not.toHaveBeenLastCalledWith(new Date(2026, 2, 3));

    component.day = 29;
    component.month = 2;
    component.year = 2024;
    component.updateDate();
    expect(changed).toHaveBeenLastCalledWith(new Date(2024, 1, 29));

    component.day = 29;
    component.month = 2;
    component.year = 2023;
    component.updateDate();
    expect(changed).toHaveBeenLastCalledWith(null);

    const sourceInvalidBoundaries = [
      { day: 35, month: 6, year: 2023 },
      { day: 7, month: 15, year: 2023 },
      { day: 7, month: 6, year: -1 },
      { day: 7, month: 6, year: 1969 }
    ];
    for (const boundary of sourceInvalidBoundaries) {
      component.day = boundary.day;
      component.month = boundary.month;
      component.year = boundary.year;
      component.updateDate();
      expect(changed).toHaveBeenLastCalledWith(null);
    }

    component.setDisabledState(true);
    expect(component.disabled).toBe(true);
    component.setDisabledState(false);
    expect(component.disabled).toBe(false);
  });

  it('resolves assigned user names through caseworker, judicial and fallback paths and cleans subscriptions', () => {
    const caseworkerResults = new Subject<{ firstName: string; lastName: string } | null>();
    const judicialResults = new Subject<Array<{ sidam_id: string; full_name: string }>>();
    const caseworkerService = { getUserByIdamId: vi.fn(() => caseworkerResults) };
    const judicialworkerService = { getJudicialworkers: vi.fn(() => judicialResults) };
    const route = { snapshot: { data: { case: { case_id: 'case-1' } }, queryParams: { assignee: 'judge-1', jurisdiction: 'CIVIL', case_type_id: 'GENERAL' } } };
    const caseworker = new TaskAssignedComponent(route as never, judicialworkerService as never, caseworkerService as never);
    caseworker.ngOnInit();
    expect(caseworkerService.getUserByIdamId).toHaveBeenCalledExactlyOnceWith('judge-1');
    caseworkerResults.next({ firstName: 'Case', lastName: 'Worker' });
    expect(caseworker.assignedUserName).toBe('Case Worker');
    expect(judicialworkerService.getJudicialworkers).not.toHaveBeenCalled();
    caseworker.ngOnDestroy();
    expect(caseworkerResults.observed).toBe(false);

    caseworkerService.getUserByIdamId.mockReturnValue(of(null) as never);
    const judicial = new TaskAssignedComponent(route as never, judicialworkerService as never, caseworkerService as never);
    judicial.ngOnInit();
    expect(judicialworkerService.getJudicialworkers).toHaveBeenCalledExactlyOnceWith(['judge-1'], 'CIVIL');
    judicialResults.next([{ sidam_id: 'judge-1', full_name: 'Judge One' }]);
    expect(judicial.assignedUserName).toBe('Judge One');
    judicial.ngOnDestroy();
    expect(judicialResults.observed).toBe(false);

    judicialworkerService.getJudicialworkers.mockReturnValue(of([]) as never);
    const fallback = new TaskAssignedComponent(route as never, judicialworkerService as never, caseworkerService as never);
    fallback.ngOnInit();
    expect(fallback.assignedUserName).toBe('another user');
    fallback.ngOnDestroy();
  });

  it('wires case creation submit, validation, optional draft and completion outputs', () => {
    const createCase = vi.fn(() => of({ id: 'new-case' }));
    const validateCase = vi.fn(() => of({ valid: true }));
    const createOrUpdateDraft = vi.fn(() => of({ id: 'draft-1' }));
    const component = Object.assign(Object.create(CaseCreateComponent.prototype), {
      caseType: 'benefit',
      eventTrigger: { case_id: 'draft-case', can_save_draft: true },
      casesService: { createCase, validateCase },
      draftService: { createOrUpdateDraft },
      cancelled: { emit: vi.fn() },
      submitted: { emit: vi.fn() }
    }) as CaseCreateComponent;
    const data: Record<string, unknown> = { event_id: 'create' };
    const submit = component.submit();
    const validate = component.validate();
    const saveDraft = component.saveDraft();

    expect(component.isDataLoaded()).toBe(true);
    expect(submit(data as never)).toEqual(createCase.mock.results[0].value);
    expect(createCase).toHaveBeenCalledExactlyOnceWith('benefit', data);
    expect(data).toMatchObject({ draft_id: 'draft-case' });
    expect(validate(data as never, 'page-1')).toEqual(validateCase.mock.results[0].value);
    expect(validateCase).toHaveBeenCalledExactlyOnceWith('benefit', data, 'page-1');
    expect(saveDraft(data as never)).toEqual(createOrUpdateDraft.mock.results[0].value);
    expect(createOrUpdateDraft).toHaveBeenCalledWith('benefit', 'draft-case', data);
    component.eventTrigger.can_save_draft = false;
    expect(component.saveDraft()).toBeUndefined();
    component.emitCancelled('cancel');
    component.emitSubmitted('done');
    expect(component.cancelled.emit).toHaveBeenCalledWith('cancel');
    expect(component.submitted.emit).toHaveBeenCalledWith('done');
  });

  it('wires case progress loading, submit, validation and output states', async () => {
    const caseView = { case_id: 'case-1', case_type: { id: 'benefit' } };
    const trigger = { id: 'appeal' };
    const getCaseViewV2 = vi.fn(() => of(caseView));
    const getEventTrigger = vi.fn(() => of(trigger));
    const createEvent = vi.fn(() => of({ id: 'event-1' }));
    const validateCase = vi.fn(() => of({ valid: true }));
    const announceEventTrigger = vi.fn();
    const component = Object.assign(Object.create(CaseProgressComponent.prototype), {
      case: 'case-1', event: 'appeal',
      casesService: { getCaseViewV2, getEventTrigger, createEvent, validateCase },
      eventTriggerService: { announceEventTrigger },
      cancelled: { emit: vi.fn() }, submitted: { emit: vi.fn() },
      caseDetails: null, eventTrigger: null
    }) as CaseProgressComponent;

    expect(component.isDataLoaded()).toBeFalsy();
    component.ngOnInit();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(component.caseDetails).toBe(caseView);
    expect(component.eventTrigger).toBe(trigger);
    expect(getEventTrigger).toHaveBeenCalledWith(undefined, 'appeal', 'case-1');
    expect(announceEventTrigger).toHaveBeenCalledWith(trigger);
    expect(component.isDataLoaded()).toBe(true);
    expect(component.submit()({ event_id: 'appeal' } as never)).toEqual(createEvent.mock.results[0].value);
    expect(component.validate()({ event_id: 'appeal' } as never, 'page-1')).toEqual(validateCase.mock.results[0].value);
    expect(validateCase).toHaveBeenCalledWith('benefit', { event_id: 'appeal' }, 'page-1');
    component.emitCancelled('cancel');
    component.emitSubmitted('done');
    expect(component.cancelled.emit).toHaveBeenCalledWith('cancel');
    expect(component.submitted.emit).toHaveBeenCalledWith('done');
  });

  it('emits sanitized case-form change state and releases lifecycle subscriptions', async () => {
    const pageChangeSubject = new Subject<boolean>();
    const valuesChanged = vi.fn();
    const evalAllShowHideConditions = vi.fn();
    const formGroup = new FormGroup({ name: new FormControl('Initial') });
    const sanitise = (value: unknown) => value;
    const component = Object.assign(new CaseEditFormComponent({ sanitise } as never), {
      formGroup, pageChangeSubject, valuesChanged: { emit: valuesChanged },
      conditionalShowFormDirectives: [{ evalAllShowHideConditions }]
    }) as CaseEditFormComponent;

    component.ngAfterViewInit();
    expect(component.initial).toBe(JSON.stringify({ name: 'Initial' }));
    component.formGroup.get('name')?.setValue('Changed');
    await new Promise(resolve => setTimeout(resolve, 210));
    expect(valuesChanged).toHaveBeenCalledWith(true);
    component.syncConditionalShowStates();
    expect(evalAllShowHideConditions).toHaveBeenCalledOnce();

    pageChangeSubject.next(true);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(component.initial).toBe(JSON.stringify({ name: 'Changed' }));
    const pageSubscription = component.pageChangeSubscription;
    const formSubscription = component.formGroupChangeSubscription;
    component.ngOnDestroy();
    expect(pageSubscription.closed).toBe(true);
    expect(formSubscription.closed).toBe(true);
  });

  it('does not attach a form subscription after destruction while the page-change timer is pending', () => {
    vi.useFakeTimers();
    try {
      const pageChangeSubject = new Subject<boolean>();
      const valuesChanged = vi.fn();
      const formGroup = new FormGroup({ name: new FormControl('Initial') });
      const component = Object.assign(new CaseEditFormComponent({ sanitise: (value: unknown) => value } as never), {
        formGroup, pageChangeSubject, valuesChanged: { emit: valuesChanged }
      }) as CaseEditFormComponent;

      component.ngAfterViewInit();
      pageChangeSubject.next(true);
      component.ngOnDestroy();
      vi.runOnlyPendingTimers();

      formGroup.get('name')?.setValue('Changed after destroy');
      vi.advanceTimersByTime(200);

      expect(valuesChanged).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
