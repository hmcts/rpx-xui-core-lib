import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RpxTranslatePipe } from '../../../projects/core-lib/i18n/lib/rpx-translate.pipe';
import { RpxTranslationService } from '../../../projects/core-lib/i18n/lib/rpx-translation.service';
import { of, Subject } from 'rxjs';

describe('RpxTranslatePipe', () => {
  let translationServiceMock: {
    getTranslationWithReplacements$: Mock;
    getTranslationWithYesOrNo$: Mock;
    getTranslation$: Mock;
  };
  let pipe: RpxTranslatePipe;
  let changeDetectorRef: { markForCheck: Mock };

  beforeEach(() => {
    translationServiceMock = {
      getTranslationWithReplacements$: vi.fn(),
      getTranslationWithYesOrNo$: vi.fn(),
      getTranslation$: vi.fn()
    };

    changeDetectorRef = { markForCheck: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        RpxTranslatePipe,
        { provide: RpxTranslationService, useValue: translationServiceMock },
        { provide: ChangeDetectorRef, useValue: changeDetectorRef }
      ]
    });

    pipe = TestBed.inject(RpxTranslatePipe);
  });

  afterEach(() => pipe.ngOnDestroy());

  it('create an instance', () => {
    expect(pipe).toBeTruthy();
  });

  describe('transform', () => {
    it('keeps one stream across equivalent render arguments and observes in-place changes', () => {
      const first = new Subject<string>();
      const second = new Subject<string>();
      translationServiceMock.getTranslationWithReplacements$
        .mockImplementation((_phrase, values) => values.COUNT === '1' ? first : second);
      const values = { COUNT: '1' };
      expect(pipe.transform('%COUNT% items', values)).toBeNull();
      first.next('one');
      expect(pipe.transform('%COUNT% items', { COUNT: '1' })).toBe('one');
      expect(translationServiceMock.getTranslationWithReplacements$).toHaveBeenCalledTimes(1);
      values.COUNT = '2';
      expect(pipe.transform('%COUNT% items', values)).toBeNull();
      expect(first.observed).toBe(false);
      expect(second.observed).toBe(true);
    });

    it('releases the previous phrase when its rendered value becomes blank', () => {
      const phrase = new Subject<string>();
      translationServiceMock.getTranslation$.mockReturnValue(phrase);
      pipe.transform('Notice');
      expect(phrase.observed).toBe(true);
      expect(pipe.transform('')).toBeNull();
      expect(phrase.observed).toBe(false);
    });

    it('shows asynchronous updates and releases the previous input stream', () => {
      const notice = new Subject<string>();
      const hearing = new Subject<string>();
      translationServiceMock.getTranslation$.mockImplementation((phrase) => phrase === 'Notice' ? notice : hearing);

      expect(pipe.transform('Notice')).toBeNull();
      expect(notice.observed).toBe(true);
      notice.next('Hysbysiad');
      expect(changeDetectorRef.markForCheck).toHaveBeenCalledTimes(1);
      expect(pipe.transform('Notice')).toBe('Hysbysiad');
      notice.next('Hysbysiad wedi newid');
      expect(pipe.transform('Notice')).toBe('Hysbysiad wedi newid');

      expect(pipe.transform('Hearing')).toBeNull();
      expect(notice.observed).toBe(false);
      expect(hearing.observed).toBe(true);
      changeDetectorRef.markForCheck.mockClear();
      notice.next('Stale notice');
      expect(changeDetectorRef.markForCheck).not.toHaveBeenCalled();
      expect(pipe.transform('Hearing')).toBeNull();
      hearing.next('Gwrandawiad');
      expect(pipe.transform('Hearing')).toBe('Gwrandawiad');
      expect(changeDetectorRef.markForCheck).toHaveBeenCalledTimes(1);
    });

    it('switches replacement arguments and gives replacements precedence over Yes/No', () => {
      const first = new Subject<string>();
      const second = new Subject<string>();
      const firstReplacements = { COUNT: '1' };
      const secondReplacements = { COUNT: '2' };
      translationServiceMock.getTranslationWithReplacements$
        .mockImplementation((_phrase, replacements) => replacements === firstReplacements ? first : second);

      expect(pipe.transform('%COUNT% items', firstReplacements, 'Yes')).toBeNull();
      first.next('1 eitem');
      expect(pipe.transform('%COUNT% items', firstReplacements, 'Yes')).toBe('1 eitem');
      expect(pipe.transform('%COUNT% items', secondReplacements, 'Yes')).toBeNull();
      expect(first.observed).toBe(false);
      expect(second.observed).toBe(true);
      first.next('Stale count');
      expect(pipe.transform('%COUNT% items', secondReplacements, 'Yes')).toBeNull();
      second.next('2 eitem');
      expect(pipe.transform('%COUNT% items', secondReplacements, 'Yes')).toBe('2 eitem');
      expect(translationServiceMock.getTranslationWithReplacements$).toHaveBeenCalledWith('%COUNT% items', secondReplacements);
      expect(translationServiceMock.getTranslationWithYesOrNo$).not.toHaveBeenCalled();
      expect(translationServiceMock.getTranslation$).not.toHaveBeenCalled();
    });

    it('switches from Yes to No and releases the active stream on destruction', () => {
      const yes = new Subject<string>();
      const no = new Subject<string>();
      translationServiceMock.getTranslationWithYesOrNo$.mockImplementation((_phrase, value) => value === 'Yes' ? yes : no);

      expect(pipe.transform('Are you sure?', null, 'Yes')).toBeNull();
      yes.next('Ydw');
      expect(pipe.transform('Are you sure?', null, 'Yes')).toBe('Ydw');
      expect(pipe.transform('Are you sure?', null, 'No')).toBeNull();
      expect(yes.observed).toBe(false);
      no.next('Nac ydw');
      expect(pipe.transform('Are you sure?', null, 'No')).toBe('Nac ydw');
      expect(translationServiceMock.getTranslationWithYesOrNo$).toHaveBeenCalledWith('Are you sure?', 'No');

      const siblingDetector = {
        markForCheck: vi.fn(), detach: vi.fn(), detectChanges: vi.fn(), checkNoChanges: vi.fn(), reattach: vi.fn()
      };
      const sibling = TestBed.runInInjectionContext(
        () => new RpxTranslatePipe(TestBed.inject(RpxTranslationService), siblingDetector)
      );
      try {
        expect(sibling.transform('Are you sure?', null, 'No')).toBeNull();
        pipe.ngOnDestroy();
        changeDetectorRef.markForCheck.mockClear();
        no.next('After destruction');
        expect(changeDetectorRef.markForCheck).not.toHaveBeenCalled();
        expect(siblingDetector.markForCheck).toHaveBeenCalledTimes(1);
        expect(sibling.transform('Are you sure?', null, 'No')).toBe('After destruction');
      } finally {
        sibling.ngOnDestroy();
      }
      expect(no.observed).toBe(false);
      expect(no.isStopped).toBe(false);
    });

    it('should return null when called with null or undefined', () => {
      expect(pipe.transform(null)).toBeNull();
      expect(pipe.transform(undefined)).toBeNull();
    });

    it('should return the same string when called with a string', () => {
      translationServiceMock.getTranslation$.mockImplementation((someString) => of(someString));

      const translationString = 'Hello World!';
      expect(pipe.transform(translationString)).toBe(translationString);
    });

    it('should call getTranslation with the string argument when no replacements or yesOrNo are provided', () => {
      const str = 'Hello world!';
      const obs = of('Translated string');
      translationServiceMock.getTranslation$.mockReturnValue(obs);

      pipe.transform(str);

      expect(translationServiceMock.getTranslation$).toHaveBeenCalledWith(str);
    });

    it('should call getTranslationWithReplacements with the string and replacements arguments when replacements are provided', () => {
      const str = 'Hello world!';
      const replacements = { name: 'John' };
      const obs = of('Translated string');
      translationServiceMock.getTranslationWithReplacements$.mockReturnValue(obs);

      pipe.transform(str, replacements);

      expect(translationServiceMock.getTranslationWithReplacements$).toHaveBeenCalledWith(str, replacements);
    });

    it('passes explicit literal replacements to the service', () => {
      translationServiceMock.getTranslationWithReplacements$.mockReturnValue(of('result'));
      pipe.transform('Hello %name%', null, undefined, { name: 'Fictional Person' });
      expect(translationServiceMock.getTranslationWithReplacements$).toHaveBeenCalledWith(
        'Hello %name%', {}, { name: 'Fictional Person' }
      );
    });

    it('should call getYesTranslationReplacement with the string and yesOrNo argument when yesOrNo is "yes"', () => {
      const str = 'Are you sure?';
      const yesOrNo = 'Yes';
      const obs = of('Translated string');
      translationServiceMock.getTranslationWithYesOrNo$.mockReturnValue(obs);

      pipe.transform(str, null, yesOrNo);

      expect(translationServiceMock.getTranslationWithYesOrNo$).toHaveBeenCalledWith(str, yesOrNo);
    });

    it('should call getNoTranslationReplacement with the string and yesOrNo argument when yesOrNo is "no"', () => {
      const str = 'Are you sure?';
      const yesOrNo = 'No';
      const obs = of('Translated string');
      translationServiceMock.getTranslationWithYesOrNo$.mockReturnValue(obs);

      pipe.transform(str, null, yesOrNo);

      expect(translationServiceMock.getTranslationWithYesOrNo$).toHaveBeenCalledWith(str, yesOrNo);
    });
  });
});
