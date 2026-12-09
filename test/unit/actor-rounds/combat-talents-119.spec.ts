import { describe, expect, it, vi } from 'vitest';
import type { ActorRound } from '../../../src/modules/actor-rounds/domain/aggregates/actor-round.js';
import {
  hasShieldBane,
  heldWeaponIronGrip,
  ironGripOf,
  racialTraitApplies,
  reverberativeSeverity,
} from '../../../src/modules/actor-rounds/domain/services/combat-talents-119.js';
import { ActorRoundAttack } from '../../../src/modules/actor-rounds/domain/value-objects/actor-round-attack.vo.js';
import type { ActorRoundItem } from '../../../src/modules/actor-rounds/domain/value-objects/actor-round-item.vo.js';
import { ActorRoundTrait } from '../../../src/modules/actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import type { ActorRoundRepository } from '../../../src/modules/actor-rounds/application/ports/actor-round-repository.port.js';
import type { GameRepository } from '../../../src/modules/games/application/ports/game-repository.port.js';
import { ResistanceRollCommand } from '../../../src/modules/psychology/application/cqrs/commands/resistance-roll.command.js';
import { ResistanceRollHandler } from '../../../src/modules/psychology/application/cqrs/handlers/resistance-roll.handler.js';
import { PSYCHOLOGY_TABLES } from '../../fixtures/psychology-tables.js';
import { load, type LoadOptions } from './actor-round-test.factory.js';

// Workspace spec 119: invented actors and numbers, no book text.

const trait = (traitId: string, tier = 1, specialization: string | null = null) => new ActorRoundTrait(traitId, tier, specialization);

const sword = (itemId: string | null = null) =>
  Object.assign(
    new ActorRoundAttack(
      'mainHand',
      [],
      80,
      80,
      'melee',
      'arming-sword',
      'melee-one-hand',
      0,
      3,
      false,
      null,
      null,
      false,
      'standard',
      'melee-weapon@blade',
    ),
    { itemId },
  );

const item = (itemId: string, kind: string, slot: string) =>
  ({
    itemId,
    name: itemId,
    kind,
    slot,
    strength: 50,
    modifiers: [],
    condition: { state: 'intact', breakagePenalty: 0, bonusPenalty: 0 },
  }) as unknown as ActorRoundItem;

const actor = (options: LoadOptions = {}, items: ActorRoundItem[] = []) => Object.assign(load(options), { items });

const alertOf = (round: ActorRound, type: string) => round.alerts.find(alert => alert.type === type);
const hit = (round: ActorRound, amount: number, kind = 'attack') =>
  round.applyAttackResults(amount, undefined, undefined, undefined, [], [{ kind: kind as never, amount: -amount }]);

describe('racial traits (decision D9)', () => {
  const holder = { actorType: 'character' as const, raceName: 'Dwarf', traits: [trait('violent-prejudice', 1, 'Orc')] };
  const foe = (raceName: string, actorType: 'character' | 'npc' = 'character') => ({ actorType, raceName, traits: [] });

  it('compares characters by their race, whatever was ticked', () => {
    expect(racialTraitApplies(holder, 'violent-prejudice', foe('orc '), false)).toBe(true);
    expect(racialTraitApplies(holder, 'violent-prejudice', foe('Elf'), true)).toBe(false);
  });

  it('asks the game master for an NPC', () => {
    expect(racialTraitApplies(holder, 'violent-prejudice', foe('humanoid', 'npc'), true)).toBe(true);
    expect(racialTraitApplies(holder, 'violent-prejudice', foe('Orc', 'npc'), undefined)).toBe(false);
  });

  it('needs the trait with its race', () => {
    expect(racialTraitApplies({ ...holder, traits: [] }, 'violent-prejudice', foe('npc', 'npc'), true)).toBe(false);
    expect(racialTraitApplies({ ...holder, traits: [trait('violent-prejudice')] }, 'violent-prejudice', foe('', 'npc'), true)).toBe(false);
    expect(racialTraitApplies(holder, 'the-slain', foe('Orc'), true)).toBe(false);
  });
});

