import { MatDialogConfig } from '@angular/material/dialog';

export function initDialog(): MatDialogConfig {
  const config = new MatDialogConfig();
  config.disableClose = true;
  config.autoFocus = true;
  config.width = '550px';
  config.maxWidth = '90vw';
  config.maxHeight = '90vh';
  config.panelClass = 'dialog';
  config.closeOnNavigation = false;
  return config;
}
