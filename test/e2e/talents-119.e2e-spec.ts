import request from 'supertest';
import { AttackTableEntry, Fumble } from '../../src/modules/actions/domain/value-objects/action-attack.vo.js';
import type { CriticalEffect } from '../../src/modules/actions/domain/value-objects/critical-result.vo.js';
import type { CharacterSpellcasting } from '../../src/modules/strategic/application/ports/character-magic.port.js';
import { character, startApp, USERS, type E2eApp } from './support/app.js';

/*
 * Workspace spec 119: the Unbalancing critical of Reverberative Strength, the weapon an Iron Grip keeps after a fumble,
 * and the hits of Power Burn. Invented characters and numbers.
 */

type Alert = { id: string; type: string; status: string; result?: { outcome: string; total: number } };
type RoundBody = { id: string; actorId: string; hp: { current: number }; effects: { status: string }[]; alerts: Alert[] };
type Critical = { key: string; criticalType: string; criticalSeverity: string; status: string; traitId?: string };
type ActionBody = { id: string; attacks: { status: string; results: { criticals: Critical[] } }[] };

let e2e: E2eApp;

const SPELLBOOK: CharacterSpellcasting = {
  characterId: 'ember',
  realms: ['essence'],
  realmStatBonus: 8,
  level: 3,
  power: { max: 10, current: 10 },
  lists: [
    {
      skillId: 'base-spell-list',
      code: 'e2e-list',
      spellListId: 'list-1',
      name: 'E2E list',
      type: 'base',
      realms: ['essence'],
      ranks: 5,
      listTypeModifier: 5,
      spells: [
        {
          spell: {
            id: 'glow',
            name: 'E2E Glow',
            level: 1,
            modifiers: { type: 'utility', instant: true, resistance: { kind: 'none', modifier: null, scaling: null } },
          },
          powerPoints: 4,
        },
      ],
    },
  ],
};

beforeAll(async () => {
  e2e = await startApp();
  e2e.world.strategicGames.set('sg-1', { id: 'sg-1', owner: USERS.owner.sub, options: null });
  const fighter = character('ember');
  e2e.world.characters.set('ember', {
    ...fighter,
    traits: [
      { traitId: 'reverberative-strength', tier: 1 },
      { traitId: 'iron-grip', tier: 1, specialization: 'blade' },
      { traitId: 'power-burn', tier: 1 },
    ],
    attacks: fighter.attacks.map(attack => ({ ...attack, skillId: 'melee-weapon@blade' })),
  });
  e2e.world.characters.set('ash', character('ash'));
  e2e.world.spellcasting.set('ember', SPELLBOOK);
});

afterAll(async () => {
  await e2e?.stop();
});

const get = (url: string) => request(e2e.server).get(url).set('Authorization', e2e.auth('owner'));
const post = async (url: string, body: object = {}) => {
  const response = await request(e2e.server).post(url).set('Authorization', e2e.auth('owner')).send(body);
  expect(response.status, JSON.stringify(response.body)).toBeLessThan(300);
  return response.body as unknown;
};
const patch = async (url: string, body: object = {}) => {
  const response = await request(e2e.server).patch(url).set('Authorization', e2e.auth('owner')).send(body);
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body as ActionBody;
};

const start = async () => {
  const { id } = (await post('/v1/tactical-games', {
    strategicGameId: 'sg-1',
    name: 'Cinder Bridge',
    factions: ['faction-1'],
    actors: [
      { id: 'ember', type: 'character' },
      { id: 'ash', type: 'character' },
    ],
  })) as { id: string };
  for (const step of ['rounds/start', 'initiatives/randomize', 'phases/start']) await post(`/v1/tactical-games/${id}/${step}`);
  return id;
};

const roundOf = async (gameId: string, actorId: string) =>
  ((await get(`/v1/actor-rounds?q=gameId==${gameId};round==1`)).body as { content: RoundBody[] }).content.find(
    round => round.actorId === actorId,
  )!;

const preparedAttack = async (gameId: string) => {
  const action = (await post('/v1/actions', { gameId, actorId: 'ember', actionType: 'melee_attack', phaseStart: 1 })) as ActionBody;
  await post(`/v1/tactical-games/${gameId}/phases/start`);
  await patch(`/v1/actions/${action.id}/attack/prepare`, {
    attacks: [{ attackName: 'mainHand', modifiers: { targetId: 'ash', bo: 60 }, protectors: null }],
  });
  return action.id;
};

it('Reverberative Strength: an E critical adds a C Unbalancing one, resolved with the same roll', async () => {
  const gameId = await start();
  const id = await preparedAttack(gameId);
  e2e.world.attackEntry = new AttackTableEntry('12ES', 12, 'S', 'E');
  const rolled = await patch(`/v1/actions/${id}/attack/roll`, { attackName: 'mainHand', roll: 70 });
  const criticals = rolled.attacks[0].results.criticals;
  expect(criticals.map(each => [each.criticalType, each.criticalSeverity, each.traitId])).toEqual([
    ['S', 'E', undefined],
    ['U', 'C', 'reverberative-strength'],
  ]);
  const resolved = await patch(`/v1/actions/${id}/attack/critical-roll`, {
    attackName: 'mainHand',
    criticalKey: criticals[0].key,
    roll: 50,
  });
  expect(resolved.attacks[0].status).toBe('pending_apply');
  await patch(`/v1/actions/${id}/attack/apply`);
  // 12 hits and 6 of each critical
  expect((await roundOf(gameId, 'ash')).hp.current).toBe(50 - 24);
});

it('Iron Grip I: the fumble that disarms asks for a maneuver instead', async () => {
  const gameId = await start();
  const id = await preparedAttack(gameId);
  e2e.world.fumble = new Fumble('completed', 'It slips.', undefined, 0, [{ status: 'disarmed' } as CriticalEffect]);
  await patch(`/v1/actions/${id}/attack/roll`, { attackName: 'mainHand', roll: 1 });
  await patch(`/v1/actions/${id}/attack/fumble-roll`, { attackName: 'mainHand', fumbleRoll: 40 });
  await patch(`/v1/actions/${id}/attack/apply`);

  const round = await roundOf(gameId, 'ember');
  expect(round.effects.map(effect => effect.status)).not.toContain('disarmed');
  const alert = round.alerts.find(each => each.type === 'iron-grip')!;
  const failed = (await post(`/v1/actor-rounds/${round.id}/alerts/${alert.id}/resolve`, { roll: 20 })) as RoundBody;
  expect(failed.alerts.find(each => each.id === alert.id)).toMatchObject({ status: 'resolved', result: { outcome: 'failed' } });
  expect(failed.effects.map(effect => effect.status)).toContain('disarmed');
});

it('Power Burn: the cast costs a hit per power point', async () => {
  const gameId = await start();
  const cast = (await post('/v1/actions', {
    gameId,
    actorId: 'ember',
    actionType: 'cast_spell',
    phaseStart: 1,
    freeAction: true,
    spell: { listCode: 'e2e-list', spellId: 'glow' },
  })) as ActionBody;
  await patch(`/v1/actions/${cast.id}/spell/roll`, { roll: 80 });
  await patch(`/v1/actions/${cast.id}/spell/apply`);
  expect((await roundOf(gameId, 'ember')).hp.current).toBe(50 - 4);
});
