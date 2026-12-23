import { ChangeDetectorRef, Component, Input, OnDestroy, OnInit, Optional } from '@angular/core';
import { Subject } from 'rxjs';
import { Activity, ActivityInfo, DisplayMode } from '../../domain/activity/activity.model';
import { ActivityPollingService } from '../../services/activity/activity.polling.service';

@Component({
  selector: 'ccd-activity',
  templateUrl: './activity.component.html',
  styleUrls: ['./activity.component.css'],
  standalone: false
})
export class ActivityComponent implements OnInit, OnDestroy {
  public activity: Activity;
  public dspMode = DisplayMode;

  public viewersText: string;
  public editorsText: string;

  public subscription: Subject<Activity>;

  @Input()
  public caseId: string;

  @Input()
  public displayMode: DisplayMode;
  public editorsLiterals: Record<string, string> = {};
  public viewersLiterals: Record<string, string> = {};

  constructor(private readonly activityPollingService: ActivityPollingService,
    @Optional() private readonly changeDetectorRef?: ChangeDetectorRef) {}

  public ngOnInit() {
    this.activity = new Activity();
    this.activity.caseId = this.caseId;
    this.activity.editors = [];
    this.activity.unknownEditors = 0;
    this.activity.viewers = [];
    this.activity.unknownViewers = 0;
    this.viewersText = '';
    this.editorsText = '';
    this.subscription = this.activityPollingService.subscribeToActivity(this.caseId, newActivity => this.onActivityChange(newActivity));
  }

  public onActivityChange(newActivity: Activity) {
    this.activity = newActivity;
    const viewers = this.buildActivityDescription(this.activity.viewers, this.activity.unknownViewers, false);
    this.viewersText = viewers.text;
    this.viewersLiterals = viewers.literals;
    const editors = this.buildActivityDescription(this.activity.editors, this.activity.unknownEditors, true);
    this.editorsText = editors.text;
    this.editorsLiterals = editors.literals;
    this.changeDetectorRef?.markForCheck();
  }

  public isActivityEnabled() {
    return this.activityPollingService.isEnabled;
  }

  public isActiveCase() {
    return this.activity.editors.length || this.activity.viewers.length || this.activity.unknownEditors || this.activity.unknownViewers;
  }

  public viewersPresent(): boolean {
    return (this.activity.viewers.length > 0 || this.activity.unknownViewers > 0);
  }

  public editorsPresent(): boolean {
    return (this.activity.editors.length > 0 || this.activity.unknownEditors > 0);
  }

  public ngOnDestroy(): void {
    if (this.subscription) {
      this.subscription.complete();
    }
  }

  // Preserve the Toolkit public argument contract until its consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public generateDescription(prefix: string, suffix: string, namesArray: ActivityInfo[], unknownCount: any) {
    let resultText = prefix;
    resultText += namesArray.map(activityInfo => `${activityInfo.forename} ${activityInfo.surname}`).join(', ');
    if (unknownCount > 0) {
      resultText += (namesArray.length > 0 ? ` and ${unknownCount} other` : `${unknownCount} user`);
      resultText += ( unknownCount > 1 ? 's' : '');
    } else {
      resultText = this.replaceLastCommaWithAnd(resultText);
    }
    if (suffix.length > 0) {
      if (namesArray.length + unknownCount > 1) {
        resultText += ` are ${suffix}`;
      } else {
        resultText += ` is ${suffix}`;
      }
    }
    return resultText;
  }

  private buildActivityDescription(
    namesArray: ActivityInfo[], unknownCount: number, editors: boolean
  ): { text: string; literals: Record<string, string> } {
    const names = (namesArray ?? [])
      .map(person => [person.forename, person.surname].filter(Boolean).join(' '))
      .filter(Boolean);
    const count = Number.isFinite(unknownCount) ? Math.max(0, unknownCount) : 0;
    const literals: Record<string, string> = {};
    const plural = count === 1 ? 'user' : 'users';
    const namesPlaceholder = this.namesPlaceholder(names, literals);

    if (editors) {
      if (names.length > 0) {
        if (count > 0) {
          literals.unknownCount = String(count);
          return { text: `This case is being updated by ${namesPlaceholder} and %unknownCount% other ${plural}`, literals };
        }
        return { text: `This case is being updated by ${namesPlaceholder}`, literals };
      }
      if (count > 0) {
        literals.unknownCount = String(count);
        return { text: `This case is being updated by %unknownCount% ${plural}`, literals };
      }
      return { text: '', literals };
    }

    if (names.length > 0) {
      if (count > 0) {
        literals.unknownCount = String(count);
        return { text: `${namesPlaceholder} and %unknownCount% other ${plural} are viewing this case`, literals };
      }
      return { text: `${namesPlaceholder} ${names.length > 1 ? 'are' : 'is'} viewing this case`, literals };
    }
    if (count > 0) {
      literals.unknownCount = String(count);
      return { text: `%unknownCount% ${plural} ${count > 1 ? 'are' : 'is'} viewing this case`, literals };
    }
    return { text: '', literals };
  }

  private namesPlaceholder(names: string[], literals: Record<string, string>): string {
    const placeholders = names.map((name, index) => {
      const key = `name${index}`;
      literals[key] = name;
      return `%${key}%`;
    });
    if (placeholders.length <= 1) return placeholders[0] ?? '';
    return `${placeholders.slice(0, -1).join(', ')} and ${placeholders[placeholders.length - 1]}`;
  }

  private replaceLastCommaWithAnd(str: string): string {
    return str.trim().replace(/,([^,]*)$/, ' and $1').split('  ').join(' ');
  }
}
