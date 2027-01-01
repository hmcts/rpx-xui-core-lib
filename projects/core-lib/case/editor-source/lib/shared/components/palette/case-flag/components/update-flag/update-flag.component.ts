import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, signal } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { Subscription } from 'rxjs';
import { ErrorMessage, Journey } from '../../../../../domain';
import { CaseFlagState, FlagDetail, FlagDetailDisplayWithFormGroupPath } from '../../domain';
import {
  CaseFlagDisplayContextParameter,
  CaseFlagFieldState,
  CaseFlagFormFields,
  CaseFlagStatus,
  CaseFlagWizardStepTitle,
  UpdateFlagErrorMessage,
  UpdateFlagStep
} from '../../enums';
import { AbstractJourneyComponent } from '../../../base-field';
import { MultipageComponentStateService } from "../../../../../services";

type FlagCommentControl = FormControl & {
  editedLanguage?: string;
  commentsMode?: 'localized' | 'translation';
  englishSourceValue?: unknown;
  initialDisplayValue?: unknown;
  displayedLanguage?: string;
};

export type FlagStatusReasonControl = FormControl<string | null> & {
  externalDraft?: boolean;
  // Undefined for an ordinary control; null if the translation form introduced this language.
  ordinaryReason?: { value: string | null; dirty: boolean } | null;
};

@Component({
  selector: 'ccd-update-flag',
  templateUrl: './update-flag.component.html',
  standalone: false
})
export class UpdateFlagComponent extends AbstractJourneyComponent implements OnDestroy, OnInit, Journey {
  @Input() public formGroup: FormGroup;
  @Input() public displayContextParameter: string;

  @Output() public caseFlagStateEmitter: EventEmitter<CaseFlagState> = new EventEmitter<CaseFlagState>();

  public selectedFlag: FlagDetailDisplayWithFormGroupPath;
  public updateFlagTitle = '';
  public updateFlagDescription = '';
  public errorMessages: ErrorMessage[] = [];
  public commentsNotEnteredErrorMessage: UpdateFlagErrorMessage = null;
  public commentsCharLimitErrorMessage: UpdateFlagErrorMessage = null;
  public statusReasonNotEnteredErrorMessage: UpdateFlagErrorMessage = null;
  public statusReasonCharLimitErrorMessage: UpdateFlagErrorMessage = null;
  public readonly statusReasonControl = signal<FormControl<string | null> | null>(null);
  public updateFlagStepEnum = UpdateFlagStep;
  public validStatusProgressions: (keyof typeof CaseFlagStatus)[];
  public readonly caseFlagStatusEnum = CaseFlagStatus;
  public readonly caseFlagFormFields = CaseFlagFormFields;
  private readonly textMaxCharLimit = 200;
  private readonly selectedManageCaseLocation = 'selectedManageCaseLocation';
  private flagDetail: FlagDetail;
  private commentsSubscription: Subscription;
  private statusReasonLanguageSubscription?: Subscription;
  private statusReasonEditSubscription?: Subscription;
  private displayedStatusReasonField = CaseFlagFormFields.STATUS_CHANGE_REASON;
  public caseFlagDisplayContextParameter = CaseFlagDisplayContextParameter;
  public externalUserUpdate = false;
  public internalUserUpdate = false;
  public internalUser2Point1EnabledUpdate = false;

  public get statusReasonLanguage(): 'en' | 'cy' | null {
    if (!this.internalUser2Point1EnabledUpdate) {
      return null;
    }
    return this.displayedStatusReasonField === CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH ? 'cy' : 'en';
  }

  private get authoredStatusReasonField(): CaseFlagFormFields {
    return this.statusReasonFieldForLanguage(this.rpxTranslationService.language);
  }

  private get alternateStatusReasonField(): CaseFlagFormFields {
    return this.authoredStatusReasonField === CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
      ? CaseFlagFormFields.STATUS_CHANGE_REASON
      : CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH;
  }

  public get externallyVisibleFlag(): boolean {
    return this.selectedFlag.flagDetailDisplay.visibility?.toLowerCase() === 'external';
  }

