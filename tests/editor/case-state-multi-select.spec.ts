import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkbasketCaseState, CaseStateMultiSelectComponent, WorkbasketFiltersModule } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { describe, expect, it, beforeEach } from 'vitest';
import { of } from 'rxjs';

describe('CaseStateMultiSelectComponent', () => {
  let component: CaseStateMultiSelectComponent;
  let fixture: ComponentFixture<CaseStateMultiSelectComponent>;
  const states: WorkbasketCaseState[] = [
    { id: 'S1', name: 'State 1' },
    { id: 'S2', name: 'State 2' }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        WorkbasketFiltersModule
      ],
      providers: [{ provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value) } }]
    }).compileComponents();
    fixture = TestBed.createComponent(CaseStateMultiSelectComponent);
    component = fixture.componentInstance;
    component.states = states;
    fixture.detectChanges();
  });

  it('shows Any for an empty selection and starts collapsed', () => {
    const trigger = fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    expect(trigger.textContent).toContain('Any');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
  });

  it('uses a labelled fieldset for the selection actions', () => {
    const actions = fixture.nativeElement.querySelector('fieldset.case-state-multi-select__actions') as HTMLFieldSetElement;
    expect(actions.querySelector('legend')?.textContent).toContain('State selection actions');
    expect(actions.getAttribute('role')).toBeNull();
  });

  it('keeps the panel open and emits each selected state', () => {
    const emitted: WorkbasketCaseState[][] = [];
    component.selectedStatesChange.subscribe(selection => {
      emitted.push(selection);
      component.selectedStates = selection;
    });
    const trigger = fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-controls')).toBe('wb-case-state-options');

    const inputs = fixture.nativeElement.querySelectorAll('#wb-case-state-options input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
    inputs[0].click();
    fixture.detectChanges();
    inputs[1].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).not.toBeNull();
    expect(emitted.map(selection => selection.map(state => state.id))).toEqual([['S1'], ['S1', 'S2']]);
    expect(inputs[0].checked).toBe(true);
    expect(inputs[1].checked).toBe(true);

    inputs[0].click();
    fixture.detectChanges();
    expect(emitted[2].map(state => state.id)).toEqual(['S2']);
    expect(inputs[0].checked).toBe(false);
  });

  it('selects all states and disables Select All', () => {
    const emitted: WorkbasketCaseState[][] = [];
    component.selectedStatesChange.subscribe(selection => {
      emitted.push(selection);
      component.selectedStates = selection;
    });
    const selectAll = fixture.nativeElement.querySelector('#wb-case-state-select-all') as HTMLButtonElement;
    const unselectAll = fixture.nativeElement.querySelector('#wb-case-state-unselect-all') as HTMLButtonElement;
    expect(selectAll.disabled).toBe(false);
    expect(unselectAll.disabled).toBe(true);

    selectAll.click();
    fixture.detectChanges();
    expect(emitted.map(selection => selection.map(state => state.id))).toEqual([['S1', 'S2']]);
    expect(component.selectedLabel).toBe('2 selected');
    expect(selectAll.disabled).toBe(true);
    expect(unselectAll.disabled).toBe(false);
  });

  it('unselects all states and returns the trigger to Any', () => {
    fixture.componentRef.setInput('selectedStates', states);
    fixture.detectChanges();
    const emitted: WorkbasketCaseState[][] = [];
    component.selectedStatesChange.subscribe(selection => {
      emitted.push(selection);
      component.selectedStates = selection;
    });
    const selectAll = fixture.nativeElement.querySelector('#wb-case-state-select-all') as HTMLButtonElement;
    const unselectAll = fixture.nativeElement.querySelector('#wb-case-state-unselect-all') as HTMLButtonElement;
    const trigger = fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    expect(selectAll.disabled).toBe(true);
    expect(unselectAll.disabled).toBe(false);

    unselectAll.click();
    fixture.detectChanges();
    expect(emitted).toEqual([[]]);
    expect(trigger.textContent).toContain('Any');
    expect(selectAll.disabled).toBe(false);
    expect(unselectAll.disabled).toBe(true);
  });

  it('selects a state when its label is clicked and keeps the panel open', () => {
    const emitted: WorkbasketCaseState[][] = [];
    component.selectedStatesChange.subscribe(selection => {
      emitted.push(selection);
      component.selectedStates = selection;
    });
    (fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement).click();
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('label[for="wb-case-state-S1"]') as HTMLLabelElement;
    label.click();
    fixture.detectChanges();
    expect(emitted.map(selection => selection.map(state => state.id))).toEqual([['S1']]);
    expect((fixture.nativeElement.querySelector('#wb-case-state-S1') as HTMLInputElement).checked).toBe(true);
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).not.toBeNull();
  });

  it('keeps the panel open when a pointer interaction starts on a label', () => {
    (fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement).click();
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('label[for="wb-case-state-S1"]') as HTMLLabelElement;
    label.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    fixture.nativeElement.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).not.toBeNull();
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });

  it('closes immediately when focus moves outside the control', () => {
    (fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.nativeElement.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    const trigger = fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wb-case-state-options')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('does not open when disabled and disables both selection actions', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#wb-case-state') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.isOpen).toBe(false);
    expect((fixture.nativeElement.querySelector('#wb-case-state-select-all') as HTMLButtonElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('#wb-case-state-unselect-all') as HTMLButtonElement).disabled).toBe(true);
  });
});
