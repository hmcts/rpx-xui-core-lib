import { safeJsonParse } from '../../../json-utils';
import { SessionStorageService } from '../../../services/session/session-storage.service';
import { CLIENT_CONTEXT_KEY } from '../domain/client-context-key';

export const EVENT_START_FIRST_PAGE_REDIRECT = 'eventStartFirstPageRedirect';

export function convertNonASCIICharacter(character: string): string {
  if (character === '£') {
    // pound sign will be frequently used and works for btoa despite being non-ASCII
    // note: this could be done for other characters provided they work for btoa()
    return character;
  }
  // Note: Will convert to HTML entity
  return CaseEditUtils.PREFIX + character.charCodeAt(0) + CaseEditUtils.SUFFIX;
}

export class CaseEditUtils {

  public static readonly PREFIX = '&#';
  public static readonly SUFFIX = ';';

  public convertNonASCIICharacters(rawString: string): string {
    return rawString ? rawString.replace(/&/g, '&#38;').replace(/[^\x20-\x7E]/g, function (c) {
      return convertNonASCIICharacter(c);
    }) : '';
  }

  public convertHTMLEntities(editedString: string): string {
    return editedString.replace(/&#(\d+);/g, (entity, code) => {
      const value = Number(code);
      return value <= 65535 ? String.fromCharCode(value) : entity;
    });
  }
}

export function removeTaskFromClientContext(sessionStorageService: SessionStorageService): void {
  if (!sessionStorageService) {
    return;
  }
  const clientContextString = sessionStorageService.getItem(CLIENT_CONTEXT_KEY);
  const clientContext = safeJsonParse<{ client_context?: { user_task?: unknown } }>(clientContextString, null);
  if (clientContext?.client_context?.user_task) {
    delete clientContext.client_context.user_task;
    sessionStorageService.setItem(CLIENT_CONTEXT_KEY, JSON.stringify(clientContext));
  }
} 
