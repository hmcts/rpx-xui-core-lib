import { CommonModule } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CaseChallengedAccessSuccessComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-viewer/case-challenged-access-success/case-challenged-access-success.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform { transform(value: string): string { return value; } }

describe('Challenged access success page', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, RouterTestingModule],
      declarations: [CaseChallengedAccessSuccessComponent, TranslateStub],
      providers: [{ provide: ActivatedRoute, useValue: { snapshot: { params: { cid: '123', jurisdiction: 'DIVORCE', caseType: 'FinancialRemedy' } } } }]
    }).compileComponents();
  });

  it('renders the case reference from the success route', () => {
    const fixture = TestBed.createComponent(CaseChallengedAccessSuccessComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.govuk-panel__body')?.textContent).toContain('123');
    fixture.destroy();
  });

  it('links to the case file using the route jurisdiction, case type and reference', () => {
    const fixture = TestBed.createComponent(CaseChallengedAccessSuccessComponent);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a');
    expect(link?.textContent).toContain('View case file');
    expect(link?.getAttribute('href')).toBe('/cases/case-details/DIVORCE/FinancialRemedy/123');
    fixture.destroy();
  });
});
