import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { CaseView, CaseField, CasesService, CaseLinkResponse, LinkedCasesResponse } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { LovRefDataModel } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { LinkedCasesService } from '../../services/linked-cases.service';

@Component({
  selector: 'ccd-linked-cases-from-table',
  templateUrl: './linked-cases-from-table.component.html',
  styleUrls: ['./linked-cases-from-table.component.scss'],
  standalone: false
})

export class LinkedCasesFromTableComponent implements OnInit, OnDestroy {
  private static readonly CASE_NAME_MISSING_TEXT = 'Case name missing';
  private static readonly CASE_CONSOLIDATED_REASON_CODE = 'CLRC015';
  private static readonly CASE_PROGRESS_REASON_CODE = 'CLRC016';

  @Input()
  public caseField: CaseField;

  @Output()
  public notifyAPIFailure: EventEmitter<boolean> = new EventEmitter(false);
  public caseDetails: CaseView;
  public parentUrl: string;
  public isLoaded: boolean;
  public getLinkedCasesResponse: CaseLinkResponse[];
  public linkedCaseReasons: LovRefDataModel[];

  public caseId: string;
  public showHideLinkText = 'Show';
  public noLinkedCases = true;
  public isServerError = false;
  public isServerReasonCodeError = false;
  private refreshSubscription: Subscription;
  private caseLookup: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly casesService: CasesService,
    private readonly linkedCasesService: LinkedCasesService,
    ) {
  }


  public ngOnInit(): void {
    this.fetchPageData();
    if (this.route.snapshot.data.case) {
      this.linkedCasesService.caseDetails = this.route.snapshot.data.case;
    }
    this.isServerReasonCodeError = this.linkedCasesService.isServerReasonCodeError;
    this.refreshSubscription = this.linkedCasesService.refreshRequests.subscribe(() => {
      this.isServerReasonCodeError = this.linkedCasesService.isServerReasonCodeError;
      this.fetchPageData();
    });
  }

  public ngOnDestroy(): void {
    this.refreshSubscription?.unsubscribe();
    this.caseLookup?.unsubscribe();
  }

  public fetchPageData() {
    this.caseLookup?.unsubscribe();
    this.caseId = this.route.snapshot.data.case.case_id;
    this.isServerError = false;
    this.caseLookup = this.getLinkedCases().subscribe({
      next: response => {
        this.isServerError = false;
        this.getLinkedCasesResponse = response.linkedCases && response.linkedCases.map(item => {
          const mappedCasetype = this.mapLookupIDToValueFromJurisdictions('CASE_TYPE', item.ccdCaseType);
          const mappedCasetypeDescription = this.mapLookupIDToValueFromJurisdictions('CASE_TYPE_DESCRIPTION', item.ccdCaseType);
          const mappedCaseState = this.mapLookupIDToValueFromJurisdictions('STATE', item.state);
          const mappedCaseStateDescription = this.mapLookupIDToValueFromJurisdictions('STATE_DESCRIPTION', item.state);
          const mappedCaseService = this.mapLookupIDToValueFromJurisdictions('JURISDICTION', item.ccdJurisdiction);
          return {
            ...item,
            ccdCaseType: mappedCasetype,
            ccdCaseTypeDescription: mappedCasetypeDescription,
            ccdJurisdiction: mappedCaseService,
            state: mappedCaseState,
            stateDescription: mappedCaseStateDescription,
            caseNameHmctsInternal: item.caseNameHmctsInternal || LinkedCasesFromTableComponent.CASE_NAME_MISSING_TEXT,
            linkDetails: item.linkDetails
          } as CaseLinkResponse;
        });
        this.noLinkedCases = !response.linkedCases || !response.linkedCases.length;
      },
      error: () => {
        this.isServerError = true;
        this.notifyAPIFailure.emit(true);
      }
    });
  }

  public getLinkedCases(): Observable<LinkedCasesResponse> {
    return this.casesService.getLinkedCases(this.caseId);
  }

  // Preserve the Toolkit public type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public mapLookupIDToValueFromJurisdictions(fieldName: string, fieldValue: any): string {
    return this.linkedCasesService.mapLookupIDToValueFromJurisdictions(fieldName, fieldValue);
  }

  public getCaseReferenceLink(caseRef: string): string {
    return caseRef.slice(this.caseId.length - 4);
  }

  public hasLeadCaseOrConsolidated(reasonCode: string): boolean {
    return reasonCode === LinkedCasesFromTableComponent.CASE_PROGRESS_REASON_CODE ||
      reasonCode === LinkedCasesFromTableComponent.CASE_CONSOLIDATED_REASON_CODE;
  }

  public onClick(): void {
    this.showHideLinkText = this.showHideLinkText === 'Show'
      ? 'Hide'
      : 'Show';
  }
}
