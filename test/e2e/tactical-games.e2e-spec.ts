import type { Server as HttpServer } from 'node:http';
import type { KafkaContext } from '@nestjs/microservices';
import request from 'supertest';
import { StrategicGameKafkaConsumer } from '../../src/modules/games/interfaces/messaging/kafka.strategic-game.consumer.js';
import { character, faction, ids, npc, startApp, USERS, type E2eApp, type UserName } from './support/app.js';

type GameBody = {
  id: string;
  version: number;
  strategicGameId: string;
  name: string;
  status: string;
  round: number;
  phase: string;
  factions: string[];
  actors: { id: string; name: string; type: string; faction: { id: string; name: string }; owner: string; npcId?: string }[];
  environmentFaction: { factionId: string; name: string; npcs: { npcId: string; count: number; name: string }[] } | null;
  environment?: { temperatureFatigueModifier?: number; altitudeFatigueModifier?: number };
  description?: string;
  imageUrl?: string;
  owner: string;
  strategicGameOwner?: string;
  accessType: string;
  access: 'read' | 'act' | 'manage';
  outcome?: { appliedAt?: string; characters: { characterId: string; appliedAt?: string }[] };
};

type PageBody = { content: GameBody[]; pagination: { page: number; size: number; totalElements: number; totalPages: number } };

let e2e: E2eApp;

beforeAll(async () => {
  e2e = await startApp();
  e2e.world.strategicGames.set('sg-1', { id: 'sg-1', owner: USERS.owner.sub, options: null, realmId: 'realm-1' });
  e2e.world.strategicGames.set('sg-public', { id: 'sg-public', owner: USERS.owner.sub, options: null, accessType: 'public' });
  e2e.world.strategicGames.set('sg-other', { id: 'sg-other', owner: USERS.other.sub, options: null, accessType: 'private' });
  e2e.world.characters.set('aragorn', character('aragorn'));
  e2e.world.characters.set('faramir', character('faramir', { owner: USERS.other.sub }));
  e2e.world.characters.set('boromir', character('boromir', { faction: { id: 'faction-2', name: 'Gondor' } }));
  e2e.world.npcs.set('orc-1', npc('orc-1', { name: 'Orc', category: 'race' }));
  e2e.world.npcs.set('wolf', npc('wolf', { name: 'Wolf', realmId: 'realm-core' }));
  e2e.world.npcs.set('guard', npc('guard', { name: 'Guard', category: 'race' }));
  e2e.world.npcs.set('elsewhere', npc('elsewhere', { realmId: 'realm-2' }));
  e2e.world.npcs.set('secret', npc('secret', { accessType: 'private', owner: USERS.other.sub }));
  e2e.world.realms.set('realm-core', { id: 'realm-core', name: 'Core', generic: true });
  e2e.world.realms.set('realm-2', { id: 'realm-2', name: 'Other' });
  e2e.world.factions.set('orcs', faction('orcs', { name: 'Orcs of Moria', owner: USERS.other.sub }));
  e2e.world.factions.set('faction-1', faction('faction-1', { name: 'Fellowship' }));
  e2e.world.factions.set(
    'guards',
    faction('guards', { name: 'Gate', npcs: [{ id: 'entry-1', npcId: 'guard', name: 'Gate guard', count: 2, notes: null }] }),
  );
});

afterAll(async () => {
  await e2e?.stop();
});

const as = (user: UserName) => ({
  get: (url: string) => request(e2e.server).get(url).set('Authorization', e2e.auth(user)),
  post: (url: string, body: object = {}) => request(e2e.server).post(url).set('Authorization', e2e.auth(user)).send(body),
  patch: (url: string, body: object = {}) => request(e2e.server).patch(url).set('Authorization', e2e.auth(user)).send(body),
  delete: (url: string, body?: object) => {
    const req = request(e2e.server).delete(url).set('Authorization', e2e.auth(user));
    return body ? req.send(body) : req;
  },
});

const createGame = async (user: UserName = 'owner', body: object = {}) => {
  const response = await as(user).post('/v1/tactical-games', {
    strategicGameId: 'sg-1',
    name: 'Moria',
    description: 'Bridge of Khazad-dum',
    factions: ['faction-1'],
    actors: [{ id: 'aragorn', type: 'character' }],
    ...body,
  });
  expect(response.status).toBe(201);
  return response.body as GameBody;
};

