import { Component, EventEmitter, Inject, Input, Optional, Output } from '@angular/core';
import { HEADER_PROFILE_CACHE, HEADER_PROFILE_NOTIFIER, HeaderProfileCache, HeaderProfileNotifier } from '../header-profile.tokens';

@Component({
  selector: 'cut-header-bar',
  templateUrl: './header-bar.html',
  styleUrls: ['./header-bar.scss'],
  standalone: false
})
export class HeaderBarComponent {

  constructor(
    @Optional() @Inject(HEADER_PROFILE_CACHE) private readonly profileService: HeaderProfileCache | null,
    @Optional() @Inject(HEADER_PROFILE_NOTIFIER) private readonly profileNotifier: HeaderProfileNotifier | null
  ) {}

  @Input()
  public title: string;

  @Input()
  public isSolicitor: boolean;

  @Input()
  public username: string;

  @Output()
  // Preserve the Toolkit contract until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly signOutRequest: EventEmitter<any> = new EventEmitter();

  public signOut() {
    this.profileService?.clearProfileCache();
    this.profileNotifier?.clearProfile();
    this.signOutRequest.emit();
  }
}
