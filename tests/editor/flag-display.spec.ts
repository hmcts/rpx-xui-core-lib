import { describe, expect, it } from 'vitest';
import { FlagFieldDisplayPipe } from '@hmcts/rpx-xui-core-lib/case/flags-read';
import { UpdateFlagTitleDisplayPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/pipes/update-flag-title-display.pipe';
import { LanguageInterpreterDisplayPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/pipes/language-interpreter-display.pipe';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, type Subscribable } from 'rxjs';

export const registered = true;

function createFlagDisplayPipe(language$ = new BehaviorSubject('en')): FlagFieldDisplayPipe {
  return TestBed.runInInjectionContext(() => new FlagFieldDisplayPipe(
    { language$ } as unknown as ConstructorParameters<typeof FlagFieldDisplayPipe>[0],
    { markForCheck() {} } as unknown as ConstructorParameters<typeof FlagFieldDisplayPipe>[1]
  ));
}

describe('Flag display migration contract', () => {
  it('switches languages and falls back when a translation is absent', () => {
    const language$ = new BehaviorSubject('en');
    const pipe = createFlagDisplayPipe(language$);
    const value = { flagCode: 'F', name: 'English', name_cy: 'Cymraeg' };
    expect(pipe.transform(value, 'name')).toBe('English');
    language$.next('cy');
    expect(pipe.transform(value, 'name')).toBe('Cymraeg');
    const fallback = { flagCode: 'G', name: 'Fallback', name_cy: '' };
    expect(pipe.transform(fallback, 'name')).toBe('Fallback');
    expect(pipe.transform({ flagCode: 'OTHER', otherDescription: 'English description' }, 'otherDescription'))
      .toBe('English description');
    pipe.ngOnDestroy();
  });

  it('switches between an observable and a subscribable and disposes the previous source', () => {
    const pipe = createFlagDisplayPipe();
    const first = new BehaviorSubject('first');
    const second = new BehaviorSubject('second');
    const subscribable: Subscribable<string> = {
      subscribe: observer => second.subscribe(observer)
    };

    expect(pipe.transform(first)).toBe('first');
    expect(first.observed).toBe(true);
    first.next('updated');
    expect(pipe.transform(first)).toBe('updated');
    expect(pipe.transform(subscribable)).toBe('second');
    expect(first.observed).toBe(false);
    expect(second.observed).toBe(true);
    pipe.ngOnDestroy();
    expect(second.observed).toBe(false);
  });

  it('returns the resolved value of a non-Promise thenable', async () => {
    const pipe = createFlagDisplayPipe();
    const promise = Promise.resolve('resolved');
    const thenable: PromiseLike<string> = { then: promise.then.bind(promise) };

    expect(pipe.transform(thenable)).toBeNull();
    await promise;
    expect(pipe.transform(thenable)).toBe('resolved');
    pipe.ngOnDestroy();
  });

  it('ignores a pending thenable after switching to a translated field', async () => {
    const pipe = createFlagDisplayPipe(new BehaviorSubject('cy'));
    let resolvePending!: (value: string) => void;
    const pending = new Promise<string>(resolve => { resolvePending = resolve; });
    let subscribed = false;
    const thenable: PromiseLike<string> = {
      then: (onFulfilled, onRejected) => {
        subscribed = true;
        return pending.then(onFulfilled, onRejected);
      }
    };
    const flag = { flagCode: 'F', name: 'English', name_cy: 'Cymraeg' };

    expect(pipe.transform(thenable)).toBeNull();
    expect(subscribed).toBe(true);
    expect(pipe.transform(flag, 'name')).toBe('Cymraeg');
    resolvePending('stale');
    await pending;
    expect(pipe.transform(flag, 'name')).toBe('Cymraeg');
    pipe.ngOnDestroy();
  });

  it('clears the active translation for null and undefined inputs', () => {
    const language$ = new BehaviorSubject('en');
    const pipe = createFlagDisplayPipe(language$);
    const flag = { flagCode: 'F', name: 'English' };

    expect(pipe.transform(null)).toBeNull();
    expect(pipe.transform(undefined)).toBeNull();

    expect(pipe.transform(flag, 'name')).toBe('English');
    expect(language$.observed).toBe(true);
    expect(pipe.transform(null)).toBeNull();
    expect(language$.observed).toBe(false);
    expect(pipe.transform(flag, 'name')).toBe('English');
    expect(language$.observed).toBe(true);
    expect(pipe.transform(undefined)).toBeNull();
    expect(language$.observed).toBe(false);
    pipe.ngOnDestroy();
  });

  it('clears missing fields and switches between async and cached bilingual values', () => {
    const language$ = new BehaviorSubject('en');
    const pipe = createFlagDisplayPipe(language$);
    const flag = { flagCode: 'F', name: 'English', name_cy: 'Cymraeg' };
    const asyncValue = new BehaviorSubject('async');

    expect(pipe.transform(flag, 'name')).toBe('English');
    expect(pipe.transform(flag, 'missing')).toBeNull();
    expect(language$.observed).toBe(false);
    expect(pipe.transform(asyncValue)).toBe('async');
    expect(asyncValue.observed).toBe(true);
    expect(pipe.transform(flag, 'name')).toBe('English');
    expect(asyncValue.observed).toBe(false);
    language$.next('cy');
    expect(pipe.transform(flag, 'name')).toBe('Cymraeg');
    expect(pipe.transform(asyncValue)).toBe('async');
    expect(asyncValue.observed).toBe(true);
    expect(language$.observed).toBe(false);
    expect(pipe.transform(null)).toBeNull();
    expect(asyncValue.observed).toBe(false);
    expect(pipe.transform(asyncValue)).toBe('async');
    expect(asyncValue.observed).toBe(true);
    expect(pipe.transform(flag, 'missing')).toBeNull();
    expect(asyncValue.observed).toBe(false);
    pipe.ngOnDestroy();
  });

  it('shows interpreter language in the selected language with fallback', () => {
    const language$ = new BehaviorSubject('cy');
    const pipe = TestBed.runInInjectionContext(() => new LanguageInterpreterDisplayPipe({ language$ } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[0], { markForCheck() {} } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[1]));
    const value = { key: 'lang', value: 'English', value_cy: 'Cymraeg' };
    expect(pipe.transform(value)).toBe('Cymraeg');
    language$.next('en');
    expect(pipe.transform(value)).toBe('English');
    const fallback = { key: 'fallback', value: 'Fallback', value_cy: '' };
    language$.next('cy');
    const fallbackPipe = TestBed.runInInjectionContext(() => new LanguageInterpreterDisplayPipe({ language$ } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[0], { markForCheck() {} } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[1]));
    expect(fallbackPipe.transform(fallback)).toBe('Fallback');
    fallbackPipe.ngOnDestroy();
    pipe.ngOnDestroy();
  });

  it('updates when an existing interpreter pipe receives a different language', () => {
    const language$ = new BehaviorSubject('en');
    const pipe = TestBed.runInInjectionContext(() => new LanguageInterpreterDisplayPipe({ language$ } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[0], { markForCheck() {} } as unknown as ConstructorParameters<typeof LanguageInterpreterDisplayPipe>[1]));
    expect(pipe.transform({ key: 'one', value: 'First', value_cy: 'Un' })).toBe('First');
    expect(pipe.transform({ key: 'two', value: 'Second', value_cy: 'Dau' })).toBe('Second');
    pipe.ngOnDestroy();
  });

  it('updates the flag title when the existing pipe receives a different flag', () => {
    const language$ = new BehaviorSubject('en');
    const translation = { language$, language: 'en' };
    const pipe = TestBed.runInInjectionContext(() => new UpdateFlagTitleDisplayPipe(translation as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[0], { markForCheck() {} } as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[1]));
    expect(pipe.transform({ flagCode: 'one', name: 'First' })).toBe('First');
    expect(pipe.transform({ flagCode: 'two', name: 'Second' })).toBe('Second');
    pipe.ngOnDestroy();
  });

  it('formats flag names and descriptions with bilingual subtype and Other fallbacks', () => {
    const language$ = new BehaviorSubject('en');
    const translation = { language$, language: 'en' };
    const pipe = TestBed.runInInjectionContext(() => new UpdateFlagTitleDisplayPipe(
      translation as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[0],
      { markForCheck() {} } as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[1]
    ));
    const flag = (value: Record<string, unknown>) => value as unknown as Parameters<UpdateFlagTitleDisplayPipe['getFlagName']>[0];

    expect(pipe.getFlagName(flag({ name: 'Concern', name_cy: 'Pryder', subTypeValue: 'English subtype', subTypeValue_cy: 'Isdeip Cymraeg' })))
      .toBe('Concern, English subtype');
    expect(pipe.getFlagName(flag({ name: '', name_cy: 'Pryder', subTypeValue_cy: 'Isdeip Cymraeg' })))
      .toBe('Pryder, Isdeip Cymraeg');
    translation.language = 'cy';
    expect(pipe.getFlagName(flag({ name: 'Concern', name_cy: '', subTypeValue: 'English subtype' })))
      .toBe('Concern, English subtype');
    expect(pipe.getFlagName(flag({ name: 'Concern', name_cy: 'Pryder' }))).toBe('Pryder');
    expect(pipe.getFlagName(flag({ name: 'Concern', name_cy: 'Pryder' }))).toBe('Pryder');

    expect(pipe.getFlagDescription(flag({ name: 'Other', otherDescription: 'Other details' }))).toBe('Other details');
    expect(pipe.getFlagDescription(flag({ name: 'Other', name_cy: 'Arall', otherDescription: '', otherDescription_cy: 'Manylion eraill' })))
      .toBe('Manylion eraill');
    expect(pipe.getFlagDescription(flag({ name: 'Concern', name_cy: 'Pryder' }))).toBe('Pryder');
    expect(pipe.getFlagDescription(flag({ name: '', name_cy: 'Arall' }))).toBe('');
    expect(pipe.getFlagDescription(null as never)).toBe('');

    expect(pipe.getFlagComments(flag({ flagComment: 'English comment' }))).toBe(' - English comment');
    expect(pipe.getFlagComments(flag({ flagComment: '', flagComment_cy: 'Sylw Cymraeg' }))).toBe(' - Sylw Cymraeg');
    expect(pipe.getFlagComments(flag({}))).toBe('');
    pipe.ngOnDestroy();
  });

  it('reuses a cached translated title stream and returns null for primitive values', () => {
    const language$ = new BehaviorSubject('en');
    const translation = { language$, language: 'en' };
    const pipe = TestBed.runInInjectionContext(() => new UpdateFlagTitleDisplayPipe(
      translation as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[0],
      { markForCheck() {} } as unknown as ConstructorParameters<typeof UpdateFlagTitleDisplayPipe>[1]
    ));
    const flag = { flagCode: 'F', name: 'Concern', name_cy: 'Pryder', subTypeValue: 'Subtype' };

    expect(pipe.transform(flag)).toBe('Concern, Subtype');
    expect(pipe.transform(flag)).toBe('Concern, Subtype');
    translation.language = 'cy';
    language$.next('cy');
    expect(pipe.transform(flag)).toBe('Pryder, Subtype');
    const detailedFlag = {
      flagCode: 'SUPPORT', name: 'Support', name_cy: 'Cymorth', subTypeValue: 'Hearing', subTypeValue_cy: 'Gwrandawiad',
      flagComment: 'English comment', flagComment_cy: 'Sylw Cymraeg'
    };
    expect(pipe.transform(detailedFlag)).toBe('Cymorth, Gwrandawiad - Sylw Cymraeg');
    translation.language = 'en';
    language$.next('en');
    expect(pipe.transform(detailedFlag)).toBe('Support, Hearing - English comment');
    translation.language = 'cy';
    expect(pipe.getFlagComments({ ...detailedFlag, flagComment_cy: '' } as Parameters<UpdateFlagTitleDisplayPipe['getFlagComments']>[0]))
      .toBe(' - English comment');
    expect(pipe.transform('not a flag')).toBeNull();
    expect(pipe.transform(null)).toBeNull();
    pipe.ngOnDestroy();
  });

});
