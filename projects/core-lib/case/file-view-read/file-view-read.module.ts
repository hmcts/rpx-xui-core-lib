import { ReactiveFormsModule } from '@angular/forms';
import { OverlayModule } from '@angular/cdk/overlay';
import { CdkTreeModule } from '@angular/cdk/tree';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseFileViewFieldComponent } from './lib/case-file-view/case-file-view-field.component';
import { CaseFileViewFolderDocumentActionsComponent } from './lib/case-file-view/components/case-file-view-folder/case-file-view-folder-document-actions/case-file-view-folder-document-actions.component';
import { CaseFileViewFolderSortComponent } from './lib/case-file-view/components/case-file-view-folder/case-file-view-folder-sort/case-file-view-folder-sort.component';
import { CaseFileViewFolderToggleComponent } from './lib/case-file-view/components/case-file-view-folder/case-file-view-folder-toggle/case-file-view-folder-toggle.component';
import { CaseFileViewFolderComponent } from './lib/case-file-view/components/case-file-view-folder/case-file-view-folder.component';
import { CaseFileViewFolderSelectorComponent } from './lib/case-file-view/components/case-file-view-folder-selector/case-file-view-folder-selector.component';
import { CaseFileViewOverlayMenuComponent } from './lib/case-file-view/components/shared/case-file-view-overlay-menu/case-file-view-overlay-menu.component';

const declarations = [
  CaseFileViewFieldComponent,
  CaseFileViewFolderComponent,
  CaseFileViewFolderDocumentActionsComponent,
  CaseFileViewFolderSortComponent,
  CaseFileViewFolderToggleComponent,
  CaseFileViewFolderSelectorComponent,
  CaseFileViewOverlayMenuComponent
];

@NgModule({
  imports: [CommonModule, ReactiveFormsModule, CdkTreeModule, OverlayModule, FieldReadModule, MediaViewerModule],
  declarations,
  exports: declarations
})
export class FileViewReadModule {}
