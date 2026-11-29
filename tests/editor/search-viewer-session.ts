import { Store } from '@ngrx/store';
import { vi } from 'vitest';

export function connectFixtureViewer(store: Store): string[] {
  const connections: string[] = [];
  vi.stubGlobal('WebSocket', class {
    constructor(url: string) { connections.push(url); }
  });
  // Establish the real viewer effect's connection without opening a socket.
  store.dispatch({
    type: '[Icp] Join Socket Session',
    payload: {
      username: 'fixture-reader',
      token: 'fixture-token',
      session: {
        connectionUrl: 'ws://127.0.0.1:9',
        sessionId: 'fixture-session',
        caseId: 'fixture-case',
        documentId: 'fixture-document'
      }
    }
  });
  return connections;
}
