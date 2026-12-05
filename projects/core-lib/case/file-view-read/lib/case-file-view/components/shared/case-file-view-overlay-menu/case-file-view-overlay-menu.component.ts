import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CaseFileViewOverlayMenuItem } from './case-file-view-overlay-menu-item.model';

@Component({
  selector: 'ccd-case-file-view-overlay-menu',
  templateUrl: './case-file-view-overlay-menu.component.html',
  styleUrls: ['./case-file-view-overlay-menu.component.scss'],
  standalone: false
})
export class CaseFileViewOverlayMenuComponent {
  @Input() public title: string = '';
  @Input() public menuItems: CaseFileViewOverlayMenuItem[];
  @Input() public triggerLabel = 'More options';

  @ViewChild('triggerButton') private triggerButton!: ElementRef<HTMLButtonElement>;
  @ViewChild('menuElement') private menuElement!: ElementRef<HTMLElement>;

  @Input() public isOpen = false;
  @Output() public isOpenChange = new EventEmitter<boolean>();

  public closeOverlay(): void {
    this.isOpen = false;
    this.isOpenChange.emit(false);
    setTimeout(() => this.triggerButton?.nativeElement.focus(), 0);
  }

  public setOpen(): void {
    if (this.isOpen) {
      this.closeOverlay();
      return;
    }
    this.isOpen = true;
    this.isOpenChange.emit(true);
    setTimeout(() => this.focusMenuItem(0), 0);
  }

  public activateItem(action: () => void): void {
    action();
    this.closeOverlay();
  }

  public handleMenuKeydown(event: KeyboardEvent): void {
    const items = this.menuElement?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]');
    if (!items?.length) {
      return;
    }
    const currentIndex = Array.from(items).indexOf(document.activeElement as HTMLElement);
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        this.closeOverlay();
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.focusMenuItem((currentIndex + 1) % items.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.focusMenuItem((currentIndex - 1 + items.length) % items.length);
        break;
      case 'Home':
        event.preventDefault();
        this.focusMenuItem(0);
        break;
      case 'End':
        event.preventDefault();
        this.focusMenuItem(items.length - 1);
        break;
      default:
        break;
    }
  }

  private focusMenuItem(index: number): void {
    const items = this.menuElement?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]');
    items?.item(index)?.focus();
  }
}
