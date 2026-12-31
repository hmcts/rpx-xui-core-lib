import { A11yModule } from '@angular/cdk/a11y';
import { CommonModule } from '@angular/common';
import { ErrorHandler, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { provideRouter, RouterModule } from '@angular/router';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { CaseNotifier, WizardFactoryService, WorkAllocationService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { ValidPageListCaseFieldsService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/valid-page-list-caseFields.service';
import { ConditionalShowRegistrarService, GreyBarService } from '../../projects/core-lib/case/editor-source/lib/shared/directives';
import { AlertService, FieldsPurger, FieldsUtils, FormErrorService, FormValueService, LoadingService,
  ReadCookieService, SessionStorageService, WindowService } from '../../projects/core-lib/case/editor-source/lib/shared/services';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationBindingProbe implements PipeTransform {
  transform(text: string): string { return `Translated: ${text}`; }
}

afterEach(() => vi.restoreAllMocks());

describe('Editor refresh dialog accessibility', () => {
  it('names and translates the refresh dialog, traps keyboard focus and restores the opener on dismissal', async () => {
    // Isolate the real modal template from event loading; no event or provider acceptance is claimed here.
    vi.spyOn(CaseEditComponent.prototype, 'ngOnInit').mockImplementation(() => undefined);
    TestBed.overrideComponent(CaseEditComponent, { set: { providers: [] } });
    await TestBed.configureTestingModule({
      imports: [CommonModule, A11yModule, RouterModule],
      declarations: [CaseEditComponent, TranslationBindingProbe],
      providers: [provideRouter([]), FormBuilder, ErrorHandler,
        ...[CaseNotifier, FieldsUtils, FieldsPurger, ConditionalShowRegistrarService, GreyBarService,
          WizardFactoryService, SessionStorageService, WindowService, FormValueService, FormErrorService,
          LoadingService, ValidPageListCaseFieldsService, WorkAllocationService, AlertService, AbstractAppConfig,
          CaseFlagStateService, ReadCookieService].map(provide => ({ provide, useValue: {} }))]
    }).compileComponents();
    const opener = document.createElement('button');
    opener.textContent = 'Outside event action';
    document.body.appendChild(opener);
    const fixture = TestBed.createComponent(CaseEditComponent);
    document.body.appendChild(fixture.nativeElement);
    try {
      const root = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
      expect(fixture.componentInstance.isRefreshModalVisible).toBe(false);
      expect(root.querySelector('.refresh-modal-backdrop')).toBeNull();
      expect(root.querySelector('.refresh-modal')).toBeNull();

      opener.focus();
      fixture.componentInstance.isRefreshModalVisible = true;
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      await fixture.whenStable();

      const backdrop = root.querySelector('.refresh-modal-backdrop');
      expect(backdrop).not.toBeNull();
      const dialog = backdrop!.querySelector<HTMLElement>('.refresh-modal[role="dialog"]')!;
      expect(dialog).not.toBeNull();
      await expect.element(dialog).toHaveAccessibleName('Translated: Page refreshed');
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(dialog.textContent).toContain('Translated: Please select Ok to continue.');
      const button = dialog.querySelector('button')!;
      await expect.element(button).toHaveFocus();
      await userEvent.keyboard('{Tab}');
      await expect.element(button).toHaveFocus();
      await page.getByRole('button', { name: 'Translated: Ok' }).click();
      await fixture.whenStable();
      expect(fixture.componentInstance.isRefreshModalVisible).toBe(false);
      expect(root.querySelector('.refresh-modal-backdrop')).toBeNull();
      expect(root.querySelector('.refresh-modal')).toBeNull();
      await expect.element(opener).toHaveFocus();
    } finally {
      fixture.destroy();
      opener.remove();
    }
  });
});
