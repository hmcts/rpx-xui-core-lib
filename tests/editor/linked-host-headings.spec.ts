import { describe, expect, it } from 'vitest';
import { ReadLinkedCasesFieldComponent, LinkedCasesFromTableComponent, LinkedCasesToTableComponent } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';

export const registered = true;

describe('Linked-case host heading ownership', () => {
  for (const [label, Component] of [['reader', ReadLinkedCasesFieldComponent], ['outgoing table', LinkedCasesToTableComponent], ['incoming table', LinkedCasesFromTableComponent]] as const) {
    it(`preserves all host headings when ${label} initializes its view`, () => {
      const host = document.createElement('section');
      host.innerHTML = '<h1 class="govuk-heading-l">Case title</h1><h2 class="heading-h2">Event title</h2><div class="case-viewer-label">Application title</div>';
      document.body.appendChild(host);
      const headings = Array.from(host.children);
      const component = Object.assign(Object.create(Component.prototype), {
        caseField: { value: [{ id: 'existing-link' }] }, linkedCasesService: { caseFieldValue: [] }
      });
      try {
        component.ngAfterViewInit?.();
        expect(Array.from(host.children)).toEqual(headings);
        expect(headings.every(heading => heading.isConnected)).toBe(true);
        expect(host.textContent).toBe('Case titleEvent titleApplication title');
        if (Component === ReadLinkedCasesFieldComponent) {
          expect(component.linkedCasesService.caseFieldValue).toBe(component.caseField.value);
        }
      } finally { host.remove(); }
    });
  }
});
