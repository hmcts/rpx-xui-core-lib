import { Injectable } from '@angular/core';
import { BehaviorSubject, type Observable } from 'rxjs';
import type { FilterPersistence } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import type { FilterError, FilterSetting } from './filter.model';

@Injectable({
  providedIn: 'root'
})
export class FilterService {
  public givenErrors: BehaviorSubject<FilterError[]> = new BehaviorSubject<FilterError[]>(null);
  public isInitialSetting = false;
  private readonly filterSettings: { [id: string]: FilterSetting } = {};
  private readonly streams: { [id: string]: BehaviorSubject<FilterSetting> } = {};

  public persist(setting: FilterSetting, persistence: FilterPersistence): void {
    setting = { ...setting };
    delete (setting as FilterSetting & { idamId?: string }).idamId;
    switch (persistence) {
      case 'local':
        this.persistLocal(setting);
        break;
      case 'session':
        this.persistSession(setting);
        break;
      default:
        break;
    }
    this.persistMemory(setting);
    this.updateStreams(setting);
  }

  public get(id: string): FilterSetting | null {
    if (this.filterSettings[id]) {
      const setting = this.filterSettings[id];
      if (!setting.ownerHash || this.isSameUser(setting)) return setting;
      delete this.filterSettings[id];
    }
    const localSetting = localStorage.getItem(id);
    if (localSetting) {
      const setting: FilterSetting = JSON.parse(localSetting);
      const ownerHash = this.getOwnerHash();
      if (ownerHash && setting.ownerHash === ownerHash) {
        // A legacy session entry must not override the restored local filter.
        sessionStorage.removeItem(id);
        return setting;
      }
      if ((setting as FilterSetting & { idamId?: string }).idamId
        || (ownerHash && setting.ownerHash && setting.ownerHash !== ownerHash)) {
        // Remove raw identifiers and settings proven to belong to another known owner.
        localStorage.removeItem(id);
      }
    }
    const sessionSetting = sessionStorage.getItem(id);
    if (sessionSetting) {
      return JSON.parse(sessionSetting);
    }
    return null;
  }

  private isSameUser(setting: FilterSetting): boolean {
    const ownerHash = this.getOwnerHash();
    return !!ownerHash && setting.ownerHash === ownerHash;
  }

  private getOwnerHash(): string | undefined {
    const userInfoStr = window.sessionStorage.getItem('userDetails');
    return userInfoStr ? JSON.parse(userInfoStr).filterOwnerHash : undefined;
  }

  public getStream(id: string): Observable<FilterSetting> {
    if (!this.streams[id]) {
      this.streams[id] = new BehaviorSubject<FilterSetting>(this.get(id));
    }
    return this.streams[id].asObservable();
  }

  /** Re-read persisted settings after the host updates session user details. */
  public refreshStreams(): void {
    for (const [id, stream] of Object.entries(this.streams)) {
      const setting = this.get(id);
      if (setting) {
        this.filterSettings[id] = setting;
      } else {
        delete this.filterSettings[id];
      }
      stream.next(setting);
    }
  }

  public clearSessionAndLocalPersistance(id: string): void {
    sessionStorage.removeItem(id);
    localStorage.removeItem(id);
    if (this.filterSettings[id] !== undefined) {
      this.filterSettings[id] = null;
    }
    if (this.streams[id] !== undefined) {
      this.streams[id].next(null);
    }
  }

  private persistLocal(setting: FilterSetting): void {
    const ownerHash = this.getOwnerHash();
    if (!ownerHash) {
      // Without an owner reference, retain selections only in this session.
      delete setting.ownerHash;
      this.persistSession(setting);
      return;
    }
    setting.ownerHash = ownerHash;
    window.localStorage.setItem(setting.id, JSON.stringify(setting));
    sessionStorage.removeItem(setting.id);
  }

  private persistSession(setting: FilterSetting): void {
    sessionStorage.setItem(setting.id, JSON.stringify(setting));
    localStorage.removeItem(setting.id);
  }

  private persistMemory(setting: FilterSetting): void {
    this.filterSettings[setting.id] = setting;
  }

  private updateStreams(setting: FilterSetting): void {
    if (this.streams[setting.id]) {
      this.streams[setting.id].next(setting);
    }
  }

  public getUserId(): string {
    const userInfoStr = window.sessionStorage.getItem('userDetails');
    let userId: string;
    if (userInfoStr) {
      const userInfo = JSON.parse(userInfoStr);
      userId = userInfo.id ? userInfo.id : userInfo.uid;
    }
    return userId;
  }
}
