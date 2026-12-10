import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { CaseView, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LinkCasesComponent, MultipageComponentStateService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { LinkedCasesReasonPipesModule, LinkedCasesService } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { SearchService } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { of, throwError } from 'rxjs';

const relatedCase = {
  case_id: '2222333344445555',
  case_type: { id: 'TestCase', name: 'Test case', description: 'Test case', jurisdiction: { description: 'Test service' } },
  state: { name: 'Open', description: 'Open' },
  tabs: [{ fields: [{ id: 'caseNameHmctsInternal', value: 'Related evidence case' }] }]
};

@Component({
  standalone: false,
  template: `<ccd-link-cases (linkedCasesStateEmitter)="state = $event" />`
})
class LinkedCaseWriterHost {
  state: unknown = null;
  constructor(public service: LinkedCasesService) {
    service.caseId = '1111222233334444';
    service.caseName = 'Current case';
    service.linkCaseReasons = [
      { key: 'CLRC015', value_en: 'Case consolidated' },
      { key: 'CLRC099', value_en: 'Other' }
    ] as typeof service.linkCaseReasons;
  }
}

let host: LinkedCaseWriterHost;
let lookups: string[];

export async function createLinkedCaseWriterHost() {
  TestBed.resetTestingModule();
  lookups = [];
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, CaseReferenceModule, LinkedCasesReasonPipesModule],
    declarations: [LinkCasesComponent, LinkedCaseWriterHost],
    providers: [
      LinkedCasesService,
      MultipageComponentStateService,
      { provide: SearchService, useValue: {} },
      { provide: JurisdictionService, useValue: { getJurisdictions: () => of([]) } },
      { provide: CasesService, useValue: { getCaseViewV2: (ref: string) => {
        lookups.push(ref);
        return ref === relatedCase.case_id ? of(relatedCase as unknown as CaseView) : throwError(() => ({ status: 404 }));
      } } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(LinkedCaseWriterHost);
  host = fixture.componentInstance;
  document.body.appendChild(fixture.nativeElement);
  fixture.autoDetectChanges();
}

export function readLinkedCaseWriterState() {
  return { event: host.state, payload: host.service.caseFieldValue, lookups };
}
