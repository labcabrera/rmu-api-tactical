import type { Observable } from 'rxjs';

/**
 * A notice that something of a tactical game changed (workspace spec 111). It carries no data of the game: whoever
 * gets it reads again through the REST endpoints, where the permissions are checked. `summary` holds only what a
 * client needs to say what happened.
 */
export interface GameNotice {
  /** `game.phase-started`, `action.declared`, `actor-round.updated`... */
  event: string;
  gameId: string;
  at: string;
  /** Who did it; null for the system. `name` is the one of the token: clients show the RMU nick when they know it. */
  by: { userId: string; name: string | null } | null;
  /** The browser tab that did it (header `X-RMU-Client`), so that it can tell its own notices apart. */
  client: string | null;
  entity: { kind: 'game' | 'action' | 'actor-round'; id: string | null; version?: number };
  summary: Record<string, string | number | boolean | null>;
}

/** One message of the stream of a game: a notice with its sequence number, or a heartbeat. */
export type GameStreamMessage = { id?: string; type: string; data: GameNotice | Record<string, never> };

/** Tells the open streams of a game that it changed. Implementations must never throw into the use case. */
export interface GameNotifier {
  notify(notice: GameNotice): void;
  /** The notices of a game from now on, with a heartbeat while there are none. Completes when the game is closed. */
  stream(gameId: string): Observable<GameStreamMessage>;
  /** Ends every stream of a game: it was deleted. */
  close(gameId: string): void;
}

export const GAME_NOTIFIER = Symbol('GameNotifier');