  constructor(
    private readonly rpxTranslationService: RpxTranslationService,
    multipageComponentStateService: MultipageComponentStateService
  ) {
    super(multipageComponentStateService);
   }

  public ngOnInit(): void {
    // Set whether this is an external, internal, or internal Case Flags v2.1 enabled user update
    this.externalUserUpdate = this.displayContextParameter === CaseFlagDisplayContextParameter.UPDATE_EXTERNAL;
    this.internalUserUpdate = this.displayContextParameter === CaseFlagDisplayContextParameter.UPDATE;
    this.internalUser2Point1EnabledUpdate = this.displayContextParameter === CaseFlagDisplayContextParameter.UPDATE_2_POINT_1;
    this.selectedFlag = this.formGroup.get(this.selectedManageCaseLocation)?.value as FlagDetailDisplayWithFormGroupPath;
    if (this.selectedFlag?.flagDetailDisplay?.flagDetail) {
      this.flagDetail = this.selectedFlag.flagDetailDisplay.flagDetail;
      // If present, use the *original* flag status, not the one in the flagDetail object, because the status could have
      // been modified via a previous "Update Flag" journey through the UI but not persisted yet (thus not the *true* flag
      // status). Otherwise, use the status from the flagDetail object (initially, the original flag status won't be
      // present because it gets cached only on first update by WriteCaseFlagFieldComponent)
      const currentFlagStatusKey = (Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[]).find(
        (key) => CaseFlagStatus[key] === (this.selectedFlag.originalStatus || this.flagDetail.status));

      // Populate flag comments text area with existing comments; use the comments appropriate for the selected language,
      // falling back on their alternate counterpart if none are available. Comments are to be populated one time only -
      // when the user first visits the page - even if they switch language subsequently
      let existingComments: string;
      if (this.rpxTranslationService.language === 'cy') {
        existingComments = this.flagDetail.flagComment_cy || this.flagDetail.flagComment;
      } else {
        existingComments = this.flagDetail.flagComment || this.flagDetail.flagComment_cy;
      }
      let commentsControl = this.formGroup.get(CaseFlagFormFields.COMMENTS) as FlagCommentControl | null;
      if (!commentsControl) {
        commentsControl = new FormControl(existingComments) as FlagCommentControl;
        this.formGroup.addControl(CaseFlagFormFields.COMMENTS, commentsControl);
      }
      const welshCommentsControl = this.formGroup.get(CaseFlagFormFields.COMMENTS_WELSH) as FormControl | null;
      if (commentsControl.commentsMode === 'translation' && welshCommentsControl) {
        const englishSourceValue = commentsControl.value;
        const displayWelsh = this.rpxTranslationService.language === 'cy';
        const displayedValue = displayWelsh ? welshCommentsControl.value : englishSourceValue;
        commentsControl.englishSourceValue = englishSourceValue;
        commentsControl.setValue(displayedValue, { emitEvent: false });
        commentsControl.editedLanguage = displayWelsh ? 'cy' : 'en';
        commentsControl.displayedLanguage = commentsControl.editedLanguage;
        commentsControl.initialDisplayValue = displayedValue;
        commentsControl.commentsMode = 'localized';
      } else {
        const hasEnglishSource = !!this.flagDetail.flagComment;
        const hasWelshSource = !!this.flagDetail.flagComment_cy;
        const displayedLanguage = this.rpxTranslationService.language === 'cy'
          ? hasWelshSource ? 'cy' : hasEnglishSource ? 'en' : 'cy'
          : hasEnglishSource ? 'en' : hasWelshSource ? 'cy' : 'en';
        commentsControl.commentsMode ??= 'localized';
        commentsControl.englishSourceValue ??= this.flagDetail.flagComment ?? null;
        commentsControl.displayedLanguage ??= displayedLanguage;
        commentsControl.editedLanguage ??= displayedLanguage;
        commentsControl.initialDisplayValue ??= commentsControl.value;
      }
      this.commentsSubscription = commentsControl.valueChanges.subscribe(() => {
        commentsControl.editedLanguage = this.rpxTranslationService.language;
        if (commentsControl.commentsMode === 'localized') {
          if (commentsControl.editedLanguage === 'en') {
            commentsControl.englishSourceValue = commentsControl.value;
          } else if (welshCommentsControl) {
            welshCommentsControl?.setValue(commentsControl.value, { emitEvent: false });
          }
        }
      });
      this.formGroup.addControl(CaseFlagFormFields.STATUS, new FormControl(currentFlagStatusKey));
      if (this.externalUserUpdate) {
        for (const field of [CaseFlagFormFields.STATUS_CHANGE_REASON, CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH]) {
          const existing = this.formGroup.get(field) as FlagStatusReasonControl | null;
          if (existing && !existing.externalDraft) {
            this.formGroup.removeControl(field);
          }
        }
      }
      this.statusReasonLanguageSubscription?.unsubscribe();
      this.selectStatusReasonControl(this.authoredStatusReasonField);
      if (this.internalUser2Point1EnabledUpdate) {
        this.statusReasonLanguageSubscription = this.rpxTranslationService.language$?.subscribe(language => {
          this.selectStatusReasonControl(this.statusReasonFieldForLanguage(language));
        });
      }
      this.formGroup.addControl(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED, new FormControl(false));

      this.updateFlagTitle = this.setUpdateCaseFlagTitle(this.flagDetail);

      // Set the valid status options for display, based on current status of the selected flag. "Active" flags can
      // remain "Active" or move to "Inactive" only; "Requested" flags can remain "Requested" or move to "Active",
      // "Inactive", or "Not approved". No other status progressions are valid
      if (currentFlagStatusKey) {
        switch (currentFlagStatusKey) {
          case 'ACTIVE':
            this.validStatusProgressions = (Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[]).filter((key) => !['REQUESTED', 'NOT_APPROVED'].includes(key));
            break;
          case 'REQUESTED':
            this.validStatusProgressions = (Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[]);
            break;
          default:
            this.validStatusProgressions = [];
        }
      }
    }
  }

