import { CommonModule } from '@angular/common';
import { Component, Input, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CasePrinterComponent, PrintUrlPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseNotifier, CasesService, CasePrintDocument, CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AlertService } from '../../projects/core-lib/case/editor-source/lib/shared/services/alert/alert.service';
import { BehaviorSubject, of } from 'rxjs';

@Component({ selector: 'ccd-case-header', template: '<output data-testid="printed-case-id">{{caseDetails?.case_id}}</output>', standalone: false })
class CaseHeaderHost {
  @Input() caseDetails?: CaseView;
}

@Pipe({ name: 'rpxTranslate', standalone: false })
class PrintPageTranslatePipe implements PipeTransform {
  transform(value: string): string { return value; }
}

export async function createCasePrinterHost(): Promise<void> {
  TestBed.resetTestingModule();
  const caseView = Object.assign(new CaseView(), { case_id: 'case-print-123' });
  const documents: CasePrintDocument[] = [
    { name: 'Final order', type: 'application/pdf', url: 'https://print.example.test/jurisdictions/TEST/case-types/Test1/cases/case-print-123/documents/final-order.pdf' },
    { name: 'Evidence photo', type: 'image/jpeg', url: 'https://print.example.test/jurisdictions/TEST/case-types/Test1/cases/case-print-123/documents/evidence.jpg' }
  ];

  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CasePrinterComponent, PrintUrlPipe, CaseHeaderHost, PrintPageTranslatePipe],
    providers: [
      { provide: CaseNotifier, useValue: { caseView: new BehaviorSubject(caseView) } },
      { provide: CasesService, useValue: { getPrintDocuments: () => of(documents) } },
      { provide: AlertService, useValue: { error: (): void => undefined } },
      { provide: AbstractAppConfig, useValue: { getPrintServiceUrl: () => '/print' } }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(CasePrinterComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}
