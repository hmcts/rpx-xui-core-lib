import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { of } from 'rxjs';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { SearchWorkTypeComponent, SearchWorkTypeModule } from '@hmcts/rpx-xui-core-lib/ui/search-work-type';
import { TaskService, type WorkType } from '@hmcts/rpx-xui-core-lib/ui/task-data';
import type { FilterFieldConfig } from '@hmcts/rpx-xui-core-lib/ui/search-location';

export const registered = true;

describe('CommonLib SearchWorkType rendered parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('selects a direct search result and renders the no-results option', async () => {
    const searchWorkTypes = vi.fn((term: string) => of<WorkType[]>(
      term === 'Review' ? [{ key: 'review', label: 'Review case' }] : []
    ));
    const selectedWorkType = vi.fn();
    const workTypeTermSearchInputChanged = vi.fn();
    const searchWorkTypeChanged = vi.fn();

    await TestBed.configureTestingModule({
      imports: [
        SearchWorkTypeModule,
        NoopAnimationsModule,
        RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 0, validity: { days: 1 }, testMode: true })
      ],
      providers: [{ provide: TaskService, useValue: { searchWorkTypes } }]
    }).compileComponents();

    const fixture = TestBed.createComponent(SearchWorkTypeComponent);
    fixture.componentRef.setInput('form', new FormGroup({ workTypes: new FormControl([]) }));
    fixture.componentRef.setInput('field', { name: 'workTypes', options: [], minSelected: 0, maxSelected: 1, type: 'find-work-type' } as FilterFieldConfig);
    fixture.componentRef.setInput('disabled', true);
    fixture.componentInstance.workTypeSelected.subscribe(selectedWorkType);
    fixture.componentInstance.workTypeTermSearchInputChanged.subscribe(workTypeTermSearchInputChanged);
    fixture.componentInstance.searchWorkTypeChanged.subscribe(searchWorkTypeChanged);
    try {
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('#inputWorkTypeSearch') as HTMLInputElement;
      expect(input.disabled).toBe(true);

      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();
      expect(input.disabled).toBe(false);
      expect(workTypeTermSearchInputChanged).not.toHaveBeenCalled();
      expect(searchWorkTypeChanged).not.toHaveBeenCalled();

      fixture.componentRef.setInput('disabled', true);
      fixture.detectChanges();
      expect(input.disabled).toBe(true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();
      expect(input.disabled).toBe(false);
      expect(workTypeTermSearchInputChanged).not.toHaveBeenCalled();
      expect(searchWorkTypeChanged).not.toHaveBeenCalled();

      await userEvent.fill(input, 'Review');
      await expect.poll(() => document.body.querySelector('[role="option"]')?.textContent?.trim()).toBe('Review case');
      await userEvent.click(document.body.querySelector('[role="option"]') as HTMLElement);
      fixture.detectChanges();

      expect(selectedWorkType).toHaveBeenCalledWith({ key: 'review', label: 'Review case' });
      expect(searchWorkTypes).toHaveBeenCalledWith('Review');

      await userEvent.fill(input, '@@@');
      await expect.poll(() => document.body.querySelector('[role="option"]')?.textContent?.trim()).toBe('No results found');
      expect(searchWorkTypes).toHaveBeenLastCalledWith('@@@');
    } finally {
      fixture.destroy();
    }
  });
});