describe('authentication', () => {
  it('rejects a request without a token', async () => {
    expect((await request(e2e.server).get('/v1/tactical-games')).status).toBe(401);
  });

  it('rejects a token signed with another key', async () => {
    expect((await request(e2e.server).get('/v1/tactical-games').set('Authorization', 'Bearer a.b.c')).status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const token = e2e.jwks.token({ ...USERS.owner, exp: Math.floor(Date.now() / 1000) - 60 });
    expect((await request(e2e.server).get('/v1/tactical-games').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  it('rejects a token of another issuer', async () => {
    const token = e2e.jwks.token({ ...USERS.owner, iss: 'http://evil/realms/rmu' });
    expect((await request(e2e.server).get('/v1/tactical-games').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
});

describe('create', () => {
  it('creates a game with its characters, owned by the caller, and publishes it', async () => {
    const game = await createGame();

    expect(game).toMatchObject({
      strategicGameId: 'sg-1',
      name: 'Moria',
      description: 'Bridge of Khazad-dum',
      status: 'created',
      round: 0,
      phase: 'not_started',
      owner: USERS.owner.sub,
      actors: [{ id: 'aragorn', name: 'aragorn', type: 'character', faction: { id: 'faction-1' } }],
    });
    expect(game.factions).toEqual(['faction-1']);
    expect(e2e.world.events.some(e => e.aggregateType === 'game' && e.event.eventType === 'created')).toBe(true);
  });

  it('takes an NPC sent as an actor as one specimen of it, with the faction given in the request', async () => {
    const game = await createGame('owner', {
      factions: ['orcs'],
      actors: [{ id: 'orc-1', type: 'npc', faction: 'orcs' }],
    });
    expect(game.actors).toEqual([
      expect.objectContaining({
        npcId: 'orc-1',
        name: 'Orc',
        type: 'npc',
        owner: USERS.other.sub,
        faction: { id: 'orcs', name: 'Orcs of Moria' },
      }),
    ]);
    expect(game.actors[0].id).not.toBe('orc-1');
  });

  it('answers 400 when the strategic game does not exist', async () => {
    const response = await as('owner').post('/v1/tactical-games', { strategicGameId: 'nope', name: 'x', description: 'x' });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: 'ValidationError', message: 'Strategic game nope not found' });
  });

  it('answers 400 when a character does not exist', async () => {
    const response = await as('owner').post('/v1/tactical-games', {
      strategicGameId: 'sg-1',
      name: 'x',
      description: 'x',
      actors: [{ id: 'nobody', type: 'character' }],
    });
    expect(response.status).toBe(400);
  });

  it('validates the body', async () => {
    const response = await as('owner').post('/v1/tactical-games', { name: 7 });
    expect(response.status).toBe(400);
    expect(Array.isArray((response.body as { message: unknown }).message)).toBe(true);
  });

  // The description is optional, as in the model [F-tactical-12].
  it('creates a game without a description', async () => {
    const response = await as('owner').post('/v1/tactical-games', { strategicGameId: 'sg-1', name: 'x' });
    expect(response.status).toBe(201);
    expect((response.body as GameBody).description).toBeUndefined();
  });
});

describe('read and list', () => {
  let game: GameBody;

  beforeAll(async () => {
    game = await createGame('owner', { name: 'Listed' });
  });

  it('reads a game by id', async () => {
    const response = await as('owner').get(`/v1/tactical-games/${game.id}`);
    expect(response.status).toBe(200);
    expect((response.body as GameBody).name).toBe('Listed');
  });

  it('answers 404 for an unknown game', async () => {
    const response = await as('owner').get('/v1/tactical-games/00000000-0000-0000-0000-000000000000');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: 'NotFoundError' });
  });

  it('filters with RSQL and pages the result', async () => {
    const response = await as('owner').get(`/v1/tactical-games?q=name==Listed&page=0&size=10`);
    expect(response.status).toBe(200);
    const page = response.body as PageBody;
    expect(ids(page)).toEqual([game.id]);
    expect(page.pagination).toMatchObject({ page: 0, size: 10, totalElements: 1, totalPages: 1 });
  });

  it('sorts by the allowed fields', async () => {
    const response = await as('owner').get('/v1/tactical-games?sort=-createdAt&size=100');
    expect(response.status).toBe(200);
    expect((response.body as PageBody).content.length).toBeGreaterThan(1);
  });

  it('rejects an unknown sort', async () => {
    expect((await as('owner').get('/v1/tactical-games?sort=owner')).status).toBe(400);
  });

  it('rejects an invalid RSQL expression', async () => {
    expect((await as('owner').get('/v1/tactical-games?q=name===')).status).toBe(400);
  });

  // Pages go up to 100 games (spec 020) [F-tactical-13].
  it('limits the page size to 100', async () => {
    expect((await as('owner').get('/v1/tactical-games?size=100')).status).toBe(200);
    const response = await as('owner').get('/v1/tactical-games?size=101');
    expect(response.status).toBe(400);
    // The path goes without the query string (spec 021, F-receta-22).
    expect(response.body).toMatchObject({ statusCode: 400, code: 'bad-request', path: '/v1/tactical-games' });
  });
});

describe('update', () => {
  it('changes the name, the description and the image', async () => {
    const game = await createGame();
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, {
      name: 'Moria II',
      description: 'Second try',
      imageUrl: 'images/moria.png',
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: 'Moria II', description: 'Second try', imageUrl: 'images/moria.png' });
    expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).body).toMatchObject({ name: 'Moria II' });
  });

  // A PATCH changes only what it sends: rmu-mfe-tactical sends only the image [F-tactical-12].
  it('changes only the fields it receives', async () => {
    const game = await createGame();
    const description = await as('owner').patch(`/v1/tactical-games/${game.id}`, { description: 'only this' });
    expect(description.status).toBe(200);
    expect(description.body).toMatchObject({ name: game.name, description: 'only this' });
    const image = await as('owner').patch(`/v1/tactical-games/${game.id}`, { imageUrl: 'images/other.png' });
    expect(image.status).toBe(200);
    expect(image.body).toMatchObject({ name: game.name, description: 'only this', imageUrl: 'images/other.png' });
  });

  it('validates the environment', async () => {
    const game = await createGame();
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, { environment: { temperatureFatigueModifier: 'cold' } });
    expect(response.status).toBe(400);
  });

  it('keeps the temperature and the altitude modifiers in place [F-tactical-14]', async () => {
    const game = await createGame();
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, {
      environment: { temperatureFatigueModifier: -10, altitudeFatigueModifier: -20 },
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ environment: { temperatureFatigueModifier: -10, altitudeFatigueModifier: -20 } });
    expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).body).toMatchObject({
      environment: { temperatureFatigueModifier: -10, altitudeFatigueModifier: -20 },
    });
  });

  it('answers the version and moves it with each write', async () => {
    const game = await createGame();
    expect(game.version).toBe(0);
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, { name: 'v1', description: 'x', version: 0 });
    expect(response.status).toBe(200);
    expect((response.body as GameBody).version).toBe(1);
  });

  it('rejects a change made on a stale version with 409 version-conflict', async () => {
    const game = await createGame();
    await as('owner').patch(`/v1/tactical-games/${game.id}`, { name: 'first', description: 'x' });
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, { name: 'second', description: 'x', version: 0 });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'version-conflict' });
    expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).body).toMatchObject({ name: 'first', version: 1 });
  });

  // NotModifiedError went with spec 020: a PATCH that changes nothing is a 200 with the game, and no event.
  it('answers 200 without an event to a change that changes nothing', async () => {
    const game = await createGame();
    const before = e2e.world.events.length;
    const response = await as('owner').patch(`/v1/tactical-games/${game.id}`, { name: game.name, description: game.description });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: game.name });
    expect(e2e.world.events.slice(before).filter(e => e.aggregateType === 'game')).toEqual([]);
  });

  it('answers 404 for an unknown game', async () => {
    const response = await as('owner').patch('/v1/tactical-games/00000000-0000-0000-0000-000000000000', { name: 'x', description: 'x' });
    expect(response.status).toBe(404);
  });
});

