import type { GameNotice } from '../../application/ports/game-notifier.port.js';

/** What a guard already knows of the target of a write, left on the request for the notice (workspace spec 111). */
export type NoticeTarget = { gameId: string; actorId?: string; actionType?: string };

type Fields = Record<string, unknown>;
const text = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const number = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

const closedActionStatuses = ['completed', 'interrupted', 'expired', 'carried'];

/** Writes that change nothing of a game anybody else is looking at. */
const silent = [/^POST \/v1\/actions\/[^/]+\/spell\/preview$/, /^POST \/v1\/tactical-games\/?$/];

export type NoticeDraft = Pick<GameNotice, 'event' | 'gameId' | 'entity' | 'summary'>;

/**
 * The notice of a write that ended well, from its route and its answer. Every route that changes a game gives one
 * (decision 3: clients are told of any change), so a new endpoint needs nothing here unless it deserves its own event.
 * `path` is the path of the request without the query; null when the request is not about a game.
 */
export function noticeFor(method: string, path: string, response: unknown, target?: NoticeTarget): NoticeDraft | null {
  const verb = method.toUpperCase();
  if (verb === 'GET' || verb === 'HEAD' || verb === 'OPTIONS') return null;
  const clean = path.replace(/\/+$/, '');
  if (silent.some(pattern => pattern.test(`${verb} ${clean}`))) return null;
  const body = (response && typeof response === 'object' ? response : {}) as Fields;
  const [, version, resource, id, ...rest] = clean.split('/');
  if (version !== 'v1') return null;
  const step = rest.join('/') || null;

  if (resource === 'tactical-games') {
    if (!id) return null;
    const entity = { kind: 'game' as const, id, version: number(body.version) };
    const of = (event: string, summary: NoticeDraft['summary'] = {}): NoticeDraft => ({ event, gameId: id, entity, summary });
    if (verb === 'DELETE' && !step) return of('game.deleted');
    if (step === 'phases/start') return of('game.phase-started', { round: number(body.round) ?? null, phase: text(body.phase) ?? null });
    if (step === 'rounds/start') return of('game.round-started', { round: number(body.round) ?? null });
    if (step === 'finish') return of('game.finished');
    if (step === 'initiatives/randomize') return of('game.initiatives-rolled');
    return of('game.updated', { change: step ?? 'settings' });
  }

  if (resource === 'actions') {
    const gameId = text(body.gameId) ?? target?.gameId;
    if (!gameId) return null;
    const status = text(body.status) ?? null;
    const summary = {
      actorId: text(body.actorId) ?? target?.actorId ?? null,
      actionType: text(body.actionType) ?? target?.actionType ?? null,
      freeAction: body.freeAction === true,
      status,
      step,
    };
    const entity = { kind: 'action' as const, id: text(body.id) ?? id ?? null, version: number(body.version) };
    const event =
      verb === 'POST' && !id
        ? 'action.declared'
        : verb === 'DELETE'
          ? 'action.deleted'
          : status && closedActionStatuses.includes(status)
            ? 'action.resolved'
            : 'action.updated';
    return { event, gameId, entity, summary };
  }

  if (resource === 'actor-rounds') {
    const gameId = text(body.gameId) ?? target?.gameId;
    if (!gameId || !id) return null;
    return {
      event: 'actor-round.updated',
      gameId,
      entity: { kind: 'actor-round', id, version: number(body.version) },
      // `hp`, `effects`, `initiative`, `injuries`...: the first segment says what changed.
      summary: { actorId: text(body.actorId) ?? target?.actorId ?? null, change: rest[0] ?? null },
    };
  }
  return null;
}
