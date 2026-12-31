import { AfterViewInit, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { AbstractAppConfig, CaseField, CaseTab } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CommonDataService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { LinkedCasesService } from './services/linked-cases.service';

@Component({
  selector: 'ccd-read-linked-cases-field',
  templateUrl: './read-linked-cases-field.component.html',
  styleUrls: ['./read-linked-cases-field.component.scss'],
  standalone: false
})
export class ReadLinkedCasesFieldComponent implements OnInit, AfterViewInit, OnDestroy {
  public caseField: CaseField;
  public reasonListLoaded = false;
  public reload = false;
  public serverError: { id: string, message: string } = null;
  public serverLinkedApiError: { id: string, message: string } = null;
  public isServerReasonCodeError = false;
  public isServerJurisdictionError = false;
  public isServerLinkedFromError = false;
  public isServerLinkedToError = false;
  private reasonCodeLookup: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly linkedCasesService: LinkedCasesService,
    private readonly appConfig: AbstractAppConfig,
    private readonly commonDataService: CommonDataService,
  ) { }

  public ngOnInit(): void {
    if (this.route.snapshot.data.case && this.route.snapshot.data.case.tabs) {
      const tabs = this.route.snapshot.data.case.tabs as CaseTab[];
      const tab = tabs?.filter(tabItem => tabItem.fields?.some(field => field.id === 'caseLinks'))[0];
      this.caseField = tab?.fields?.find(field => field.id === 'caseLinks');
    }
    this.isServerJurisdictionError = this.linkedCasesService.serverJurisdictionError || false;
    this.loadReasonCodes();
    this.serverLinkedApiError = {
      id: 'backendError', message: 'Some case information is not available at the moment'
    };
    this.serverError = {
      id: 'backendError', message: 'There has been a system error and your request could not be processed.'
    };
  }

  public ngAfterViewInit(): void {
    this.linkedCasesService.caseFieldValue = this.caseField?.value ?? [];
  }

  public ngOnDestroy(): void {
    this.reasonCodeLookup?.unsubscribe();
  }

  public reloadCurrentRoute(): void {
    this.isServerLinkedFromError = false;
    this.isServerLinkedToError = false;
    this.isServerReasonCodeError = false;
    this.linkedCasesService.isServerReasonCodeError = false;
    this.linkedCasesService.serverLinkedApiError = null;

    // The tab is already active, so navigating to the same URL can be skipped by
    // Angular. Ask the mounted tables to rerun their data requests instead.
    this.linkedCasesService.requestRefresh();
    this.loadReasonCodes();
  }

  private loadReasonCodes(): void {
    this.reasonCodeLookup?.unsubscribe();
    const reasonCodeAPIurl = `${this.appConfig.getRDCommonDataApiUrl()}/lov/categories/CaseLinkingReasonCode`;
    this.reasonCodeLookup = this.commonDataService.getRefData(reasonCodeAPIurl).subscribe({
      next: reasons => {
        this.reasonListLoaded = true;
        this.isServerReasonCodeError = false;
        this.linkedCasesService.isServerReasonCodeError = false;
        this.linkedCasesService.linkCaseReasons = reasons.list_of_values.sort((a, b) => (a.value_en > b.value_en) ? 1 : -1);
      },
      error: () => {
        this.isServerReasonCodeError = true;
        this.linkedCasesService.isServerReasonCodeError = true;
      }
    });
  }

  // Retain the Toolkit event-handler signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any
  public getFailureLinkedToNotification(_evt: any): void {
    this.isServerLinkedToError = true;
  }

  // Retain the Toolkit event-handler signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any
  public getFailureLinkedFromNotification(_evt: any): void {
    this.isServerLinkedFromError = true;
  }
}