  private statusReasonFieldForLanguage(language: string): CaseFlagFormFields {
    return this.internalUser2Point1EnabledUpdate && language === 'cy'
      ? CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
      : CaseFlagFormFields.STATUS_CHANGE_REASON;
  }

  private selectStatusReasonControl(field: CaseFlagFormFields): void {
    this.displayedStatusReasonField = field;
    let control = this.formGroup.get(field) as FlagStatusReasonControl | null;
    if (!control) {
      const savedReason = field === CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
        ? this.flagDetail.flagUpdateComment_cy
        : this.flagDetail.flagUpdateComment;
      control = new FormControl(this.externalUserUpdate ? '' : savedReason) as FlagStatusReasonControl;
      control.externalDraft = this.externalUserUpdate;
      this.formGroup.addControl(field, control);
    }
    if (control === this.statusReasonControl()) {
      return;
    }

    this.statusReasonEditSubscription?.unsubscribe();
    if (control.ordinaryReason !== undefined) {
      // Edits made here belong to the ordinary draft even after returning from the translation step.
      const active = control;
      this.statusReasonEditSubscription = active.valueChanges.subscribe(value => {
        active.ordinaryReason = { value, dirty: active.dirty };
      });
    }
    this.statusReasonControl.set(control);
  }

  public ngOnDestroy(): void {
    this.commentsSubscription?.unsubscribe();
    this.statusReasonLanguageSubscription?.unsubscribe();
    this.statusReasonEditSubscription?.unsubscribe();
    super.ngOnDestroy();
  }

  public setUpdateCaseFlagTitle(flagDetail: FlagDetail): string {
    switch (this.displayContextParameter) {
      case CaseFlagDisplayContextParameter.UPDATE:
      case CaseFlagDisplayContextParameter.UPDATE_2_POINT_1:
        if (flagDetail?.name) {
          const subTypeValue = flagDetail.subTypeValue || flagDetail.subTypeValue_cy
            ? flagDetail.subTypeValue || flagDetail.subTypeValue_cy
            : null;
          const otherDescription = flagDetail.otherDescription || flagDetail.otherDescription_cy
            ? flagDetail.otherDescription || flagDetail.otherDescription_cy
            : null;
          const description = subTypeValue ? subTypeValue : otherDescription;
          this.updateFlagDescription = `"${flagDetail.name}${description ? `, ${description}` : ''}"`;
          return CaseFlagWizardStepTitle.UPDATE_FLAG_TITLE;
        }
        this.updateFlagDescription = '';
        return `${CaseFlagWizardStepTitle.UPDATE_FLAG_TITLE}`;
      case CaseFlagDisplayContextParameter.UPDATE_EXTERNAL:
        this.updateFlagDescription = '';
        return CaseFlagWizardStepTitle.UPDATE_FLAG_TITLE_EXTERNAL;
      default:
        this.updateFlagDescription = '';
        return CaseFlagWizardStepTitle.NONE;
    }
  }

