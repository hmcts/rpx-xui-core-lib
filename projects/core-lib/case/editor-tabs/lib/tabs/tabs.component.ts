import { AfterContentInit, Component, ContentChildren, ElementRef, Input, QueryList, ViewChildren } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TabComponent } from './tab.component';

@Component({
  selector: 'cut-tabs',
  templateUrl: './tabs.component.html',
  styleUrls: [
    './tabs.component.scss'
  ],
  standalone: false
})
export class TabsComponent implements AfterContentInit {

  @Input() public ariaLabel = 'Sections';

  @ViewChildren('tab') public tabs!: QueryList<ElementRef>;

  @ContentChildren(TabComponent)
  public panels: QueryList<TabComponent>;

  private readonly panelIds: string[] = [];

  constructor(private readonly route: ActivatedRoute) {}

  public ngAfterContentInit(): void {
    this.panels.forEach((panel) => this.panelIds.push(panel.id));

    this.show(this.route.snapshot.fragment);
  }

  public show(id: string) {
    const panels: TabComponent[] = this.panels.toArray();

    id = id || panels[0].id;

    /* istanbul ignore else */
    if (0 > this.panelIds.indexOf(id)) {
      id = panels[0].id;
    }

    panels.forEach((panel) => panel.selected = id === panel.id);
  }

  public onKeydown(event: KeyboardEvent, index: number): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const tabs = this.tabs.toArray();
    const count = tabs.length;
    if (count === 0 || index >= count) return;
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight': nextIndex = (index + 1) % count; break;
      case 'ArrowLeft': nextIndex = (index + count - 1) % count; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = count - 1; break;
      default: return;
    }

    event.preventDefault();
    tabs[nextIndex].nativeElement.focus();
    tabs[nextIndex].nativeElement.click();
  }
}
