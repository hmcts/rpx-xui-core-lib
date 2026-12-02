import { ElementRef, Renderer2, RendererFactory2 } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { GreyBarService } from '../../projects/core-lib/case/editor-source/lib/shared/directives/conditional-show/services/grey-bar.service';
import type { CaseField } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/case-field.model';

export const registered = true;

function setup() {
  const addClass = vi.fn();
  const removeClass = vi.fn();
  const renderer = { addClass, removeClass } as unknown as Renderer2;
  const factory = { createRenderer: vi.fn(() => renderer) } as unknown as RendererFactory2;
  return { service: new GreyBarService(factory), addClass, removeClass, factory };
}

describe('GreyBarService migration contract', () => {
  it('adds and removes conditional styling only for non-collection fields', () => {
    const { service, addClass, removeClass, factory } = setup();
    const child = document.createElement('div');
    const element = new ElementRef({ querySelector: () => child });
    const textField = { isCollection: () => false } as CaseField;
    const collectionField = { isCollection: () => true } as CaseField;

    service.showGreyBar(textField, element);
    service.showGreyBar(collectionField, element);
    service.removeGreyBar(element);
    service.showGreyBar(textField, new ElementRef({ querySelector: (): HTMLDivElement | null => null }));
    service.removeGreyBar(new ElementRef({ querySelector: (): HTMLDivElement | null => null }));

    expect(factory.createRenderer).toHaveBeenCalledOnce();
    expect(addClass).toHaveBeenCalledExactlyOnceWith(child, 'show-condition-grey-bar');
    expect(removeClass).toHaveBeenCalledExactlyOnceWith(child, 'show-condition-grey-bar');
  });

  it('tracks fields toggled to show and clears them when reset', () => {
    const { service } = setup();

    service.addToggledToShow('first');
    service.addToggledToShow('second');
    expect(service.wasToggledToShow('first')).toBe(true);
    expect(service.wasToggledToShow('missing')).toBe(false);
    service.removeToggledToShow('first');
    expect(service.wasToggledToShow('first')).toBe(false);
    expect(service.wasToggledToShow('second')).toBe(true);
    service.reset();
    expect(service.wasToggledToShow('second')).toBe(false);
  });
});
