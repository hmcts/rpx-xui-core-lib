import { describe, expect, it, vi } from 'vitest';
import { of, Subject, Subscription, throwError } from 'rxjs';
import { ChangeDetectorRef, Component, EventEmitter, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { page, userEvent } from 'vitest/browser';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { UnLinkCasesComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/unlink-cases/unlink-cases.component';

export const registered = true;

@Component({
  template: '<ccd-unlink-cases #journey></ccd-unlink-cases><button type="button" (click)="journey.next()">Continue unlinking</button>',
  standalone: false
})
class UnlinkJourneyTestHost {
  @ViewChild(UnLinkCasesComponent) journey!: UnLinkCasesComponent;
}

describe('Unlink case migration contract', () => {
  it('accepts both standard and challenged-access case identifiers', () => {
    const component = Object.create(UnLinkCasesComponent.prototype);
    expect(component.getLinkedCaseId({ caseReference: 'standard', id: 'other' })).toBe('standard');
    expect(component.getLinkedCaseId({ id: 'challenged' })).toBe('challenged');
  });
  it('updates only the selected case when checking and unchecking it', () => {
    const component = Object.create(UnLinkCasesComponent.prototype);
    component.linkedCases = [{ caseReference: '123', unlink: false }, { caseReference: '456', unlink: true }];
    component.linkedCasesService = { casesToUnlink: ['456'] };
    component.errorMessages = [];
    component.onChange({ value: '123', checked: true });
    expect(component.linkedCases[0].unlink).toBe(true);
    expect(component.linkedCasesService.casesToUnlink).toEqual(['456', '123']);
    component.onChange({ value: '123', checked: false });
    expect(component.linkedCases[0].unlink).toBe(false);
    expect(component.linkedCases[1].unlink).toBe(true);
    expect(component.linkedCasesService.casesToUnlink).toEqual(['456']);
    component.onChange({ value: 'missing', checked: true });
    expect(component.linkedCasesService.casesToUnlink).toEqual(['456']);
  });
  it('reports a lookup failure without changing the linked cases', () => {
    const component = Object.create(UnLinkCasesComponent.prototype);
    component.linkedCases = [{ caseReference: '123' }];
    component.requests = new Subscription();
    component.casesService = { getCaseViewV2: () => throwError(() => new Error('lookup failed')) };
    component.linkedCasesService = { casesToUnlink: [], linkedCases: component.linkedCases };
    component.notifyAPIFailure = new EventEmitter<boolean>();
    const emitted: boolean[] = [];
    component.notifyAPIFailure.subscribe((value: boolean) => emitted.push(value));
    component.getAllLinkedCaseInformation();
    expect(component.isServerError).toBe(true);
    expect(emitted).toEqual([true]);
    expect(component.linkedCases).toEqual([{ caseReference: '123' }]);
  });

  it('treats a response without the CaseLink field as unavailable instead of reading fields[0]', () => {
    const component = Object.create(UnLinkCasesComponent.prototype);
    component.requests = new Subscription();
    const getAllLinkedCaseInformation = vi.fn();
    component.notifyAPIFailure = new EventEmitter<boolean>();
    component.linkedCasesService = { caseId: 'current', linkedCases: [], cachedFieldValues: null, caseFieldValue: [] };
    component.casesService = { getCaseViewV2: () => of({ tabs: [{ id: 'caseLinksTab', fields: [{ id: 'notCaseLinks', value: 'wrong' }] }] }) };
    component.getAllLinkedCaseInformation = getAllLinkedCaseInformation;

    expect(() => component.getLinkedCases()).not.toThrow();
    expect(component.linkedCases).toEqual([]);
    expect(getAllLinkedCaseInformation).not.toHaveBeenCalled();
  });

  it('hydrates the unlink list from the CaseLink field when service state is empty', () => {
    const component = Object.create(UnLinkCasesComponent.prototype);
    const links = [
      { id: 'CASE-1', value: { CaseReference: 'CASE-1' } },
      { id: 'CASE-2', value: { CaseReference: 'CASE-2' } }
    ];
    const getAllLinkedCaseInformation = vi.fn();
    const casesService = {
      getCaseViewV2: vi.fn(() => of({ tabs: [{ id: 'caseLinksTab', fields: [{ id: 'caseLinks', value: links }] }] }))
    };
    component.linkedCasesService = { caseId: 'current-case', linkedCases: [], cachedFieldValues: null, caseFieldValue: [] };
    component.casesService = casesService;
    component.requests = new Subscription();
    component.notifyAPIFailure = new EventEmitter();
    component.getAllLinkedCaseInformation = getAllLinkedCaseInformation;
    component.initForm = vi.fn();

    component.getLinkedCases();

    expect(casesService.getCaseViewV2).toHaveBeenCalledWith('current-case');
    expect(component.linkedCases).toEqual(links);
    expect(component.linkedCasesService.linkedCases).toEqual(links);
    expect(getAllLinkedCaseInformation).toHaveBeenCalledOnce();
  });

  it('renders service-provided linked cases after loading their details', async () => {
    type LinkedCaseDetails = { caseReference: string; reasons: unknown[]; caseName?: string };
    const service = {
      caseId: 'CURRENT-CASE',
      linkedCases: [
        { caseReference: '1111222233334444', reasons: [] },
        { caseReference: '5555666677778888', reasons: [] }
      ] as LinkedCaseDetails[],
      casesToUnlink: [] as string[],
      caseFieldValue: [] as unknown[],
      getCaseName: (response: { case_id: string }) => response.case_id.startsWith('1') ? 'First linked case' : 'Second linked case'
    };
    const casesService = {
      getCaseViewV2: vi.fn((caseReference: string) => of({ case_id: caseReference }))
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: casesService },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(casesService.getCaseViewV2.mock.calls).toEqual([
      ['1111222233334444'], ['5555666677778888']
    ]);
    expect(root.querySelector('h1')?.textContent).toContain('Select the cases you want to unlink');
    expect(Array.from(root.querySelectorAll('label')).map(label => label.textContent.trim())).toEqual([
      'First linked case 1111-2222-3333-4444', 'Second linked case 5555-6666-7777-8888'
    ]);
    expect(service.linkedCases.map(link => link.caseName)).toEqual(['First linked case', 'Second linked case']);
    fixture.destroy();
  });

  it('hydrates and renders linked cases from the CaseLink field when service state is empty', async () => {
    const links: { caseReference: string; reasons: unknown[] }[] = [
      { caseReference: '1111222233334444', reasons: [] },
      { caseReference: '5555666677778888', reasons: [] }
    ];
    const service: {
      caseId: string; linkedCases: typeof links; casesToUnlink: string[]; caseFieldValue: unknown[];
      getCaseName: (response: { case_id: string }) => string;
    } = {
      caseId: 'CURRENT-CASE', linkedCases: [], casesToUnlink: [], caseFieldValue: [],
      getCaseName: (response: { case_id: string }) => response.case_id.startsWith('1') ? 'First linked case' : 'Second linked case'
    };
    const caseView = {
      tabs: [{ id: 'caseLinksTab', fields: [
        { id: 'unrelatedField', value: [{ caseReference: '9999000011112222' }] },
        { id: 'caseLinks', value: links }
      ] }]
    };
    const casesService = {
      getCaseViewV2: vi.fn((caseReference: string) => of(caseReference === 'CURRENT-CASE' ? caseView : { case_id: caseReference }))
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: casesService },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(casesService.getCaseViewV2.mock.calls).toEqual([
      ['CURRENT-CASE'], ['1111222233334444'], ['5555666677778888']
    ]);
    expect(Array.from(root.querySelectorAll('label')).map(label => label.textContent.trim())).toEqual([
      'First linked case 1111-2222-3333-4444', 'Second linked case 5555-6666-7777-8888'
    ]);
    expect(service.linkedCases).toHaveLength(2);
    expect(service.linkedCases[0].caseReference).toBe('1111222233334444');
    fixture.destroy();
  });

  it('normalizes challenged-access IDs before rendering the linked cases', async () => {
    const service = {
      caseId: 'CURRENT-CASE', linkedCases: [{ id: '1111222233334444' }], casesToUnlink: [] as string[], caseFieldValue: [] as unknown[],
      getCaseName: () => 'Challenged access case'
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: (caseReference: string) => of({ case_id: caseReference }) } },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('input[type="checkbox"]')?.getAttribute('value')).toBe('1111222233334444');
    expect(root.querySelector('label')?.textContent.trim()).toBe('Challenged access case 1111-2222-3333-4444');
    expect(service.linkedCases[0]).toMatchObject({ id: '1111222233334444', caseReference: '1111222233334444' });
    fixture.destroy();
  });

  it('clamps a restored journey page to the unlink page only when the saved page is later', async () => {
    const journey = { journeyId: 'writer', journeyPageNumber: 4, linkedCasesPage: 2 };
    const multipage = new MultipageComponentStateService();
    multipage.setJourneyCollection([journey as unknown as import('../../projects/core-lib/case/editor-source/lib/shared/domain').Journey]);
    const service = {
      caseId: 'CURRENT-CASE', linkedCases: [] as { caseReference: string }[], casesToUnlink: [] as string[],
      caseFieldValue: [] as unknown[], getCaseName: () => ''
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: () => of({ tabs: [{ id: 'caseLinksTab', fields: [{ id: 'caseLinks', value: [] }] }] }) } },
        { provide: LinkedCasesService, useValue: service },
        { provide: MultipageComponentStateService, useValue: multipage }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(journey.journeyPageNumber).toBe(2);
    journey.journeyPageNumber = 1;
    component.ngOnInit();
    expect(journey.journeyPageNumber).toBe(1);
    fixture.destroy();
  });

  it('renders an error when any linked-case lookup fails', async () => {
    const service = {
      linkedCases: [{ caseReference: 'CASE-1' }, { caseReference: 'CASE-2' }],
      casesToUnlink: [] as string[], getCaseName: () => 'Linked case'
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: (id: string) => id === 'CASE-1'
          ? of({ case_id: id }) : throwError(() => new Error('linked case unavailable')) } },
        { provide: LinkedCasesService, useValue: service }, MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong');
    fixture.destroy();
  });

  it('cancels a linked-case lookup when the unlink journey is destroyed', async () => {
    const pendingLookup = new Subject<{ case_id: string }>();
    const service = {
      linkedCases: [{ caseReference: 'CASE-1' }],
      casesToUnlink: [] as string[], getCaseName: () => 'Linked case'
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: () => pendingLookup } },
        { provide: LinkedCasesService, useValue: service }, MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();
    expect(pendingLookup.observed).toBe(true);
    fixture.destroy();
    expect(pendingLookup.observed).toBe(false);

    pendingLookup.next({ case_id: 'CASE-1' });
    pendingLookup.complete();
    expect((service.linkedCases[0] as { caseName?: string }).caseName).toBeUndefined();
  });

  it('selects and clears the intended unlink case by its label or keyboard', async () => {
    const service = {
      linkedCases: [{ caseReference: '1111222233334444' }, { caseReference: '5555666677778888' }],
      casesToUnlink: [] as string[],
      getCaseName: (response: { case_id: string }) => response.case_id.startsWith('1') ? 'First case' : 'Second case'
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: (ref: string) => of({ case_id: ref }) } },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnLinkCasesComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const checkboxes = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checkboxes.map(box => box.labels[0]?.textContent.trim())).toEqual([
      'First case 1111-2222-3333-4444', 'Second case 5555-6666-7777-8888'
    ]);

    await userEvent.click(page.elementLocator(checkboxes[1].labels[0]));
    expect(service.casesToUnlink).toEqual(['5555666677778888']);
    checkboxes[0].focus();
    await userEvent.keyboard('[Space]');
    expect(service.casesToUnlink).toEqual(['5555666677778888', '1111222233334444']);
    await userEvent.click(page.elementLocator(checkboxes[1].labels[0]));
    expect(service.casesToUnlink).toEqual(['1111222233334444']);
    expect(checkboxes.map(box => box.checked)).toEqual([true, false]);
    fixture.destroy();
  });

  it('requires an unlink selection before continuing and clears the error after selecting a case', async () => {
    const service = {
      linkedCases: [{ caseReference: '1111222233334444' }, { caseReference: '5555666677778888' }],
      casesToUnlink: [] as string[],
      getCaseName: (response: { case_id: string }) => response.case_id.startsWith('1') ? 'First case' : 'Second case'
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule],
      declarations: [UnLinkCasesComponent, UnlinkJourneyTestHost],
      providers: [
        { provide: CasesService, useValue: { getCaseViewV2: (ref: string) => of({ case_id: ref }) } },
        { provide: LinkedCasesService, useValue: service },
        MultipageComponentStateService
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(UnlinkJourneyTestHost);
    fixture.detectChanges();
    const component = fixture.componentInstance.journey;
    const outcomes: boolean[] = [];
    component.linkedCasesStateEmitter.subscribe(state => outcomes.push(state.navigateToNextPage));

    const root = fixture.nativeElement as HTMLElement;
    await userEvent.click(page.elementLocator(root.querySelector('button')!));
    fixture.debugElement.query(By.directive(UnLinkCasesComponent)).injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('#unlink-cases-error')?.textContent).toContain(
      'Select a case to unlink before continuing'
    );

    const secondCase = (fixture.nativeElement as HTMLElement).querySelector<HTMLLabelElement>(
      'label[for="case-reference-5555666677778888"]'
    );
    expect(secondCase).not.toBeNull();
    await userEvent.click(page.elementLocator(secondCase!));
    await userEvent.click(page.elementLocator(root.querySelector('button')!));
    await fixture.whenStable();

    expect(root.querySelector('#unlink-cases-error')).toBeNull();
    expect(service.casesToUnlink).toEqual(['5555666677778888']);
    expect(component.linkedCases.find(link => link.caseReference === '5555666677778888')?.unlink).toBe(true);
    expect(outcomes).toEqual([false, true]);
    fixture.destroy();
  });

});
