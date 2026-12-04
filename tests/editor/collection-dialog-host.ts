import { firstValueFrom } from 'rxjs';
import { Pipe, PipeTransform, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { initDialog } from '../../projects/core-lib/case/editor-source/lib/shared/components/helpers/init-dialog-helper';
import { DeleteOrCancelDialogComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/delete-or-cancel-dialog/delete-or-cancel-dialog.component';
import { DocumentDialogComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/document-dialog/document-dialog.component';
import { RemoveDialogComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/remove-dialog/remove-dialog.component';
import { SaveOrDiscardDialogComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/dialogs/save-or-discard-dialog/save-or-discard-dialog.component';

@Pipe({ name: 'rpxTranslate', standalone: false })
export class TranslateStub implements PipeTransform { transform(value: string) { return value; } }

export const dialogs: Type<{ cancel(): void }>[] = [DeleteOrCancelDialogComponent, DocumentDialogComponent, RemoveDialogComponent, SaveOrDiscardDialogComponent];

export async function createDialog(index: number) {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [MatDialogModule], declarations: [...dialogs, TranslateStub], providers: [provideNoopAnimations()]
  }).compileComponents();
  const ref = TestBed.inject(MatDialog).open(dialogs[index], initDialog());
  ref.componentRef.changeDetectorRef.detectChanges();
  ref.afterClosed().subscribe((value: string) => { document.body.dataset.dialogResult = value; });
  await firstValueFrom(ref.afterOpened());
  return ref;
}
