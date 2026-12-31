import { Injectable } from '@angular/core';
import { plainToClassFromExist } from 'class-transformer';
import { BehaviorSubject } from 'rxjs';
import { map } from 'rxjs/operators';
import { CaseTab } from '../../../domain/case-view/case-tab.model';
import { CaseView } from '../../../domain/case-view/case-view.model';
import type { CaseField } from '../../../domain/definition/case-field.model';
import { CasesService } from './cases.service';

@Injectable()
export class CaseNotifier {
    public static readonly CASE_NAME = 'caseNameHmctsInternal';
    public static readonly CASE_LOCATION = 'caseManagementLocation';
    private readonly caseViewSource: BehaviorSubject<CaseView> = new BehaviorSubject<CaseView>(new CaseView());
    public caseView = this.caseViewSource.asObservable();
    public cachedCaseView: CaseView;

    constructor(private readonly casesService: CasesService) {}

    public removeCachedCase() {
      this.cachedCaseView = null;
    }

    public announceCase(c: CaseView) {
      this.caseViewSource.next(c);
    }
    public fetchAndRefresh(cid: string) {
      return this.casesService
        .getCaseViewV2(cid)
        .pipe(
          map(caseView => {
            this.cachedCaseView = plainToClassFromExist(new CaseView(), caseView);
            this.setBasicFields(this.cachedCaseView.tabs);
            this.announceCase(this.cachedCaseView);
            return this.cachedCaseView;
          }),
        );
    }

    public setBasicFields(tabs: CaseTab[]): void {
      let caseName: CaseField | undefined;
      let caseLocation: CaseField | undefined;
      for (const tab of tabs) {
        // A later tab overrides only the fields it contains, including an explicit null value.
        caseName = tab.fields.find(field => field.id === CaseNotifier.CASE_NAME) ?? caseName;
        caseLocation = tab.fields.find(field => field.id === CaseNotifier.CASE_LOCATION) ?? caseLocation;
      }
      if (caseName || caseLocation) {
        this.cachedCaseView.basicFields = {
          caseNameHmctsInternal: caseName ? caseName.value : null,
          caseManagementLocation: caseLocation ? caseLocation.value : null
        };
      }
    }
}