describe('weapon traits', () => {
  it('only count with a weapon of their specialization', () => {
    const blade = actor({ attacks: [sword()], traits: [trait('iron-grip', 2, 'blade'), trait('shield-bane', 1, 'blade')] });
    expect([ironGripOf(blade, 'mainHand'), hasShieldBane(blade, 'mainHand')]).toEqual([2, true]);
    const hafted = actor({ attacks: [sword()], traits: [trait('iron-grip', 2, 'hafted'), trait('shield-bane', 1, 'hafted')] });
    expect([ironGripOf(hafted, 'mainHand'), hasShieldBane(hafted, 'mainHand')]).toEqual([0, false]);
    const none = actor({ attacks: [sword()], traits: [trait('iron-grip'), trait('shield-bane')] });
    expect([ironGripOf(none, 'mainHand'), hasShieldBane(none, 'mainHand')]).toEqual([0, false]);
  });

  it('reads the weapon a disarm would drop', () => {
    const traits = [trait('iron-grip', 1, 'blade')];
    expect(heldWeaponIronGrip(actor({ attacks: [sword('w')], traits }, [item('w', 'weapon', 'mainHand')]))).toBe(1);
    expect(heldWeaponIronGrip(actor({ attacks: [sword()], traits }))).toBe(0);
  });
});

describe('Reverberative Strength severity (decision D1)', () => {
  const traits = [trait('reverberative-strength')];
  it('is two below the worst critical', () => {
    expect(['A', 'B', 'C', 'D', 'E'].map(severity => reverberativeSeverity(traits, [severity]))).toEqual([null, null, 'A', 'B', 'C']);
    expect(reverberativeSeverity(traits, ['E', 'A'])).toBe('C');
    expect(reverberativeSeverity(traits, [])).toBeNull();
    expect(reverberativeSeverity([], ['E'])).toBeNull();
  });
});

describe('Iron Grip I after a fumble', () => {
  const fumbled = () => {
    const round = actor({ attacks: [sword()], traits: [trait('iron-grip', 1, 'blade')] });
    round.addIronGripAlert('mainHand');
    return { round, alert: alertOf(round, 'iron-grip')! };
  };

  it('keeps the weapon over 100 with the OB at -50', () => {
    const { round, alert } = fumbled();
    expect(alert.getModifierValue('bonus')).toBe(30);
    round.resolveAlert(alert.id, undefined, undefined, 1, { roll: 71 });
    expect(alert.result).toMatchObject({ outcome: 'passed', roll: 71, total: 101 });
    expect(round.hasEffect('disarmed')).toBe(false);
  });

  it('drops it at 100 or less, and is not resolved twice', () => {
    const { round, alert } = fumbled();
    round.resolveAlert(alert.id, undefined, undefined, 1, { roll: 70 });
    expect(alert.result).toMatchObject({ outcome: 'failed', total: 100 });
    expect(round.hasEffect('disarmed')).toBe(true);
    expect(() => round.resolveAlert(alert.id)).toThrow(expect.objectContaining({ code: 'err-alert-already-resolved' }));
  });

  it('takes the bonus of the game master, or only an outcome', () => {
    const typed = fumbled();
    typed.round.resolveAlert(typed.alert.id, undefined, undefined, 1, { roll: 50, bonus: 60 });
    expect(typed.alert.result).toMatchObject({ outcome: 'passed', total: 110 });
    const given = fumbled();
    given.round.resolveAlert(given.alert.id, 'failed');
    expect(given.round.hasEffect('disarmed')).toBe(true);
  });
});

describe('Passive', () => {
  const passive = (options: LoadOptions = {}) => {
    const round = actor({ attacks: [sword()], traits: [trait('passive')], ...options });
    round.startPassive(5);
    return round;
  };

  it('starts with -15 to everything, only with the flaw', () => {
    expect(passive().getPenaltySum()).toBe(-15);
    const other = actor({ attacks: [sword()] });
    other.startPassive(5);
    expect([other.getPenaltySum(), other.effects.length]).toEqual([0, 0]);
  });

  it('asks for one check per upkeep, with 3 x SD and +30 when hurt', () => {
    const round = passive({ hp: [50, 40] });
    round.applyUpkeep();
    round.applyUpkeep();
    const checks = round.alerts.filter(alert => alert.type === 'passive-check');
    expect(checks).toHaveLength(1);
    expect([checks[0].getModifierValue('bonus'), checks[0].getModifierValue('injured')]).toEqual([15, 30]);
  });

  it('ends when the check goes over 100, and stays when it fails', () => {
    const failed = passive();
    failed.applyUpkeep();
    failed.resolveAlert(alertOf(failed, 'passive-check')!.id, undefined, undefined, 5, { roll: 85 });
    expect(failed.getPenaltySum()).toBe(-15);
    const passed = passive();
    passed.applyUpkeep();
    passed.resolveAlert(alertOf(passed, 'passive-check')!.id, undefined, undefined, 5, { roll: 86 });
    expect([passed.getPenaltySum(), passed.hasEffect('passive-flaw')]).toEqual([0, false]);
    passed.applyUpkeep();
    expect(passed.alerts.filter(alert => alert.status === 'pending')).toEqual([]);
  });

  it('gives the least it should parry with: half its OB', () => {
    expect(passive().getParryBreakdown()).toMatchObject({ passiveMinimum: 40 });
    expect(actor({ attacks: [sword()] }).getParryBreakdown()).not.toHaveProperty('passiveMinimum');
  });
});

