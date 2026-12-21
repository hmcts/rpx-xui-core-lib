import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { CaseView, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseHeaderComponent, QueryCaseDetailsHeaderComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseReferenceModule, CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import {
  FieldReadModule, MarkdownComponent, PlaceholderService, provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { describe, expect, it } from 'vitest';


export const registered = true;

@Component({
  selector: 'ccd-label-field',
  template: '<span class="case-title-value">{{ caseField.label }}</span>',
  standalone: false
})
class CaseHeaderLabelHost {
  @Input() caseField: { label: string };
  @Input() caseFields: unknown[];
  @Input() labelCanBeTranslated: boolean;
}

@Component({
  selector: 'case-header-parity-host',
  template: '<ccd-case-header [caseDetails]="caseDetails"></ccd-case-header>',
  standalone: false
})
class CaseHeaderParityHost {
  caseDetails: CaseView;
}

@Component({
  selector: 'query-case-details-header-parity-host',
  template: '<ccd-query-case-details-header [caseDetails]="caseDetails"></ccd-query-case-details-header>',
  standalone: false
})
class QueryCaseDetailsHeaderParityHost {
  caseDetails: CaseView;
}

function caseView(titleDisplay: string): CaseView {
  return {
    case_id: '1234567890123456',
    state: { id: 'Open', name: 'Open', title_display: titleDisplay },
    tabs: [],
    metadataFields: []
  } as CaseView;
}

async function renderCaseHeader(titleDisplay = '') {
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CaseHeaderComponent, CaseReferencePipe, CaseHeaderLabelHost, CaseHeaderParityHost]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseHeaderParityHost);
  fixture.componentInstance.caseDetails = caseView(titleDisplay);
  fixture.detectChanges();
  return fixture;
}

async function renderQueryCaseDetailsHeader(titleDisplay: string) {
  const language$ = new BehaviorSubject('en');
  await TestBed.configureTestingModule({
    imports: [CommonModule, FieldReadModule, CaseReferenceModule],
    declarations: [QueryCaseDetailsHeaderComponent, QueryCaseDetailsHeaderParityHost],
    providers: [
      provideRouter([]),
      provideCoreMarkdown(),
      FieldsUtils,
      PlaceholderService,
      { provide: RpxTranslatePipe, useValue: { transform: (value: string) => value } },
      {
        provide: RpxTranslationService,
        useValue: {
          language: 'en',
          language$,
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value)
        }
      }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(QueryCaseDetailsHeaderParityHost);
  fixture.componentInstance.caseDetails = caseView(titleDisplay);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

async function renderCaseHeaderWithMarkdown(titleDisplay: string) {
  const language$ = new BehaviorSubject('en');
  await TestBed.configureTestingModule({
    imports: [CommonModule, FieldReadModule, CaseReferenceModule],
    declarations: [CaseHeaderComponent, CaseHeaderParityHost],
    providers: [
      provideRouter([]), provideCoreMarkdown(), FieldsUtils, PlaceholderService,
      { provide: RpxTranslatePipe, useValue: { transform: (value: string) => value } },
      {
        provide: RpxTranslationService,
        useValue: {
          language: 'en', language$,
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value)
        }
      }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseHeaderParityHost);
  fixture.componentInstance.caseDetails = caseView(titleDisplay);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('CaseHeader standalone rendering parity', () => {
  it('creates the standalone CaseHeader component', async () => {
    const fixture = await renderCaseHeader();

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders the formatted case reference when title display is empty', async () => {
    const fixture = await renderCaseHeader();

    expect(fixture.nativeElement.querySelector('.heading-h1')?.textContent.trim()).toBe('#1234-5678-9012-3456');
  });

  it('passes the configured title display to the label field', async () => {
    const fixture = await renderCaseHeader('Synthetic case title');
    const title = fixture.nativeElement.querySelector('.case-title-value');

    expect(title).not.toBeNull();
    expect(title.textContent.trim()).toBe('Synthetic case title');
  });

  it('renders the configured title through the real Markdown child', async () => {
    const fixture = await renderCaseHeaderWithMarkdown('Title');
    const markdown = fixture.debugElement.query(By.directive(MarkdownComponent));

    expect(fixture.nativeElement.querySelector('ccd-case-header ccd-label-field dl > dt > ccd-markdown')).not.toBeNull();
    expect(markdown.componentInstance.content).toBe('Title');
    expect(fixture.nativeElement.querySelector('ccd-case-header ccd-label-field dl > dt > ccd-markdown markdown')?.textContent.trim()).toBe('Title');
  });
});

describe('QueryCaseDetailsHeader case reference rendering', () => {
  it('renders the formatted case reference when the query case title is empty', async () => {
    const fixture = await renderQueryCaseDetailsHeader('');
    const header = fixture.nativeElement.querySelector('ccd-query-case-details-header');

    expect(header.querySelector('h1')?.textContent.trim()).toBe('#1234-5678-9012-3456');
    expect(header.querySelector('ccd-label-field')).toBeNull();
  });
});

describe('QueryCaseDetailsHeader standalone rendering parity', () => {
  it('renders the configured title through the public wrapper', async () => {
    const fixture = await renderQueryCaseDetailsHeader('Title');
    const markdown = fixture.debugElement.query(By.directive(MarkdownComponent));

    expect(fixture.nativeElement.querySelector('ccd-query-case-details-header ccd-label-field ccd-markdown')).not.toBeNull();
    expect(markdown.componentInstance.content).toBe('Title');
    expect(fixture.nativeElement
      .querySelector('ccd-query-case-details-header ccd-label-field ccd-markdown markdown')?.textContent.trim()).toBe('Title');
  });
});
