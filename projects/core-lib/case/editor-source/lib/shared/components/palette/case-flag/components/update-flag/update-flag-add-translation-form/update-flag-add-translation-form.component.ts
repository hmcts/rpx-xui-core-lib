import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { ErrorMessage, Journey } from '../../../../../../domain';
import { CaseFlagState, FlagDetailDisplayWithFormGroupPath } from '../../../domain';
import {
  CaseFlagFieldState,
  CaseFlagFormFields,
  CaseFlagWizardStepTitle,
  UpdateFlagAddTranslationErrorMessage,
  UpdateFlagAddTranslationStep
} from '../../../enums';
import { AbstractJourneyComponent } from '../../../../base-field';
import type { FlagStatusReasonControl } from '../update-flag.component';

@Component({
  selector: 'ccd-update-flag-add-translation-form',
  templateUrl: './update-flag-add-translation-form.component.html',
  standalone: false
})
export class UpdateFlagAddTranslationFormComponent extends AbstractJourneyComponent implements OnInit, Journey {
  @Input() public formGroup: FormGroup;

  @Output() public caseFlagStateEmitter: EventEmitter<CaseFlagState> = new EventEmitter<CaseFlagState>();

  public selectedFlag: FlagDetailDisplayWithFormGroupPath;
  public updateFlagAddTranslationTitle: CaseFlagWizardStepTitle;
  public errorMessages: ErrorMessage[] = [];
  public otherFlagType = false;
  public otherFlagDescriptionCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public otherFlagDescriptionWelshCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public flagCommentsCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public flagCommentsWelshCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public statusReasonCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public statusReasonWelshCharLimitErrorMessage: UpdateFlagAddTranslationErrorMessage = null;
  public updateFlagAddTranslationStepEnum = UpdateFlagAddTranslationStep;
  public readonly caseFlagFormFields = CaseFlagFormFields;
  private readonly textMaxCharLimit = 200;
  private readonly otherFlagTypeCode = 'OT0001';
  private readonly selectedManageCaseLocation = 'selectedManageCaseLocation';

  public ngOnInit(): void {
    this.updateFlagAddTranslationTitle = CaseFlagWizardStepTitle.UPDATE_FLAG_ADD_TRANSLATION;
    this.selectedFlag = this.formGroup.get(this.selectedManageCaseLocation).value as FlagDetailDisplayWithFormGroupPath;
    this.multipageComponentStateService.getJourneyCollectionMainObject().journeyEndPageNumber++;
    const flagDetail = this.selectedFlag?.flagDetailDisplay?.flagDetail;
    this.otherFlagType = flagDetail?.flagCode === this.otherFlagTypeCode;
    this.formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION, new FormControl(flagDetail?.otherDescription));
    this.formGroup.addControl(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH, new FormControl(flagDetail?.otherDescription_cy));

