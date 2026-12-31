import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, Subscription } from 'rxjs';
import { CaseView, CaseField, CasesService, CaseLink, LinkReason } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Jurisdiction } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { LinkedCasesService } from '../../services/linked-cases.service';

interface LinkedCasesResponse {
  caseReference: string;
  caseName: string;
  caseType: string;
  caseTypeDescription: string;
  service: string;
  state: string;
  stateDescription: string;
  reasons: { value: LinkReason; sortOrder?: number }[];
}

@Component({
  selector: 'ccd-linked-cases-to-table',
  templateUrl: './linked-cases-to-table.component.html',
  styleUrls: ['./linked-cases-to-table.component.scss'],
  standalone: false
})
export class LinkedCasesToTableComponent implements OnInit, OnDestroy {

  private static readonly CASE_CONSOLIDATED_REASON_CODE = 'CLRC015';
  private static readonly CASE_PROGRESS_REASON_CODE = 'CLRC016';

  @Input()
  public caseField: CaseField;

  @Output()
  public notifyAPIFailure: EventEmitter<boolean> = new EventEmitter(false);
  public caseDetails: CaseView;
  public isLoaded: boolean;
  public linkedCasesFromResponse: LinkedCasesResponse[] = [];
  public caseId: string;
  public isServerError = false;
  public isServerReasonCodeError = false;
  public jurisdictionsResponse: Jurisdiction[] = [];
  private refreshSubscription: Subscription;
  private caseLookup: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly linkedCasesService: LinkedCasesService,
    private readonly casesService: CasesService) { }


  public ngOnInit(): void {
    this.caseId = this.route.snapshot && this.route.snapshot.data && this.route.snapshot.data.case.case_id;
    if (this.route.snapshot.data.case) {
      this.linkedCasesService.caseDetails = this.route.snapshot.data.case;
    }
    this.isServerReasonCodeError = this.linkedCasesService.isServerReasonCodeError;
    this.getAllLinkedCaseInformation();
    this.refreshSubscription = this.linkedCasesService.refreshRequests.subscribe(() => {
      this.isServerReasonCodeError = this.linkedCasesService.isServerReasonCodeError;
      this.getAllLinkedCaseInformation();
    });
  }

  public ngOnDestroy(): void {
    this.refreshSubscription?.unsubscribe();
    this.caseLookup?.unsubscribe();
  }

  public getCaseRefereneLink(caseRef: string): string {
    return caseRef.slice(this.caseId.length - 4);
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public sortLinkedCasesByReasonCode(searchCasesResponse: any[]): LinkedCasesResponse[] {
    const topLevelresultArray: LinkedCasesResponse[] = [];
    let secondLevelresultArray: LinkedCasesResponse[] = [];
    searchCasesResponse.forEach((item: LinkedCasesResponse) => {
      const reasons: unknown[] = item && item.reasons || [];
      const consolidatedStateReason = reasons.map(x => x).find(
        reason => reason === LinkedCasesToTableComponent.CASE_CONSOLIDATED_REASON_CODE
      );
      const progressedStateReason = reasons.map(x => x).find(
        reason => reason === LinkedCasesToTableComponent.CASE_PROGRESS_REASON_CODE
      );
      const arrayItem = { ...item };
      if (progressedStateReason) {
        topLevelresultArray.push(arrayItem);
      } else if (consolidatedStateReason) {
        secondLevelresultArray = [{ ...item }, ...secondLevelresultArray];
      } else {
        secondLevelresultArray.push({ ...item });
      }
    });
    return topLevelresultArray.concat(secondLevelresultArray);
  }

  public getAllLinkedCaseInformation(): void {
    this.caseLookup?.unsubscribe();
    this.isServerError = false;
    const searchCasesResponse: unknown[] = [];
    const isCaseLinksField = this.caseField?.id === 'caseLinks';
    const caseFieldValue = isCaseLinksField ? (this.caseField.value ?? []) : [];
    // Generate the list of observables
    caseFieldValue.forEach((fieldValue: { id: string }) => {
      if (fieldValue && fieldValue.id) {
        searchCasesResponse.push(this.casesService.getCaseViewV2(fieldValue.id));
      }
    });
    if (searchCasesResponse.length) {
      this.caseLookup = this.searchCasesByCaseIds(searchCasesResponse).subscribe((searchCases: unknown[]) => {
        let casesResponse: LinkedCasesResponse[] = [];
        searchCases.forEach((response: unknown) => {
          casesResponse.push(this.mapResponse(response));
        });
        casesResponse = this.sortReasonCodes(casesResponse);
        this.linkedCasesFromResponse = this.sortLinkedCasesByReasonCode(casesResponse);
        this.isLoaded = true;
        const caseLinks = this.linkedCasesFromResponse.map(item => {
          return {
            caseReference: item.caseReference,
            caseName: item.caseName,
            caseService: item.service,
            caseType: item.caseType,
            unlink: false,
            reasons: item.reasons && item.reasons.map(reason => {
              return {
                Reason: reason
              } as unknown as LinkReason;
            }),
          } as CaseLink;
        });
        this.linkedCasesService.initialCaseLinks = caseLinks;
        this.linkedCasesService.linkedCases = caseLinks;
        this.isServerError = false;
      },
      () => {
          this.isServerError = true;
          this.notifyAPIFailure.emit(true);
        }
      );
    } else {
      this.linkedCasesFromResponse = [];
      this.isLoaded = true;
      if (isCaseLinksField && caseFieldValue.length === 0) {
        this.linkedCasesService.caseFieldValue = caseFieldValue;
        this.linkedCasesService.initialCaseLinks = [];
        this.linkedCasesService.linkedCases = [];
      }
    }
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public sortReasonCodes(searchCasesResponse: any[]): LinkedCasesResponse[] {
    searchCasesResponse.forEach((item: LinkedCasesResponse & { sortOrder?: number }) => {
      if (item?.reasons?.length) {
        item.reasons.forEach((reason) => {
          reason.sortOrder = this.getReasonSortOrder(reason.value.Reason);
        });
        item.reasons = item.reasons.sort((a, b) => a.sortOrder - b.sortOrder);
        item.sortOrder = item.reasons[0].sortOrder;
      }
    });
    searchCasesResponse = searchCasesResponse?.sort((a, b) => a.sortOrder - b.sortOrder);
    return searchCasesResponse;
  }

  public getReasonSortOrder(reasonCode: string): number {
    if (reasonCode === LinkedCasesToTableComponent.CASE_PROGRESS_REASON_CODE) {
      return 1;
    } else if (reasonCode === LinkedCasesToTableComponent.CASE_CONSOLIDATED_REASON_CODE) {
      return 2;
    }
    return 3;
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public searchCasesByCaseIds(searchCasesResponse: any[]): Observable<unknown[]> {
    return forkJoin(searchCasesResponse);
  }

  public hasLeadCaseOrConsolidated(reasonCode: string): boolean {
    return reasonCode === LinkedCasesToTableComponent.CASE_PROGRESS_REASON_CODE ||
      reasonCode === LinkedCasesToTableComponent.CASE_CONSOLIDATED_REASON_CODE;
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public mapResponse(esSearchCasesResponse: any): LinkedCasesResponse {
    const caseInfo = this.caseField.value.find((item: { value?: { CaseReference?: string } }) => item.value && item.value.CaseReference === esSearchCasesResponse.case_id);
    return caseInfo && {
      caseReference: esSearchCasesResponse.case_id,
      caseName: this.linkedCasesService.getCaseName(esSearchCasesResponse),
      caseType: esSearchCasesResponse.case_type.name || '',
      caseTypeDescription: esSearchCasesResponse.case_type.description || '',
      service: esSearchCasesResponse.case_type && esSearchCasesResponse.case_type.jurisdiction.description || '',
      state: esSearchCasesResponse.state.name || '',
      stateDescription: esSearchCasesResponse.state.description || '',
      reasons: caseInfo?.value?.ReasonForLink
    } as LinkedCasesResponse;
  }
}