describe('factions and actors', () => {
  it('adds and removes factions', async () => {
    const game = await createGame();
    const added = await as('owner').post(`/v1/tactical-games/${game.id}/factions`, { factions: ['Orcs'] });
    expect(added.status).toBe(200);
    expect((added.body as GameBody).factions).toEqual(['faction-1', 'Orcs']);

    const removed = await as('owner').delete(`/v1/tactical-games/${game.id}/factions`, { factions: ['Orcs'] });
    expect(removed.status).toBe(200);
    expect((removed.body as GameBody).factions).not.toContain('Orcs');
  });

  // The lists of a DELETE go in the query; a body, as older clients send it, is still read.
  it('removes factions and actors named in the query', async () => {
    const game = await createGame();
    await as('owner').post(`/v1/tactical-games/${game.id}/factions`, { factions: ['Orcs', 'faction-2'] });
    await as('owner').post(`/v1/tactical-games/${game.id}/actors`, { actors: [{ id: 'boromir', type: 'character' }] });

    const actors = await as('owner').delete(`/v1/tactical-games/${game.id}/actors?actors=boromir`);
    expect(actors.status).toBe(200);
    expect((actors.body as GameBody).actors.map(a => a.id)).toEqual(['aragorn']);

    const factions = await as('owner').delete(`/v1/tactical-games/${game.id}/factions?factions=Orcs,faction-2`);
    expect(factions.status).toBe(200);
    expect((factions.body as GameBody).factions).toEqual(['faction-1']);
  });

  it('rejects a removal that names nothing', async () => {
    const game = await createGame();
    const actors = await as('owner').delete(`/v1/tactical-games/${game.id}/actors`);
    expect(actors.status).toBe(400);
    const factions = await as('owner').delete(`/v1/tactical-games/${game.id}/factions`, { factions: [] });
    expect(factions.status).toBe(400);
  });

  it('adds and removes actors', async () => {
    const game = await createGame();
    await as('owner').post(`/v1/tactical-games/${game.id}/factions`, { factions: ['faction-2'] });
    const added = await as('owner').post(`/v1/tactical-games/${game.id}/actors`, { actors: [{ id: 'boromir', type: 'character' }] });
    expect(added.status).toBe(200);
    expect((added.body as GameBody).actors.map(a => a.id)).toEqual(['aragorn', 'boromir']);

    const removed = await as('owner').delete(`/v1/tactical-games/${game.id}/actors`, { actors: ['boromir'] });
    expect(removed.status).toBe(200);
    expect((removed.body as GameBody).actors.map(a => a.id)).toEqual(['aragorn']);
  });
});