  public onNext(): void {
    // Validate flag comments and status reason entry
    this.validateTextEntry();
    this.validateTranslationNeeded();
    this.validateStatusReasonLength();

    if (this.errorMessages.length === 0 && this.internalUser2Point1EnabledUpdate) {
      this.selectStatusReasonControl(this.authoredStatusReasonField);
      const authoredReason = this.statusReasonControl() as FlagStatusReasonControl | null;
      if (!this.formGroup.value.flagIsWelshTranslationNeeded && authoredReason?.ordinaryReason !== undefined) {
        // The chosen reason is part of this accepted update even if it was edited while translating.
        this.statusReasonEditSubscription?.unsubscribe();
        delete authoredReason.ordinaryReason;
      }
    }

    // Set selected flag status to "Inactive" if update is by external user
    if (this.externalUserUpdate) {
      this.formGroup.get(CaseFlagFormFields.STATUS)?.setValue((Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[])[2]);
    }

    // Return case flag field state, error messages, and selected flag detail to the parent. The selected flag must be
    // re-emitted because the parent component repopulates this on handling this EventEmitter
    this.caseFlagStateEmitter.emit({
      currentCaseFlagFieldState: CaseFlagFieldState.FLAG_UPDATE,
      errorMessages: this.errorMessages,
      selectedFlag: this.selectedFlag,
    });

    window.scrollTo(0, 0);
  }

