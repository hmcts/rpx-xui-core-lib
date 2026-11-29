
import { Inject, Injectable, DOCUMENT } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ReadCookieService {
  private readonly document?: Document;

  // Preserve the Toolkit constructor type until consumers migrate.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(@Inject(DOCUMENT) doc?: any) {
    this.document = doc as Document;
  }

  public getCookie(key: string): string {
    const prefix = `${key}=`;
    return this.document?.cookie?.split(';')
      .map(row => row.trimStart())
      .find(row => row.startsWith(prefix))
      ?.slice(prefix.length) ?? '';
  }
}