    // The prior UpdateFlag step shows one localized comments control. The translation screen is different: its explicit
    // COMMENTS and COMMENTS_WELSH fields always mean source and Welsh text, regardless of interface locale.
    const currentComments = this.formGroup.get(CaseFlagFormFields.COMMENTS) as
      (FormControl & {
        editedLanguage?: string;
        displayedLanguage?: string;
        commentsMode?: 'localized' | 'translation';
        englishSourceValue?: unknown;
        initialDisplayValue?: unknown;
      }) | null;
    const currentWelshComments = this.formGroup.get(CaseFlagFormFields.COMMENTS_WELSH) as FormControl | null;
    const isTranslationMode = currentComments?.commentsMode === 'translation' && !!currentWelshComments;
    const hasLocalizedControl = currentComments?.commentsMode === 'localized';
    const displayedLanguage = currentComments?.displayedLanguage ?? currentComments?.editedLanguage;
    const savedDisplayValue = displayedLanguage === 'cy'
      ? flagDetail?.flagComment_cy || flagDetail?.flagComment
      : flagDetail?.flagComment || flagDetail?.flagComment_cy;
    const localizedValueChanged = !!currentComments && (
      currentComments.dirty || currentComments.value !== (currentComments.initialDisplayValue ?? savedDisplayValue)
    );
    let sourceComments = isTranslationMode
      ? currentComments.value
      : hasLocalizedControl
        ? currentComments.englishSourceValue ?? flagDetail?.flagComment
        : currentWelshComments
          ? currentComments?.value ?? flagDetail?.flagComment
          : flagDetail?.flagComment;
    let welshComments = isTranslationMode
      ? currentWelshComments.value
      : currentWelshComments?.value ?? flagDetail?.flagComment_cy;
    if (hasLocalizedControl && localizedValueChanged) {
      const editedLanguage = currentComments.editedLanguage ?? displayedLanguage;
      if (editedLanguage === 'cy') {
        welshComments = currentComments.value;
      } else if (editedLanguage === 'en') {
        sourceComments = currentComments.value;
      }
    } else if (!hasLocalizedControl && !isTranslationMode && currentComments && !currentWelshComments) {
      const fallbackLanguage = currentComments.displayedLanguage ?? currentComments.editedLanguage ??
        (flagDetail?.flagComment_cy && !flagDetail?.flagComment ? 'cy' : 'en');
      const savedValue = fallbackLanguage === 'cy' ? flagDetail?.flagComment_cy : flagDetail?.flagComment;
      if (currentComments.dirty || currentComments.value !== savedValue) {
        if (fallbackLanguage === 'cy') {
          welshComments = currentComments.value;
        } else {
          sourceComments = currentComments.value;
        }
      }
    }
    const sourceCommentsControl = new FormControl(sourceComments) as FormControl & {
      editedLanguage?: string;
      displayedLanguage?: string;
      commentsMode?: 'localized' | 'translation';
      englishSourceValue?: unknown;
      initialDisplayValue?: unknown;
    };
    sourceCommentsControl.editedLanguage = 'en';
    sourceCommentsControl.displayedLanguage = 'en';
    sourceCommentsControl.commentsMode = 'translation';
    sourceCommentsControl.englishSourceValue = sourceComments;
    sourceCommentsControl.initialDisplayValue = sourceComments;
    this.formGroup.setControl(CaseFlagFormFields.COMMENTS, sourceCommentsControl);
    this.formGroup.setControl(CaseFlagFormFields.COMMENTS_WELSH, new FormControl(welshComments));
    this.setTranslationReasonControl(CaseFlagFormFields.STATUS_CHANGE_REASON, flagDetail?.flagUpdateComment);
    this.setTranslationReasonControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH, flagDetail?.flagUpdateComment_cy);
  }

  private setTranslationReasonControl(field: CaseFlagFormFields, savedReason?: string | null): void {
    const existing = this.formGroup.get(field) as FlagStatusReasonControl | null;
    if (existing?.ordinaryReason !== undefined) {
      return;
    }

    const control = new FormControl(existing ? existing.value : savedReason) as FlagStatusReasonControl;
    control.ordinaryReason = existing ? { value: existing.value, dirty: existing.dirty } : null;
    if (existing?.dirty) {
      control.markAsDirty();
    }
    this.formGroup.setControl(field, control);
  }

  public ngOnDestroy(): void {
    this.multipageComponentStateService.getJourneyCollectionMainObject().journeyEndPageNumber--;
  }

  public onNext(): void {
    // Validate translation entries
    this.validateTextEntry();

    // Return case flag field state, error messages, and selected flag detail to the parent. The selected flag must be
    // re-emitted because the parent component repopulates this on handling this EventEmitter
    this.caseFlagStateEmitter.emit({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE_WELSH_TRANSLATION,
      errorMessages: this.errorMessages,
      selectedFlag: this.selectedFlag,
    });

    window.scrollTo(0, 0);
  }

  private validateTextEntry(): void {
    this.otherFlagDescriptionCharLimitErrorMessage = null;
    this.otherFlagDescriptionWelshCharLimitErrorMessage = null;
    this.flagCommentsCharLimitErrorMessage = null;
    this.flagCommentsWelshCharLimitErrorMessage = null;
    this.statusReasonCharLimitErrorMessage = null;
    this.statusReasonWelshCharLimitErrorMessage = null;
    this.errorMessages = [];

    if (this.otherFlagType) {
      if (this.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION)?.value?.length > this.textMaxCharLimit) {
        this.otherFlagDescriptionCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.DESCRIPTION_CHAR_LIMIT_EXCEEDED;
        this.errorMessages.push({
          title: '',
          description: UpdateFlagAddTranslationErrorMessage.DESCRIPTION_CHAR_LIMIT_EXCEEDED,
          fieldId: CaseFlagFormFields.OTHER_FLAG_DESCRIPTION
        });
      }

      if (this.formGroup.get(CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH)?.value?.length > this.textMaxCharLimit) {
        this.otherFlagDescriptionWelshCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.DESCRIPTION_CHAR_LIMIT_EXCEEDED;
        this.errorMessages.push({
          title: '',
          description: UpdateFlagAddTranslationErrorMessage.DESCRIPTION_CHAR_LIMIT_EXCEEDED,
          fieldId: CaseFlagFormFields.OTHER_FLAG_DESCRIPTION_WELSH
        });
      }
    }

    if (this.formGroup.get(CaseFlagFormFields.COMMENTS)?.value?.length > this.textMaxCharLimit) {
      this.flagCommentsCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED;
      this.errorMessages.push({
        title: '',
        description: UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED,
        fieldId: CaseFlagFormFields.COMMENTS
      });
    }

    if (this.formGroup.get(CaseFlagFormFields.COMMENTS_WELSH)?.value?.length > this.textMaxCharLimit) {
      this.flagCommentsWelshCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED;
      this.errorMessages.push({
        title: '',
        description: UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED,
        fieldId: CaseFlagFormFields.COMMENTS_WELSH
      });
    }

    if (this.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value?.length > this.textMaxCharLimit) {
      this.statusReasonCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED;
      this.errorMessages.push({
        title: '',
        description: this.statusReasonCharLimitErrorMessage,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      });
    }

    if (this.formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value?.length > this.textMaxCharLimit) {
      this.statusReasonWelshCharLimitErrorMessage = UpdateFlagAddTranslationErrorMessage.COMMENTS_CHAR_LIMIT_EXCEEDED;
      this.errorMessages.push({
        title: '',
        description: this.statusReasonWelshCharLimitErrorMessage,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
      });
    }
  }

  public next() {
    this.onNext();

    if (this.errorMessages.length === 0) {
      super.next();
    }
  }
}
