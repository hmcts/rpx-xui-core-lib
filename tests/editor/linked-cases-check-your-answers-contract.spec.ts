import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { CheckYourAnswersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/components/check-your-answers/check-your-answers.component';
import { LinkedCasesPages } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

@Pipe({ name: 'ccdLinkCasesReasonValue', standalone: false })
class LinkedCasesReasonPipe implements PipeTransform {
  transform(value: unknown): string { return String(value); }
}

function component(service: Record<string, unknown>): CheckYourAnswersComponent {
  return new CheckYourAnswersComponent(
    service as never,
    { addTojourneyCollection: vi.fn() } as never
  );
}

async function renderCheckYourAnswers(service: Record<string, unknown>) {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule, CaseReferenceModule],
    declarations: [CheckYourAnswersComponent, LinkedCasesReasonPipe],
    providers: [
      { provide: LinkedCasesService, useValue: service },
      { provide: MultipageComponentStateService, useValue: { addTojourneyCollection: vi.fn(), setJourneyState: vi.fn() } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(CheckYourAnswersComponent);
  fixture.detectChanges();
  return fixture;
}

describe('Linked-cases check-your-answers compatibility contract', () => {
  it('reconciles pending case references and separates linked and unlink rows', () => {
    const linkedCases = [
      { caseReference: '123', unlink: false },
      { caseReference: '789', unlink: false },
      { caseReference: '456', unlink: false }
    ];
    const service = { linkedCases, casesToUnlink: ['123', '456'], isLinkedCasesEventTrigger: true };
    const instance = component(service);

    instance.ngOnInit();

    expect(linkedCases.map(link => link.unlink)).toEqual([true, false, true]);
    expect(instance.linkedCases).toEqual([linkedCases[1]]);
    expect(instance.casesToUnlink).toEqual([linkedCases[0], linkedCases[2]]);
    expect(instance.linkedCasesTableCaption).toBe('Proposed case links');
  });

  it('keeps unmatched pending unlink references out of the rendered answers', async () => {
    const retained = ['123', '789', '456'].map((caseReference, index) => ({
      caseReference, caseName: `Retained case ${index + 1}`, reasons: [] as unknown[], unlink: false
    }));
    const service = { linkedCases: retained, casesToUnlink: ['999'], isLinkedCasesEventTrigger: false };
    const fixture = await renderCheckYourAnswers(service);
    const root = fixture.nativeElement as HTMLElement;

    expect(retained.map(link => link.unlink)).toEqual([false, false, false]);
    expect(root.querySelector('#cases-to-unlink-table')?.textContent).toContain('None');
    for (const link of retained) {
      expect(root.querySelector('#linked-cases-table')?.textContent).toContain(link.caseName);
    }
    fixture.destroy();
  });

  it('renders the link journey caption and Change action and emits the gated next state', async () => {
    const service = {
      linkedCases: [{ caseReference: '1111', caseName: 'Proposed case', reasons: [] as unknown[], unlink: false }],
      casesToUnlink: [] as string[], isLinkedCasesEventTrigger: true, editMode: false
    };
    const fixture = await renderCheckYourAnswers(service);
    const instance = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const emit = vi.spyOn(instance.linkedCasesStateEmitter, 'emit');

    expect(root.querySelector('#linked-cases-table')?.textContent).toContain('Proposed case links');
    expect(root.querySelector('#linked-cases-table')?.textContent).toContain('Proposed case');
    const changeLink = root.querySelector<HTMLAnchorElement>('#linked-cases-table .govuk-link');
    expect(changeLink?.textContent).toContain('Change');
    changeLink?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(service.editMode).toBe(true);
    expect(emit).toHaveBeenLastCalledWith({
      currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS,
      navigateToPreviousPage: true,
      navigateToNextPage: true
    });
    instance.next();
    expect(emit).toHaveBeenCalledWith({
      currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS,
      navigateToPreviousPage: false,
      navigateToNextPage: true
    });
    fixture.destroy();
  });

  it('renders the manage-links table without a Change action on the linked rows', async () => {
    const service = {
      linkedCases: [
        { caseReference: '1111', caseName: 'Retained case', reasons: [] as unknown[], unlink: false },
        { caseReference: '2222', caseName: 'Unlinked case', reasons: [] as unknown[], unlink: true }
      ],
      casesToUnlink: [] as string[], isLinkedCasesEventTrigger: false
    };
    const fixture = await renderCheckYourAnswers(service);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#cases-to-unlink-table')?.textContent).toContain('Unlinked case');
    expect(root.querySelector('#linked-cases-table')?.textContent).toContain('Linked cases');
    expect(root.querySelector('#linked-cases-table .govuk-link')).toBeNull();
    fixture.destroy();
  });

  it('uses the manage-links caption and keeps only selected unlink rows', () => {
    const retained = { caseReference: '1111', unlink: false };
    const removed = { caseReference: '2222', unlink: true };
    const instance = component({
      linkedCases: [retained, removed],
      casesToUnlink: [],
      isLinkedCasesEventTrigger: false
    });

    instance.ngOnInit();

    expect(instance.linkedCases).toEqual([retained]);
    expect(instance.casesToUnlink).toEqual([removed]);
    expect(instance.linkedCasesTableCaption).toBe('Linked cases');
  });

  it('marks edit mode and emits the previous-page navigation state', () => {
    const service = { linkedCases: [] as never[], casesToUnlink: [] as string[], isLinkedCasesEventTrigger: false, editMode: false };
    const instance = component(service);
    const emit = vi.spyOn(instance.linkedCasesStateEmitter, 'emit');

    instance.onChange();

    expect(service.editMode).toBe(true);
    expect(emit).toHaveBeenCalledWith({
      currentLinkedCasesPage: LinkedCasesPages.CHECK_YOUR_ANSWERS,
      navigateToPreviousPage: true,
      navigateToNextPage: true
    });
  });
});