describe('Power Burn', () => {
  it('costs a hit per power point', () => {
    const round = actor({ traits: [trait('power-burn')] });
    expect(round.burnPower(6, 2)).toBe(true);
    expect(round.hp.current).toBe(44);
    expect([round.burnPower(0), actor().burnPower(6)]).toEqual([false, false]);
  });

  it('asks for no RR of Pain Intolerant', () => {
    const round = actor({ traits: [trait('power-burn'), trait('pain-intolerant')] });
    round.burnPower(6);
    expect(alertOf(round, 'pain-intolerant')).toBeUndefined();
  });
});

describe('Pain Intolerant', () => {
  it('asks for an RR with the damage of attacks, not of the bleeding (decision D6)', () => {
    const round = actor({ level: 3, traits: [trait('pain-intolerant')] });
    hit(round, 8, 'bleeding');
    expect(alertOf(round, 'pain-intolerant')).toBeUndefined();
    hit(round, 12);
    const alert = alertOf(round, 'pain-intolerant')!;
    expect([alert.getModifierValue('level'), alert.getModifierValue('damage')]).toEqual([3, 12]);
    const other = actor();
    hit(other, 12);
    expect(alertOf(other, 'pain-intolerant')).toBeUndefined();
  });

  const resist = async (roll: number, kind: 'physical' | 'fear' = 'physical') => {
    const round = Object.assign(
      actor({
        level: 3,
        traits: [trait('pain-intolerant')],
        resistances: ['physical', 'fear'].map(resistance => ({ resistance, totalBonus: 10 })),
      }),
      { id: 'round-1', actorName: 'Frodo' },
    );
    hit(round, 12);
    const alert = alertOf(round, 'pain-intolerant')!;
    const repository = {
      findById: vi.fn(() => Promise.resolve(round)),
      update: vi.fn(() => Promise.resolve(round)),
    } as unknown as ActorRoundRepository;
    const games = { findById: vi.fn(() => Promise.resolve(null)) } as unknown as GameRepository;
    const handler = new ResistanceRollHandler(repository, { find: () => Promise.resolve(PSYCHOLOGY_TABLES) }, games);
    const command = new ResistanceRollCommand('round-1', kind, 0, roll, [], undefined, 'u', [], undefined, alert.id);
    const rolled = await handler.execute(command);
    return { round, alert, rolled };
  };

  it('resists its own level with the damage as a penalty, and falls 1 round per 10 of failure', async () => {
    const { round, alert, rolled } = await resist(20);
    expect(rolled.attackLevel).toBe(3);
    expect(rolled.result.breakdown).toContainEqual(expect.objectContaining({ key: 'pain-damage', value: -12 }));
    const rounds = Math.ceil(rolled.result.failure / 10);
    expect(rounds).toBeGreaterThan(0);
    expect(round.effects.find(effect => effect.status === 'unconscious')?.rounds).toBe(rounds);
    expect(alert).toMatchObject({ status: 'resolved', result: { values: { rounds } } });
  });

  it('stays awake when it resists, and only takes a physical RR', async () => {
    const { round, alert } = await resist(95);
    expect(round.hasEffect('unconscious')).toBe(false);
    expect(alert.result).toMatchObject({ outcome: 'resisted' });
    await expect(resist(95, 'fear')).rejects.toMatchObject({ code: 'err-resistance-roll-invalid' });
  });
});

describe('breakage checks', () => {
  const keys = (traits: ActorRoundTrait[], itemId: string) => {
    const round = actor({ traits }, [item('shield', 'shield', 'offHand'), item('axe', 'weapon', 'mainHand')]);
    round.addDisarmBreakageAlert(-10);
    const alertId = alertOf(round, 'breakage')!.id;
    const { breakdown } = round.resolveBreakageCheck({ itemId, roll: 90, alertId });
    return Object.fromEntries(breakdown.map(modifier => [modifier.key, modifier.value]));
  };

  it('takes Shield Bane only on a shield, and Gear Breaker on everything of its owner', () => {
    expect(keys([], 'shield')).toMatchObject({ 'shield-bane': -10 });
    expect(keys([], 'axe')).not.toHaveProperty('shield-bane');
    expect(keys([trait('gear-breaker')], 'axe')).toMatchObject({ 'gear-breaker': -20 });
    expect(keys([], 'axe')).not.toHaveProperty('gear-breaker');
  });
});
