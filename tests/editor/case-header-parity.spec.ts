import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseHeaderComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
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

async function renderCaseHeader(titleDisplay = '') {
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CaseHeaderComponent, CaseReferencePipe, CaseHeaderLabelHost, CaseHeaderParityHost]
  }).compileComponents();

  const fixture = TestBed.createComponent(CaseHeaderParityHost);
  fixture.componentInstance.caseDetails = {
    case_id: '1234567890123456',
    state: { id: 'Open', name: 'Open', title_display: titleDisplay },
    tabs: [],
    metadataFields: []
  } as CaseView;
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
});
