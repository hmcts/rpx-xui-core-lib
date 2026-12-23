import { ChangeDetectorRef, Component, Input, Optional } from '@angular/core';

@Component({
  selector: 'cut-tab',
  templateUrl: './tab.component.html',
  styleUrls: [
    './tabs.component.scss'
  ],
  standalone: false
})
export class TabComponent {

  @Input()
  public id: string;

  @Input()
  public title: string;

  private isSelected: boolean;

  public constructor(@Optional() private readonly cdRef: ChangeDetectorRef | null = null) {}

  @Input()
  public get selected(): boolean {
    return this.isSelected;
  }

  public set selected(value: boolean) {
    this.isSelected = value;
    this.cdRef?.markForCheck();
  }

}
