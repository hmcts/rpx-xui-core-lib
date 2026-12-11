import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { By } from '@angular/platform-browser';
import { HttpError } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { CallbackErrorsComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/error/callback-errors.component';
import { CallbackErrorsContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/error/domain/error-context';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  public transform(value: string): string { return value; }
}

const triggerTextIgnore = 'Ignore Warnings and Submit test';
const triggerTextContinue = 'Submit test';

interface Host {
  fixture: ComponentFixture<CallbackErrorsComponent>;
  component: CallbackErrorsComponent;
  source: Subject<HttpError>;
  contexts: CallbackErrorsContext[];
}

async function createHost(initialError?: HttpError): Promise<Host> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [CallbackErrorsComponent, TranslateStub]
  }).compileComponents();

  const fixture = TestBed.createComponent(CallbackErrorsComponent);
  const component = fixture.componentInstance;
  const source = new Subject<HttpError>();
  const contexts: CallbackErrorsContext[] = [];
  component.triggerTextIgnore = triggerTextIgnore;
  component.triggerTextContinue = triggerTextContinue;
  component.callbackErrorsSubject = source;
  component.callbackErrorsContext.subscribe(context => contexts.push(context));
  component.error = initialError;
  fixture.detectChanges();
  return { fixture, component, source, contexts };
}

function error(details: Partial<HttpError>): HttpError {
  return Object.assign(new HttpError(), details);
}

function expectedContext(ignoreWarning: boolean, eventId?: string): CallbackErrorsContext {
  return Object.assign(new CallbackErrorsContext(), {
    ignoreWarning,
    triggerText: ignoreWarning ? triggerTextIgnore : triggerTextContinue,
    eventId
  });
}

describe('Migrated CallbackErrorsComponent Toolkit parity', () => {
  it('selects the ignore-warning action for warning-only responses', async () => {
    const host = await createHost();
    host.source.next(error({ callbackErrors: [], callbackWarnings: ['first warning', 'second warning'] }));

    expect(host.contexts).toEqual([expectedContext(true)]);
  });

  it('keeps the continue action when warnings and callback errors are both present', async () => {
    const host = await createHost();
    host.source.next(error({ callbackErrors: ['callback error'], callbackWarnings: ['callback warning'] }));

    expect(host.contexts).toEqual([expectedContext(false)]);
  });

  it('keeps the continue action for callback errors without warnings', async () => {
    const host = await createHost();
    host.source.next(error({ callbackErrors: ['first error', 'second error'], callbackWarnings: [] }));

    expect(host.contexts).toEqual([expectedContext(false)]);
  });

  it('renders each callback warning in the warning summary', async () => {
    const host = await createHost(error({ callbackErrors: [], callbackWarnings: ['first warning', 'second warning'] }));

    const summary = host.fixture.debugElement.query(By.css('.error-summary'));
    const warnings = summary.query(By.css('#warnings')).nativeElement as HTMLElement;
    expect(Array.from(warnings.querySelectorAll('li')).map(item => item.textContent?.trim()))
      .toEqual(['first warning', 'second warning']);
  });

  it('renders each callback error in the error summary', async () => {
    const host = await createHost(error({ callbackErrors: ['first error', 'second error'], callbackWarnings: [] }));

    const summary = host.fixture.debugElement.query(By.css('.error-summary'));
    const errors = summary.query(By.css('#errors')).nativeElement as HTMLElement;
    expect(Array.from(errors.querySelectorAll('li')).map(item => item.textContent?.trim()))
      .toEqual(['first error', 'second error']);
  });

  it('emits a non-ignorable context for field errors with empty callback lists', async () => {
    const host = await createHost();
    const received = error({
      callbackErrors: [],
      callbackWarnings: [],
      details: { field_errors: [{ field: 'name' }] }
    });
    host.source.next(received);

    expect(host.component.error).toBe(received);
    expect(host.contexts).toEqual([expectedContext(false)]);
  });

  it('propagates the event ID from error details', async () => {
    const host = await createHost();
    host.source.next(error({
      callbackErrors: ['callback error'],
      callbackWarnings: [],
      details: { eventId: 'event-1234' }
    }));

    expect(host.contexts).toEqual([expectedContext(false, 'event-1234')]);
  });

  it('emits a non-ignorable context for invalid field data without callback messages', async () => {
    const host = await createHost();
    host.source.next(error({ details: { field_errors: ['first field error', 'second field error'] } }));

    expect(host.contexts).toEqual([expectedContext(false)]);
  });

  it('retains an empty response without emitting a callback context', async () => {
    const host = await createHost();
    const received = error({ details: {} });
    host.source.next(received);

    expect(host.component.error).toBe(received);
    expect(host.contexts).toEqual([]);
  });
});