// Spec 055: the NPCs of the factions, the requested ones and the environment, one actor per specimen.
describe('NPCs (spec 055)', () => {
  const actorsOf = (game: GameBody) => game.actors.map(({ name, npcId, owner, faction: { id } }) => ({ name, npcId, owner, faction: id }));

  it('adds the NPCs of the factions by default, the requested ones and the environment ones', async () => {
    const game = await createGame('owner', {
      factions: ['faction-1', 'guards', 'orcs'],
      npcs: [{ npcId: 'orc-1', factionId: 'orcs', count: 2 }],
      environmentFaction: { name: 'Dark forest', npcs: [{ npcId: 'wolf', count: 3 }] },
    });
    expect(actorsOf(game)).toEqual([
      { name: 'aragorn', npcId: undefined, owner: USERS.owner.sub, faction: 'faction-1' },
      { name: 'Gate guard 1', npcId: 'guard', owner: USERS.owner.sub, faction: 'guards' },
      { name: 'Gate guard 2', npcId: 'guard', owner: USERS.owner.sub, faction: 'guards' },
      { name: 'Orc 1', npcId: 'orc-1', owner: USERS.other.sub, faction: 'orcs' },
      { name: 'Orc 2', npcId: 'orc-1', owner: USERS.other.sub, faction: 'orcs' },
      { name: 'Wolf 1', npcId: 'wolf', owner: USERS.owner.sub, faction: 'environment' },
      { name: 'Wolf 2', npcId: 'wolf', owner: USERS.owner.sub, faction: 'environment' },
      { name: 'Wolf 3', npcId: 'wolf', owner: USERS.owner.sub, faction: 'environment' },
    ]);
    expect(new Set(game.actors.map(actor => actor.id)).size).toBe(game.actors.length);
    expect(game.actors.find(actor => actor.npcId === 'wolf')!.faction.name).toBe('Dark forest');
    expect(game.factions).toEqual(['faction-1', 'guards', 'orcs', 'environment']);
    expect(game.environmentFaction).toEqual({
      factionId: 'environment',
      name: 'Dark forest',
      npcs: [{ npcId: 'wolf', count: 3, name: 'Wolf' }],
    });
    // Stored as answered
    expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).body).toMatchObject({ environmentFaction: game.environmentFaction });
  });

  it('leaves the NPCs of the factions out with includeFactionNpcs false, and has no environment without one', async () => {
    const game = await createGame('owner', { factions: ['faction-1', 'guards'], includeFactionNpcs: false });
    expect(game.actors.map(actor => actor.name)).toEqual(['aragorn']);
    expect(game.environmentFaction).toBeNull();
    expect(game.factions).toEqual(['faction-1', 'guards']);
  });

  it.each([
    ['an unknown NPC', { npcId: 'nope', factionId: 'faction-1' }, 'err-npc-not-found'],
    ['an NPC of another realm, not generic', { npcId: 'elsewhere', factionId: 'faction-1' }, 'err-npc-realm'],
    ['a private NPC of another user', { npcId: 'secret', factionId: 'faction-1' }, 'err-npc-not-readable'],
    ['a faction not in the game', { npcId: 'orc-1', factionId: 'orcs' }, 'err-npc-faction-not-in-game'],
    ['too many specimens', { npcId: 'orc-1', factionId: 'faction-1', count: 51 }, undefined],
  ])('rejects %s', async (_, entry, code) => {
    const response = await as('owner').post('/v1/tactical-games', {
      strategicGameId: 'sg-1',
      name: 'x',
      factions: ['faction-1'],
      npcs: [entry],
    });
    expect(response.status).toBe(400);
    if (code) expect(response.body).toMatchObject({ code });
  });

  it('rejects the reserved environment faction among the factions', async () => {
    const response = await as('owner').post('/v1/tactical-games', { strategicGameId: 'sg-1', name: 'x', factions: ['environment'] });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'err-environment-faction-reserved' });
  });

  it('adds NPCs to a created game without repeating names, and keeps the environment in step when they go', async () => {
    const game = await createGame('owner', { includeFactionNpcs: false, environmentFaction: { npcs: [{ npcId: 'wolf' }] } });
    expect(game.environmentFaction).toMatchObject({ name: 'Environment', npcs: [{ npcId: 'wolf', count: 1, name: 'Wolf' }] });
    const added = await as('owner').post(`/v1/tactical-games/${game.id}/actors`, {
      npcs: [
        { npcId: 'wolf', factionId: 'environment', count: 2 },
        { npcId: 'guard', factionId: 'faction-1', name: 'Sentry' },
      ],
    });
    expect(added.status).toBe(200);
    const body = added.body as GameBody;
    expect(body.actors.map(actor => actor.name)).toEqual(['aragorn', 'Wolf', 'Wolf 1', 'Wolf 2', 'Sentry']);
    expect(body.environmentFaction!.npcs).toEqual([{ npcId: 'wolf', count: 3, name: 'Wolf' }]);

    const wolves = body.actors.filter(actor => actor.npcId === 'wolf').map(actor => actor.id);
    const removed = await as('owner').delete(`/v1/tactical-games/${game.id}/actors`, { actors: wolves.slice(0, 2) });
    expect(removed.status).toBe(200);
    expect((removed.body as GameBody).environmentFaction!.npcs).toEqual([{ npcId: 'wolf', count: 1, name: 'Wolf' }]);
    expect((removed.body as GameBody).factions).toContain('environment');
    const empty = await as('owner').delete(`/v1/tactical-games/${game.id}/actors`, { actors: wolves.slice(2) });
    expect((empty.body as GameBody).environmentFaction!.npcs).toEqual([]);
    expect((empty.body as GameBody).factions).toEqual(['faction-1']);
  });

  it('renames the environment and its actors while the game is created', async () => {
    const game = await createGame('owner', { includeFactionNpcs: false, environmentFaction: { npcs: [{ npcId: 'wolf' }] } });
    const renamed = await as('owner').patch(`/v1/tactical-games/${game.id}`, { environmentFaction: { name: 'Mirkwood' } });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({
      environmentFaction: { name: 'Mirkwood' },
      actors: [{}, { faction: { id: 'environment', name: 'Mirkwood' } }],
    });
  });

  it('neither renames the environment nor adds NPCs once the game started', async () => {
    const game = await createGame('owner', { includeFactionNpcs: false });
    expect((await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`)).status).toBe(200);
    const late = await as('owner').patch(`/v1/tactical-games/${game.id}`, { environmentFaction: { name: 'Fangorn' } });
    expect(late.status).toBe(400);
    expect(late.body).toMatchObject({ code: 'err-game-not-created' });
    const addLate = await as('owner').post(`/v1/tactical-games/${game.id}/actors`, { npcs: [{ npcId: 'wolf', factionId: 'environment' }] });
    expect(addLate.status).toBe(400);
    expect(addLate.body).toMatchObject({ code: 'err-game-not-created' });
  });

  it('lets the owner of the faction NPCs read the game and act for them', async () => {
    const game = await createGame('owner', { factions: ['faction-1', 'orcs'], npcs: [{ npcId: 'orc-1', factionId: 'orcs' }] });
    expect((await as('other').get(`/v1/tactical-games/${game.id}`)).status).toBe(200);
  });
});

// Workspace spec 072, decisions 11-13 and contracts 23-24.
describe('members of the strategic game and faction players (spec 072)', () => {
  const MASTER = 'e2e-master';
  const PLAYER = 'e2e-player';
  const SPECTATOR = 'e2e-spectator';
  const STRANGER = 'e2e-stranger';
  const asUser = (sub: string) => {
    const auth = `Bearer ${e2e.jwks.token({ sub, groups: ['rmu-user'] })}`;
    return {
      get: (url: string) => request(e2e.server).get(url).set('Authorization', auth),
      patch: (url: string, body: object = {}) => request(e2e.server).patch(url).set('Authorization', auth).send(body),
      post: (url: string, body: object = {}) => request(e2e.server).post(url).set('Authorization', auth).send(body),
      delete: (url: string) => request(e2e.server).delete(url).set('Authorization', auth),
    };
  };
  const kafka = (topic: string) => ({ getTopic: () => topic }) as unknown as KafkaContext;
  const consumer = () => e2e.app.get(StrategicGameKafkaConsumer);
  const accessOf = async (sub: string, id: string) => {
    const response = await asUser(sub).get(`/v1/tactical-games/${id}`);
    return response.status === 200 ? (response.body as GameBody).access : response.status;
  };

  beforeAll(() => {
    e2e.world.strategicGames.set('sg-072', {
      id: 'sg-072',
      owner: USERS.owner.sub,
      options: null,
      members: [
        { userId: MASTER, role: 'master' },
        { userId: PLAYER, role: 'player' },
        { userId: SPECTATOR, role: 'spectator' },
      ],
    });
    e2e.world.strategicGames.set('sg-late', { id: 'sg-late', owner: USERS.owner.sub, options: null });
    e2e.world.factions.set('rohan', faction('rohan', { gameId: 'sg-072', players: [PLAYER] }));
    e2e.world.factions.set('isengard', faction('isengard', { gameId: 'sg-072', players: [] }));
    e2e.world.factions.set('late', faction('late', { gameId: 'sg-late' }));
    e2e.world.characters.set(
      'eomer',
      character('eomer', { gameId: 'sg-072', faction: { id: 'rohan', name: 'Rohan' }, owner: USERS.other.sub }),
    );
    e2e.world.characters.set(
      'saruman',
      character('saruman', { gameId: 'sg-072', faction: { id: 'isengard', name: 'Isengard' }, owner: USERS.other.sub }),
    );
  });

  const createShared = () =>
    createGame('owner', {
      strategicGameId: 'sg-072',
      factions: ['rohan', 'isengard'],
      actors: [
        { id: 'eomer', type: 'character' },
        { id: 'saruman', type: 'character' },
      ],
    });

  it('answers the access of the caller, without the members or the faction players', async () => {
    const game = await createShared();
    expect(game.access).toBe('manage');
    expect(game).not.toHaveProperty('strategicMembers');
    expect(game).not.toHaveProperty('factionPlayers');
    expect(await accessOf(MASTER, game.id)).toBe('manage');
    expect(await accessOf(PLAYER, game.id)).toBe('act');
    expect(await accessOf(SPECTATOR, game.id)).toBe('read');
    expect(await accessOf(USERS.other.sub, game.id)).toBe('act');
    expect(await accessOf(STRANGER, game.id)).toBe(403);
    const listed = await asUser(SPECTATOR).get('/v1/tactical-games?size=100');
    expect((listed.body as PageBody).content.find(each => each.id === game.id)?.access).toBe('read');
    expect(ids((await asUser(STRANGER).get('/v1/tactical-games?size=100')).body)).not.toContain(game.id);
  });

  it('lets a master manage the game, and not a player or a spectator', async () => {
    const game = await createShared();
    for (const sub of [PLAYER, SPECTATOR]) {
      expect((await asUser(sub).patch(`/v1/tactical-games/${game.id}`, { name: 'x' })).status).toBe(403);
      expect((await asUser(sub).post(`/v1/tactical-games/${game.id}/rounds/start`)).status).toBe(403);
      expect((await asUser(sub).delete(`/v1/tactical-games/${game.id}`)).status).toBe(403);
    }
    expect((await asUser(MASTER).patch(`/v1/tactical-games/${game.id}`, { name: 'By the master' })).status).toBe(200);
    expect((await asUser(MASTER).post(`/v1/tactical-games/${game.id}/rounds/start`)).status).toBe(200);
    expect((await asUser(MASTER).delete(`/v1/tactical-games/${game.id}`)).status).toBe(204);
  });

  it('lets a faction player act for the actors of the faction, not for those of another', async () => {
    const game = await createShared();
    expect((await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`)).status).toBe(200);
    const rounds = await asUser(SPECTATOR).get(`/v1/actor-rounds?q=gameId==${game.id};round==1`);
    expect(rounds.status).toBe(200);
    const byActor = new Map((rounds.body as { content: { id: string; actorId: string }[] }).content.map(r => [r.actorId, r.id]));
    expect((await asUser(PLAYER).patch(`/v1/actor-rounds/${byActor.get('eomer')}/initiative`, { roll: 10 })).status).toBe(200);
    expect((await asUser(PLAYER).patch(`/v1/actor-rounds/${byActor.get('saruman')}/initiative`, { roll: 10 })).status).toBe(403);
    expect((await asUser(SPECTATOR).patch(`/v1/actor-rounds/${byActor.get('eomer')}/initiative`, { roll: 10 })).status).toBe(403);
    expect((await asUser(MASTER).patch(`/v1/actor-rounds/${byActor.get('saruman')}/initiative`, { roll: 10 })).status).toBe(200);
  });

  it('follows the game and faction events of strategic', async () => {
    const game = await createGame('owner', { strategicGameId: 'sg-late', factions: ['late'], actors: [] });
    expect(await accessOf(PLAYER, game.id)).toBe(403);

    await consumer().handleStrategicGameUpdated(
      { data: { id: 'sg-late', owner: USERS.owner.sub, members: [{ userId: PLAYER, userName: 'P', role: 'player', joinedAt: 'x' }] } },
      kafka('internal.rmu-strategic.game.updated.v1'),
    );
    expect(await accessOf(PLAYER, game.id)).toBe('read');

    await consumer().handleFactionUpdated(
      { data: { id: 'late', gameId: 'sg-late', players: [PLAYER] } },
      kafka('internal.rmu-strategic.faction.updated.v1'),
    );
    expect(await accessOf(PLAYER, game.id)).toBe('act');

    await consumer().handleStrategicGameCreated(
      { data: { id: 'sg-late', owner: USERS.owner.sub, members: [{ userId: MASTER, role: 'master' }] } },
      kafka('internal.rmu-strategic.game.created.v1'),
    );
    expect(await accessOf(MASTER, game.id)).toBe('manage');

    await consumer().handleFactionDeleted({ data: { id: 'late' } }, kafka('internal.rmu-strategic.faction.deleted.v1'));
    const stored = await e2e.connection.collection('tactical-games').findOne({ _id: game.id as never });
    expect(stored?.factionPlayers).toEqual({});
    expect(stored?.strategicMembers).toEqual([{ userId: MASTER, role: 'master' }]);
  });

  it('gives the players of an added faction, before any event of it', async () => {
    const game = await createGame('owner', { strategicGameId: 'sg-072', factions: ['isengard'], actors: [] });
    expect(await accessOf(PLAYER, game.id)).toBe('read');
    expect((await as('owner').post(`/v1/tactical-games/${game.id}/factions`, { factions: ['rohan'] })).status).toBe(200);
    expect(await accessOf(PLAYER, game.id)).toBe('act');
  });
});

