import axe from 'axe-core';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseEditComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit/case-edit.component';
import { CaseEditSubmitComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-submit/case-edit-submit.component';
import { Wizard } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/wizard.model';
import { CaseFlagStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case-flag-state.service';
import { LinkedCasesService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/linked-cases/services/linked-cases.service';
import { PaletteUtilsModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/utils/utils.module';
import { PlaceholderService } from '../../projects/core-lib/case/editor-source/lib/shared/directives';
import { PipesModule } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/pipes.module';
import { CaseFieldService, FieldsUtils, FormValidatorsService, MultipageComponentStateService, OrderService, ProfileNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/services';

afterEach(() => vi.restoreAllMocks());

describe('Check your answers link accessibility', () => {
  it('names each rendered Change link with its field and navigates to that answer', async () => {
    vi.spyOn(CaseEditSubmitComponent.prototype, 'ngOnInit').mockImplementation(() => undefined);
    const navigateToPage = vi.spyOn(CaseEditSubmitComponent.prototype, 'navigateToPage').mockImplementation(() => undefined);
    vi.spyOn(CaseEditSubmitComponent.prototype, 'isShown').mockReturnValue(true);
    vi.spyOn(CaseEditSubmitComponent.prototype, 'hasPrevious').mockReturnValue(false);
    const fields = ['First answer', 'Second answer'].map((label, i) => Object.assign(new CaseField(), {
      id: `answer${i}`, label, value: label, display_context: 'OPTIONAL', show_summary_change_option: true,
      field_type: { id: 'Text', type: 'Text' }
    }));
    const controls = Object.fromEntries(fields.map(field => [field.id, Object.assign(new FormControl(field.value), { caseField: field })]));
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, PipesModule, PaletteUtilsModule, RpxTranslationPipeModule],
      declarations: [CaseEditSubmitComponent],
      // This test owns the link markup, not the separately tested field readers or callback components.
      schemas: [NO_ERRORS_SCHEMA],
      providers: [FieldsUtils,
        { provide: CaseEditComponent, useValue: { getCaseId: () => '', isSubmitting: false, error: null } },
        { provide: CaseFieldService, useValue: { isReadOnly: () => false, isLabel: () => false } },
        ...[ActivatedRoute, OrderService, ProfileNotifier, MultipageComponentStateService,
          FormValidatorsService, CaseFlagStateService, LinkedCasesService, PlaceholderService].map(provide => ({ provide, useValue: {} })),
        { provide: RpxTranslationService, useValue: { language: 'en', language$: of('en'), getTranslation$: (value: string) => of(value) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(CaseEditSubmitComponent);
    Object.assign(fixture.componentInstance, {
      eventTrigger: { name: 'Update answers', show_summary: true, case_fields: fields },
      editForm: new FormGroup({ data: new FormGroup(controls) }),
      wizard: { pages: [{ id: 'details', case_fields: fields }] } as unknown as Wizard,
      contextFields: fields, allFieldsValues: {}, showSummaryFields: []
    });
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    try {
      const links = [...fixture.nativeElement.querySelectorAll('.case-field-change a')] as HTMLAnchorElement[];
      expect(links).toHaveLength(2);
      for (const [i, link] of links.entries()) {
        await expect.element(link).toHaveAccessibleName(`Change ${fields[i].label}`);
      }
      const audit = await axe.run(fixture.nativeElement, { runOnly: ['aria-prohibited-attr'] });
      expect(audit.violations.map(violation => ({ id: violation.id, targets: violation.nodes.map(node => node.target) })) ).toEqual([]);
      links[1].click();
      expect(navigateToPage).toHaveBeenCalledExactlyOnceWith('details');
    } finally { fixture.destroy(); }
  });
});