  public validateTranslationNeeded(): void {
    // it is possible that the user can select to have translation and then navigate back to remove the required translation in the same journey
    // this function will check the user does not have any of the translation fields applied and remove if they do
    const flagDetails = this.selectedFlag.flagDetailDisplay.flagDetail;
    const isTranslationRequired = this.formGroup.value.flagIsWelshTranslationNeeded;
    const hasTranslationFields = (flagDetails.flagComment_cy || flagDetails.otherDescription || flagDetails.otherDescription_cy);
    if (!isTranslationRequired) {
      // English source text must survive discarding translation draft controls.
      if (hasTranslationFields) {
        flagDetails.flagComment_cy = null;
        flagDetails.otherDescription_cy = null;
      }
      this.formGroup.removeControl('flagComment_cy');
      this.formGroup.removeControl('otherDescription');
      this.formGroup.removeControl('otherDescription_cy');
      if (!this.internalUser2Point1EnabledUpdate) {
        return;
      }
      const translationReasonField = this.alternateStatusReasonField;
      const translationNeededControl = this.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED);
      if (translationNeededControl?.dirty && !translationNeededControl.value) {
        // Toolkit discards the saved Welsh reason when the user turns translation off, regardless of UI language.
        this.flagDetail.flagUpdateComment_cy = null;
        this.formGroup.removeControl(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH);
        if (translationReasonField !== CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH) {
          this.restoreOrdinaryStatusReason(translationReasonField);
        }
      } else {
        const clearedTranslationReason = this.restoreOrdinaryStatusReason(translationReasonField);
        if (clearedTranslationReason && translationReasonField === CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH) {
          this.flagDetail.flagUpdateComment_cy = null;
        }
      }
    }
  }

  private restoreOrdinaryStatusReason(field: CaseFlagFormFields): boolean {
    const translationReasonControl = this.formGroup.get(field) as FlagStatusReasonControl | null;
    const ordinaryReason = translationReasonControl?.ordinaryReason;
    if (ordinaryReason === null) {
      this.formGroup.removeControl(field);
      return true;
    } else if (ordinaryReason) {
      const restoredControl = new FormControl(ordinaryReason.value);
      if (ordinaryReason.dirty) {
        restoredControl.markAsDirty();
      }
      this.formGroup.setControl(field, restoredControl);
    }
    return false;
  }

  public onMakeInactive(): void {
    // Set selected flag status to "Inactive" on screen and in the FormGroup
    this.selectedFlag.flagDetailDisplay.flagDetail.status = CaseFlagStatus.INACTIVE;
    this.formGroup.get(CaseFlagFormFields.STATUS)?.setValue((Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[])[2]);
  }

  private validateTextEntry(): void {
    this.commentsNotEnteredErrorMessage = null;
    this.commentsCharLimitErrorMessage = null;
    this.statusReasonNotEnteredErrorMessage = null;
    this.statusReasonCharLimitErrorMessage = null;
    this.errorMessages = [];
    // Validation should fail if the flag has an existing comment and it has been deleted on screen; conversely, if there
    // is no existing comment then one is not required for validation to pass
    const comment = this.formGroup.get(CaseFlagFormFields.COMMENTS)?.value;
    if (!comment && (this.flagDetail.flagComment || this.flagDetail.flagComment_cy)) {
      this.commentsNotEnteredErrorMessage = !this.displayContextParameter
        ? UpdateFlagErrorMessage.NONE
        : UpdateFlagErrorMessage.FLAG_COMMENTS_NOT_ENTERED;
      this.errorMessages.push({
        title: '',
        description: this.commentsNotEnteredErrorMessage,
        fieldId: CaseFlagFormFields.COMMENTS
      });
    }

    if (comment && comment.length > this.textMaxCharLimit) {
      this.commentsCharLimitErrorMessage = UpdateFlagErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED;
      this.errorMessages.push({
        title: '',
        description: UpdateFlagErrorMessage.FLAG_COMMENTS_CHAR_LIMIT_EXCEEDED,
        fieldId: CaseFlagFormFields.COMMENTS
      });
    }

    const statusReason = this.formGroup.get(this.authoredStatusReasonField)?.value;
    const flagStatusNotApprovedKey = (Object.keys(CaseFlagStatus) as (keyof typeof CaseFlagStatus)[]).find((key) => CaseFlagStatus[key] === CaseFlagStatus.NOT_APPROVED);
    // Status reason is mandatory if flag status is "Not approved" or user is external
    if (this.formGroup.get(CaseFlagFormFields.STATUS)?.value === flagStatusNotApprovedKey && !statusReason) {
      this.selectStatusReasonControl(this.authoredStatusReasonField);
      this.statusReasonNotEnteredErrorMessage = UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED;
      this.errorMessages.push({
        title: '',
        description: UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      });
    }

    if (this.externalUserUpdate && !statusReason) {
      this.statusReasonNotEnteredErrorMessage = UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL;
      this.errorMessages.push({
        title: '',
        description: UpdateFlagErrorMessage.STATUS_REASON_NOT_ENTERED_EXTERNAL,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      });
    }
  }

  private validateStatusReasonLength(): void {
    if (this.statusReasonNotEnteredErrorMessage) {
      return;
    }

    const invalidField = [this.authoredStatusReasonField, ...(this.internalUser2Point1EnabledUpdate ? [this.alternateStatusReasonField] : [])]
      .find(field => this.hasOverlengthStatusReason(field));
    if (invalidField === undefined) {
      return;
    }

    this.selectStatusReasonControl(invalidField);
    this.statusReasonCharLimitErrorMessage = UpdateFlagErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED;
    this.errorMessages.push({
      title: '',
      description: this.statusReasonCharLimitErrorMessage,
      fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
    });
  }

  private hasOverlengthStatusReason(field: CaseFlagFormFields): boolean {
    const control = this.formGroup.get(field);
    if (!(control?.value?.length > this.textMaxCharLimit)) {
      return false;
    }
    const savedReason = field === CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH
      ? this.flagDetail.flagUpdateComment_cy
      : this.flagDetail.flagUpdateComment;
    return !this.internalUser2Point1EnabledUpdate || control.dirty || control.value !== savedReason;
  }

  public next() {
    this.onNext();

    if (this.errorMessages.length === 0) {
      super.next();
    }
  }
}