describe('lifecycle', () => {
  it('starts the round, goes through the phases and creates the actor rounds', async () => {
    const game = await createGame();
    const started = await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);
    expect(started.status).toBe(200);
    expect(started.body).toMatchObject({ status: 'in_progress', round: 1, phase: 'declare_initiative' });

    const actorRounds = await as('owner').get(`/v1/actor-rounds?q=gameId==${game.id};round==1`);
    expect(actorRounds.status).toBe(200);
    expect((actorRounds.body as { content: { actorId: string }[] }).content.map(ar => ar.actorId)).toEqual(['aragorn']);

    const randomized = await as('owner').post(`/v1/tactical-games/${game.id}/initiatives/randomize`);
    expect(randomized.status).toBe(200);

    const phases: string[] = [];
    for (let i = 0; i < 5; i++) {
      const phase = await as('owner').post(`/v1/tactical-games/${game.id}/phases/start`);
      expect(phase.status).toBe(200);
      phases.push((phase.body as GameBody).phase);
    }
    expect(phases).toEqual(['phase_1', 'phase_2', 'phase_3', 'phase_4', 'upkeep']);

    const next = await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);
    expect(next.status).toBe(200);
    expect(next.body).toMatchObject({ round: 2, phase: 'declare_initiative' });
    const round2 = await as('owner').get(`/v1/actor-rounds?q=gameId==${game.id};round==2`);
    expect((round2.body as { content: unknown[] }).content).toHaveLength(1);
  });

  it('previews, finishes and applies the outcome to the strategic characters', async () => {
    const game = await createGame();
    await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);

    const preview = await as('owner').get(`/v1/tactical-games/${game.id}/finish-preview`);
    expect(preview.status).toBe(200);

    const finished = await as('owner').post(`/v1/tactical-games/${game.id}/finish`, { fates: [] });
    expect(finished.status).toBe(200);
    expect(finished.body).toMatchObject({ status: 'finished' });
    expect((finished.body as GameBody).outcome?.characters.map(c => c.characterId)).toEqual(['aragorn']);

    const applied = await as('owner').post(`/v1/tactical-games/${game.id}/apply`);
    expect(applied.status).toBe(200);
    expect((applied.body as GameBody).outcome?.appliedAt).toBeDefined();
    expect(e2e.world.outcomes.filter(o => o.request.tacticalGameId === game.id).map(o => o.characterId)).toEqual(['aragorn']);
  });

  it('rejects changes to a finished game', async () => {
    const game = await createGame();
    await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);
    await as('owner').post(`/v1/tactical-games/${game.id}/finish`, { fates: [] });

    const response = await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);
    expect(response.status).toBe(409);
    // The rule key goes in code, which rmu-mfe-tactical translates; the errorCode alias is gone (spec 021).
    expect(response.body).toMatchObject({
      statusCode: 409,
      error: 'ConflictError',
      code: 'err-game-finished',
      path: `/v1/tactical-games/${game.id}/rounds/start`,
    });
    expect(response.body).not.toHaveProperty('errorCode');
  });

  it('rejects applying a game that is not finished', async () => {
    const game = await createGame();
    const response = await as('owner').post(`/v1/tactical-games/${game.id}/apply`);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
  });
});

