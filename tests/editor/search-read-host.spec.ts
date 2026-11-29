import { Component, ErrorHandler, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldReadComponent, FieldReadModule, READ_FIELD_RESOLVER, ReadFieldResolver
} from '@hmcts/rpx-xui-core-lib/case/read-fields';

@Component({ template: '{{ caseField.value }}' })
class ResolvedField { public caseField: CaseField; }

function field(id: string): CaseField {
  return Object.assign(new CaseField(), { id, value: id, metadata: true, field_type: { id: 'Text', type: 'Text' } });
}

async function reader(resolve: ReadFieldResolver['resolve']) {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule, ResolvedField],
    providers: [{ provide: READ_FIELD_RESOLVER, useValue: { resolve } }]
  }).compileComponents();
  return TestBed.createComponent(FieldReadComponent);
}

describe('Scoped field read resolution', () => {
  it('discards an older delayed read when a surviving table cell receives another field', async () => {
    let completeOld: (component: Type<unknown>) => void;
    const pending = new Promise<Type<unknown>>(resolve => completeOld = resolve);
    const resolve = vi.fn((input: CaseField) => input.id === 'first' ? pending : ResolvedField);
    const fixture = await reader(resolve);
    fixture.componentRef.setInput('caseField', field('first'));
    fixture.detectChanges();
    await Promise.resolve();
    expect(resolve).toHaveBeenCalledTimes(1);
    const next = field('second');
    fixture.componentRef.setInput('caseField', next);
    fixture.detectChanges();
    await Promise.resolve();
    completeOld(ResolvedField);
    await pending;
    fixture.detectChanges();
    const children = fixture.debugElement.queryAll(By.directive(ResolvedField));
    expect(children).toHaveLength(1);
    expect(children[0].componentInstance.caseField).toBe(next);
  });

  it('forwards an active rejected read and ignores a rejection after disposal', async () => {
    let rejectRead: (error: Error) => void;
    const fixture = await reader(() => new Promise((_resolve, reject) => rejectRead = reject));
    const handler = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError').mockImplementation(() => undefined);
    fixture.componentRef.setInput('caseField', field('active'));
    fixture.detectChanges();
    await Promise.resolve();
    const error = new Error('Missing reader chunk');
    rejectRead(error);
    await vi.waitFor(() => expect(handler).toHaveBeenCalledExactlyOnceWith(error));
    fixture.componentRef.setInput('caseField', field('discarded'));
    fixture.detectChanges();
    await Promise.resolve();
    fixture.destroy();
    rejectRead(new Error('Discarded read'));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
