import { firstValueFrom, take, toArray } from 'rxjs';
import type { GameNotice } from '../../src/modules/shared/application/ports/game-notifier.port.js';
import { InMemoryGameNotifier } from '../../src/modules/shared/infrastructure/live/in-memory-game-notifier.js';
import { noticeFor } from '../../src/modules/shared/interfaces/http/game-notice.js';
import { tokenLifetimeMs } from '../../src/modules/shared/interfaces/http/token-lifetime.js';

describe('noticeFor', () => {
  it('gives no notice for reads, previews and things that are not of a game', () => {
    expect(noticeFor('GET', '/v1/actions/a1', { gameId: 'g' })).toBeNull();
    expect(noticeFor('POST', '/v1/actions/a1/spell/preview', { gameId: 'g' })).toBeNull();
    expect(noticeFor('POST', '/v1/tactical-games', { id: 'g' })).toBeNull();
    expect(noticeFor('POST', '/v1/poisons', {})).toBeNull();
    expect(noticeFor('PATCH', '/v1/actions/a1', {})).toBeNull();
  });

  it('names the steps of a game', () => {
    const game = { id: 'g', version: 4, round: 2, phase: 'phase_3' };
    expect(noticeFor('POST', '/v1/tactical-games/g/phases/start', game)).toEqual({
      event: 'game.phase-started',
      gameId: 'g',
      entity: { kind: 'game', id: 'g', version: 4 },
      summary: { round: 2, phase: 'phase_3' },
    });
    expect(noticeFor('POST', '/v1/tactical-games/g/rounds/start', game)?.event).toBe('game.round-started');
    expect(noticeFor('POST', '/v1/tactical-games/g/finish', game)?.event).toBe('game.finished');
    expect(noticeFor('POST', '/v1/tactical-games/g/initiatives/randomize', undefined)?.event).toBe('game.initiatives-rolled');
    expect(noticeFor('DELETE', '/v1/tactical-games/g', undefined)?.event).toBe('game.deleted');
    expect(noticeFor('PATCH', '/v1/tactical-games/g/', game)?.summary).toEqual({ change: 'settings' });
    expect(noticeFor('PUT', '/v1/tactical-games/g/sides', game)?.summary).toEqual({ change: 'sides' });
    expect(noticeFor('POST', '/v1/tactical-games/g/fear-checks', [])?.event).toBe('game.updated');
  });

  it('tells a declared action from one that goes on and one that is over', () => {
    const action = { id: 'a1', gameId: 'g', actorId: 'x', actionType: 'melee_attack', status: 'declared', version: 1 };
    expect(noticeFor('POST', '/v1/actions/', action)).toEqual({
      event: 'action.declared',
      gameId: 'g',
      entity: { kind: 'action', id: 'a1', version: 1 },
      summary: { actorId: 'x', actionType: 'melee_attack', freeAction: false, status: 'declared', step: null },
    });
    const rolled = noticeFor('PATCH', '/v1/actions/a1/attack/roll', { ...action, status: 'pending_roll' });
    expect(rolled).toMatchObject({ event: 'action.updated', summary: { step: 'attack/roll' } });
    expect(noticeFor('PATCH', '/v1/actions/a1/attack/apply', { ...action, status: 'completed' })?.event).toBe('action.resolved');
  });

  it('takes the game of a write without a body from what the guard found', () => {
    const target = { gameId: 'g', actorId: 'x', actionType: 'maneuver' };
    expect(noticeFor('DELETE', '/v1/actions/a1', undefined, target)).toMatchObject({
      event: 'action.deleted',
      gameId: 'g',
      entity: { id: 'a1' },
      summary: { actorId: 'x', actionType: 'maneuver' },
    });
    expect(noticeFor('DELETE', '/v1/actor-rounds/r1/effects/e1', undefined, target)).toEqual({
      event: 'actor-round.updated',
      gameId: 'g',
      entity: { kind: 'actor-round', id: 'r1', version: undefined },
      summary: { actorId: 'x', change: 'effects' },
    });
    expect(noticeFor('PATCH', '/v1/actor-rounds/r1/hp', { gameId: 'g', actorId: 'y', version: 3 })?.summary).toEqual({
      actorId: 'y',
      change: 'hp',
    });
  });
});

describe('InMemoryGameNotifier', () => {
  const notice = (gameId: string, event = 'game.updated'): GameNotice => ({
    event,
    gameId,
    at: '2026-12-06T10:00:00.000Z',
    by: { userId: 'u', name: 'ana' },
    client: null,
    entity: { kind: 'game', id: gameId },
    summary: {},
  });

  it('sends the notices of a game to its streams only, numbered, after saying it is ready', async () => {
    const notifier = new InMemoryGameNotifier();
    const received = firstValueFrom(notifier.stream('g1').pipe(take(3), toArray()));
    const other = firstValueFrom(notifier.stream('g2').pipe(take(2), toArray()));
    notifier.notify(notice('g1'));
    notifier.notify(notice('g2', 'game.finished'));
    notifier.notify(notice('g1', 'action.declared'));
    expect((await received).map(message => [message.id, message.type])).toEqual([
      [undefined, 'ready'],
      ['1', 'game.updated'],
      ['2', 'action.declared'],
    ]);
    expect((await other)[1]).toMatchObject({ id: '1', type: 'game.finished' });
    // Nobody listens any more.
    expect(notifier.listeners('g1')).toBe(0);
    expect(() => notifier.notify(notice('g1'))).not.toThrow();
  });

  it('ends the streams of a game that is closed', async () => {
    const notifier = new InMemoryGameNotifier();
    const all = firstValueFrom(notifier.stream('g1').pipe(toArray()));
    notifier.close('g1');
    expect((await all).map(message => message.type)).toEqual(['ready']);
  });

  it('beats while nothing happens', () => {
    vi.useFakeTimers();
    try {
      const notifier = new InMemoryGameNotifier();
      const types: string[] = [];
      const subscription = notifier.stream('g1').subscribe(message => types.push(message.type));
      vi.advanceTimersByTime(51_000);
      subscription.unsubscribe();
      expect(types).toEqual(['ready', 'ping', 'ping']);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('tokenLifetimeMs', () => {
  const token = (payload: object) => `Bearer x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`;

  it('reads the expiry of the token', () => {
    expect(tokenLifetimeMs(token({ exp: 1_000 }), 400_000)).toBe(600_000);
    expect(tokenLifetimeMs(token({ exp: 1 }), 400_000)).toBe(0);
    expect(tokenLifetimeMs(token({}))).toBe(30 * 60_000);
    expect(tokenLifetimeMs(undefined)).toBe(30 * 60_000);
    expect(tokenLifetimeMs('Bearer nonsense')).toBe(30 * 60_000);
  });
});