describe('delete', () => {
  it('deletes the game with its actor rounds and actions, and publishes it', async () => {
    const game = await createGame();
    await as('owner').post(`/v1/tactical-games/${game.id}/rounds/start`);

    const response = await as('owner').delete(`/v1/tactical-games/${game.id}`);
    expect(response.status).toBe(204);
    expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).status).toBe(404);
    const actorRounds = await as('owner').get(`/v1/actor-rounds?q=gameId==${game.id}`);
    expect((actorRounds.body as { content: unknown[] }).content).toEqual([]);
    expect(e2e.world.events.some(e => e.event.eventType === 'deleted' && (e.event.data as { id: string }).id === game.id)).toBe(true);
  });

  it('answers 404 for an unknown game', async () => {
    expect((await as('owner').delete('/v1/tactical-games/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});

// Spec 021, decision 2 [F-tactical-11]: the game is managed by its owner, the owner of its strategic game or an admin,
// and read as its strategic game says, also by the owners of its actors.
describe('permissions', () => {
  let game: GameBody;

  beforeEach(async () => {
    game = await createGame('owner');
  });

  const noToken = () => request(e2e.server);

  it('stores the owner and the accessType of the strategic game', () => {
    expect(game).toMatchObject({ owner: USERS.owner.sub, strategicGameOwner: USERS.owner.sub, accessType: 'private' });
  });

  describe('create', () => {
    it.each(['owner', 'other', 'admin'] as const)('lets %s create a game', async user => {
      await createGame(user);
    });

    it('forbids a user without roles to create a game [F-tactical-11]', async () => {
      const response = await as('noRole').post('/v1/tactical-games', { strategicGameId: 'sg-1', name: 'x', description: 'x' });
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ code: 'forbidden' });
    });

    it('rejects a request without a token', async () => {
      expect((await noToken().post('/v1/tactical-games').send({ strategicGameId: 'sg-1', name: 'x' })).status).toBe(401);
    });
  });

  describe('read', () => {
    it.each(['owner', 'admin'] as const)('lets %s read the game', async user => {
      expect((await as(user).get(`/v1/tactical-games/${game.id}`)).status).toBe(200);
    });

    it.each(['other', 'noRole'] as const)('forbids %s to read a private game [F-tactical-11]', async user => {
      expect((await as(user).get(`/v1/tactical-games/${game.id}`)).status).toBe(403);
      expect((await as(user).get(`/v1/tactical-games/${game.id}/finish-preview`)).status).toBe(403);
    });

    it('lets everybody read the game of a public strategic game', async () => {
      const open = await createGame('owner', { strategicGameId: 'sg-public' });
      expect(open.accessType).toBe('public');
      expect((await as('other').get(`/v1/tactical-games/${open.id}`)).status).toBe(200);
      expect((await as('noRole').get(`/v1/tactical-games/${open.id}`)).status).toBe(200);
    });

    it('lets the owner of an actor read the game', async () => {
      const withFaramir = await createGame('owner', { actors: [{ id: 'faramir', type: 'character' }] });
      expect((await as('other').get(`/v1/tactical-games/${withFaramir.id}`)).status).toBe(200);
    });

    it('lists only the games the user can read', async () => {
      const open = await createGame('owner', { strategicGameId: 'sg-public' });
      const listed = async (user: UserName) => ids((await as(user).get('/v1/tactical-games?size=100')).body);
      expect(await listed('owner')).toEqual(expect.arrayContaining([game.id, open.id]));
      expect(await listed('admin')).toEqual(expect.arrayContaining([game.id, open.id]));
      expect(await listed('other')).toContain(open.id);
      expect(await listed('other')).not.toContain(game.id);
      expect(await listed('noRole')).not.toContain(game.id);
    });

    it('rejects a request without a token', async () => {
      expect((await noToken().get(`/v1/tactical-games/${game.id}`)).status).toBe(401);
    });
  });

  describe('update', () => {
    it.each(['owner', 'admin'] as const)('lets %s change and play the game', async user => {
      expect((await as(user).patch(`/v1/tactical-games/${game.id}`, { name: `by ${user}`, description: 'x' })).status).toBe(200);
      expect((await as(user).post(`/v1/tactical-games/${game.id}/factions`, { factions: [`f-${user}`] })).status).toBe(200);
    });

    it.each(['other', 'noRole'] as const)('forbids %s to change, play or finish the game [F-tactical-11]', async user => {
      expect((await as(user).patch(`/v1/tactical-games/${game.id}`, { name: 'x', description: 'x' })).status).toBe(403);
      expect((await as(user).post(`/v1/tactical-games/${game.id}/rounds/start`)).status).toBe(403);
      expect((await as(user).post(`/v1/tactical-games/${game.id}/factions`, { factions: ['x'] })).status).toBe(403);
      expect((await as(user).post(`/v1/tactical-games/${game.id}/actors`, { actors: [{ id: 'faramir', type: 'character' }] })).status).toBe(
        403,
      );
      expect((await as(user).post(`/v1/tactical-games/${game.id}/finish`, { fates: [] })).status).toBe(403);
      expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).body).toMatchObject({ name: game.name, round: 0 });
    });

    it('lets the owner of the strategic game manage the game of another user', async () => {
      const inOther = await createGame('owner', { strategicGameId: 'sg-other' });
      expect(inOther.strategicGameOwner).toBe(USERS.other.sub);
      expect(
        (await as('other').patch(`/v1/tactical-games/${inOther.id}`, { name: 'by the strategic owner', description: 'x' })).status,
      ).toBe(200);
      expect((await as('other').post(`/v1/tactical-games/${inOther.id}/rounds/start`)).status).toBe(200);
    });

    it('does not let the owner of an actor manage the game', async () => {
      const withFaramir = await createGame('owner', { actors: [{ id: 'faramir', type: 'character' }] });
      expect((await as('other').post(`/v1/tactical-games/${withFaramir.id}/rounds/start`)).status).toBe(403);
    });

    it('rejects a request without a token', async () => {
      expect((await noToken().patch(`/v1/tactical-games/${game.id}`).send({ name: 'x', description: 'x' })).status).toBe(401);
    });
  });

  describe('delete', () => {
    it.each(['owner', 'admin'] as const)('lets %s delete the game', async user => {
      expect((await as(user).delete(`/v1/tactical-games/${game.id}`)).status).toBe(204);
    });

    it.each(['other', 'noRole'] as const)('forbids %s to delete the game [F-tactical-11]', async user => {
      expect((await as(user).delete(`/v1/tactical-games/${game.id}`)).status).toBe(403);
      expect((await as('owner').get(`/v1/tactical-games/${game.id}`)).status).toBe(200);
    });

    it('lets the owner of the strategic game delete it', async () => {
      const inOther = await createGame('owner', { strategicGameId: 'sg-other' });
      expect((await as('other').delete(`/v1/tactical-games/${inOther.id}`)).status).toBe(204);
    });

    it('rejects a request without a token', async () => {
      expect((await noToken().delete(`/v1/tactical-games/${game.id}`)).status).toBe(401);
    });
  });
});

describe('live stream [spec 111]', () => {
  type Sent = { id?: string; event: string; data: Record<string, unknown> };

  /** Opens the stream of a game over a real connection and collects what is sent. */
  const listen = async (gameId: string, user: UserName) => {
    const server = e2e.server as unknown as HttpServer;
    if (!server.listening) await new Promise<void>(resolve => server.listen(0, () => resolve()));
    const { port } = server.address() as { port: number };
    const controller = new AbortController();
    const response = await fetch(`http://127.0.0.1:${port}/v1/tactical-games/${gameId}/events`, {
      headers: { Authorization: e2e.auth(user) },
      signal: controller.signal,
    });
    const sent: Sent[] = [];
    let ended = false;
    const reading = (async () => {
      if (!response.ok || !response.body) return;
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        for await (const chunk of response.body) {
          buffer += decoder.decode(chunk as Uint8Array, { stream: true });
          let cut: number;
          while ((cut = buffer.indexOf('\n\n')) >= 0) {
            const lines = buffer.slice(0, cut).split('\n');
            buffer = buffer.slice(cut + 2);
            const field = (name: string) => lines.find(line => line.startsWith(`${name}: `))?.slice(name.length + 2);
            const event = field('event');
            if (event) sent.push({ id: field('id'), event, data: JSON.parse(field('data') ?? '{}') as Record<string, unknown> });
          }
        }
      } catch {
        // Aborted by the test.
      }
      ended = true;
    })();
    const until = async (check: () => boolean) => {
      for (let attempt = 0; attempt < 100 && !check(); attempt++) await new Promise(resolve => setTimeout(resolve, 20));
      expect(check()).toBe(true);
    };
    return { response, sent, until, isEnded: () => ended, close: () => (controller.abort(), reading) };
  };

  it('tells whoever reads the game of the changes of another user, and ends when the game is deleted', async () => {
    const game = await createGame('owner', { strategicGameId: 'sg-public' });
    const stream = await listen(game.id, 'other');
    expect(stream.response.status).toBe(200);
    expect(stream.response.headers.get('content-type')).toContain('text/event-stream');
    await stream.until(() => stream.sent.some(each => each.event === 'ready'));

    const updated = await request(e2e.server)
      .patch(`/v1/tactical-games/${game.id}`)
      .set('Authorization', e2e.auth('owner'))
      .set('X-RMU-Client', 'tab-1')
      .send({ name: 'Moria at night' });
    expect(updated.status).toBe(200);
    await stream.until(() => stream.sent.some(each => each.event === 'game.updated'));
    const notice = stream.sent.find(each => each.event === 'game.updated')!;
    expect(notice.id).toBe('1');
    expect(notice.data).toMatchObject({
      gameId: game.id,
      by: { userId: USERS.owner.sub },
      client: 'tab-1',
      entity: { kind: 'game', id: game.id },
      summary: { change: 'settings' },
    });
    // No data of the game travels on the stream.
    expect(JSON.stringify(notice.data)).not.toContain('Moria at night');

    expect((await as('owner').delete(`/v1/tactical-games/${game.id}`)).status).toBe(204);
    await stream.until(() => stream.isEnded());
    expect(stream.sent.at(-1)?.event).toBe('game.deleted');
    await stream.close();
  });

  it('is only for whoever reads the game', async () => {
    const game = await createGame();
    const denied = await listen(game.id, 'other');
    expect(denied.response.status).toBe(403);
    await denied.close();
    const missing = await listen('no-such-game', 'owner');
    expect(missing.response.status).toBe(404);
    await missing.close();
    expect((await request(e2e.server).get(`/v1/tactical-games/${game.id}/events`)).status).toBe(401);
  });
});
