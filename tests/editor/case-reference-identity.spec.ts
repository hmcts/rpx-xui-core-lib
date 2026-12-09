import { describe, expect, it } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CaseReferenceModule, CaseReferencePipe as CoreReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { CaseReferencePipe as EditorReferencePipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/case-reference/case-reference.pipe';
import { PipesModule } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/pipes.module';

export const registered = true;

@Component({ template: '{{ reference | ccdCaseReference }}', standalone: true, imports: [PipesModule, CaseReferenceModule] })
class ReferenceHost { reference = '1234567890123456'; }

describe('Case reference shared identity', () => {
  it('uses the same pipe class across editor and Core entry points', () => {
    expect(EditorReferencePipe).toBe(CoreReferencePipe);
  });
  it('formats reference text while preserving route paths and markdown destinations', () => {
    const pipe = new CoreReferencePipe();
    const first = '1234567890123456';
    const second = '1111222233334444';
    expect(pipe.transform('/case/' + first)).toBe('/case/' + first);
    const input = '[Case ' + first + '](/case/' + first + ') and ' + second;
    expect(pipe.transform(input)).toBe('[Case 1234-5678-9012-3456](/case/' + first + ') and 1111-2222-3333-4444');
  });

  it('renders both formatted references and drafts with both modules imported', async () => {
    await TestBed.configureTestingModule({ imports: [ReferenceHost] }).compileComponents();
    const fixture = TestBed.createComponent(ReferenceHost);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const renderedReference = () => (fixture.nativeElement as HTMLElement).textContent?.trim();
    expect(renderedReference()).toBe('1234-5678-9012-3456');
    fixture.componentInstance.reference = 'DRAFT123456789';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(renderedReference()).toBe('DRAFT');
  });
});
