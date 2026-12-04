import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/cases.service';
import { LinkedCasesState } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/domain';
import { LinkedCasesPages, LinkedCasesEventTriggers } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/enums';
import { WriteLinkedCasesFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/write-linked-cases-field.component';
import { CommonDataService } from '../../projects/core-lib/case/editor-source/lib/shared/services/common-data-service/common-data-service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';
import { afterEach, describe, expect, it } from 'vitest';
import { of } from 'rxjs';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';

export const registered = true;

@Component({ standalone: false, template: '<ccd-write-linked-cases-field [formGroup]="fieldForm" />' })
class LinkedCasesWriterHost {
  fieldForm = new FormGroup({ caseLinks: new FormControl([]) });
}

@Component({
  selector: 'ccd-linked-cases-before-you-start',
  standalone: false,
  template: '<button type="button" data-step="start" (click)="continue()">Continue linked cases</button>'
})
class BeforeYouStartHostChild {
  @Output() linkedCasesStateEmitter = new EventEmitter<LinkedCasesState>();

  continue(): void {
    this.linkedCasesStateEmitter.emit({
      currentLinkedCasesPage: LinkedCasesPages.BEFORE_YOU_START,
      navigateToNextPage: true
    });
  }
}

@Component({ selector: 'ccd-link-cases', standalone: false,
  template: '<button type="button" data-step="link" (click)="continue()">Add linked cases</button>' })
class LinkCasesHostChild {
  @Output() linkedCasesStateEmitter = new EventEmitter<LinkedCasesState>();
  continue(): void { this.linkedCasesStateEmitter.emit({ currentLinkedCasesPage: LinkedCasesPages.LINK_CASE, navigateToNextPage: true }); }
}

@Component({ selector: 'ccd-unlink-cases', standalone: false,
  template: '<button type="button" data-step="unlink" (click)="continue()">Remove linked cases</button>' })
class UnlinkCasesHostChild {
  @Output() linkedCasesStateEmitter = new EventEmitter<LinkedCasesState>();
  continue(): void { this.linkedCasesStateEmitter.emit({ currentLinkedCasesPage: LinkedCasesPages.UNLINK_CASE, navigateToNextPage: true }); }
}

type SerializedLink = {
  id: string;
  value: { CaseReference: string; CaseType: string; ReasonForLink: unknown[] };
};

function link(id: string, reason: string): SerializedLink {
  return { id, value: { CaseReference: id, CaseType: 'CIVIL', ReasonForLink: [{ id: `reason-${id}`, value: { Reason: reason } }] } };
}

let fixture: ComponentFixture<LinkedCasesWriterHost> | undefined;

afterEach(() => {
  fixture?.destroy();
  fixture?.nativeElement.remove();
  fixture = undefined;
  TestBed.resetTestingModule();
});

async function mount(options: { trigger: string; links: SerializedLink[]; remove?: string }) {
  const editForm = new FormGroup({
    data: new FormGroup({ caseLinks: new FormControl([]), otherField: new FormControl('Keep this value') })
  });
  const editData = new CaseEditDataService();
  editData.setCaseEditForm(editForm);
  editData.setCaseEventTriggerName(options.trigger);
  editData.setCaseDetails({
    case_id: 'CASE-123',
    case_type: { id: 'CIVIL', name: 'Civil', description: 'Civil', jurisdiction: { id: 'CIVIL', description: 'Civil' } },
    tabs: []
  } as Parameters<CaseEditDataService['setCaseDetails']>[0]);
  const linkedCases = {
    caseId: 'CASE-123',
    caseFieldValue: options.links,
    linkedCases: options.links.map(item => ({ caseReference: item.id, unlink: item.id === options.remove })),
    isLinkedCasesEventTrigger: options.trigger === LinkedCasesEventTriggers.LINK_CASES,
    cameFromFinalStep: false,
    cachedFieldValues: null as SerializedLink[] | null,
    editMode: false,
    getCaseName: () => 'Current case'
  };

  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [LinkedCasesWriterHost, WriteLinkedCasesFieldComponent, BeforeYouStartHostChild, LinkCasesHostChild, UnlinkCasesHostChild],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    providers: [
      MultipageComponentStateService,
      { provide: Router, useValue: { url: '/cases/case-details/civil/sample/CASE-123/trigger/link-cases', navigate: () => Promise.resolve(true) } },
      { provide: AbstractAppConfig, useValue: { getRDCommonDataApiUrl: () => '/refdata' } },
      { provide: CommonDataService, useValue: { getServiceOrgData: () => of([]), getRefData: () => of({ list_of_values: [] }) } },
      { provide: CasesService, useValue: { getCaseViewV2: () => of({ tabs: [] }) } },
      { provide: CaseEditDataService, useValue: editData },
      { provide: LinkedCasesService, useValue: linkedCases }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(LinkedCasesWriterHost);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const writer = fixture.debugElement.query(By.directive(WriteLinkedCasesFieldComponent)).componentInstance as WriteLinkedCasesFieldComponent;
  return { fixture, writer, linkedCases, editForm, editData };
}

describe('Linked cases writer public composition', () => {
  it('keeps page headings outside the writer when it initializes', async () => {
    const pageHeading = document.createElement('h1');
    pageHeading.className = 'govuk-heading-l';
    pageHeading.textContent = 'Page title';
    document.body.prepend(pageHeading);

    try {
      await mount({ trigger: LinkedCasesEventTriggers.LINK_CASES, links: [link('CASE-456', 'CLRC002')] });
      expect(pageHeading.isConnected).toBe(true);
      expect(pageHeading.textContent).toBe('Page title');
    } finally {
      pageHeading.remove();
    }
  });

  it('serializes selected links to the host field and submit form when the link-cases journey completes', async () => {
    const selected = [link('CASE-456', 'CLRC002'), link('CASE-789', 'CLRC003')];
    const { fixture: rendered, writer, editForm, editData } = await mount({ trigger: LinkedCasesEventTriggers.LINK_CASES, links: selected });
    const submittedForms: FormGroup[] = [];
    const subscription = editData.caseEditForm$.subscribe(form => { if (form) submittedForms.push(form); });

    (rendered.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-step="start"]')!.click();
    rendered.detectChanges();
    (rendered.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-step="link"]')!.click();
    rendered.detectChanges();

    expect(writer.formGroup.get('caseLinks')?.value).toEqual(selected);
    expect(editForm.get('data.caseLinks')?.value).toEqual(selected);
    expect(submittedForms).toEqual([editForm, editForm]);
    subscription.unsubscribe();
  });

  it('removes selected unlink cases from both form payloads while retaining the original values for recovery', async () => {
    const selected = [link('CASE-456', 'CLRC002'), link('CASE-789', 'CLRC003')];
    const { fixture: rendered, writer, linkedCases, editForm } = await mount({
      trigger: LinkedCasesEventTriggers.MANAGE_CASE_LINKS,
      links: selected,
      remove: 'CASE-789'
    });

    (rendered.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-step="start"]')!.click();
    rendered.detectChanges();
    (rendered.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-step="unlink"]')!.click();
    rendered.detectChanges();

    expect(writer.formGroup.get('caseLinks')?.value).toEqual([selected[0]]);
    expect(editForm.get('data.caseLinks')?.value).toEqual([selected[0]]);
    expect(linkedCases.caseFieldValue).toEqual([selected[0]]);
    expect(linkedCases.cachedFieldValues).toBe(selected);
  });
});
