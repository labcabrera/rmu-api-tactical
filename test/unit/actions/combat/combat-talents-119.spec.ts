import { describe, expect, it } from 'vitest';
import {
  CombatReverberativeStrengthPlugin,
  CombatTheSlainPlugin,
  CombatViolentPrejudicePlugin,
} from '../../../../src/modules/actions/application/services/combat/plugins/combat-talents-119.plugin.js';
import { CombatBreakagePlugin } from '../../../../src/modules/actions/application/services/combat/plugins/combat-breakage.plugin.js';
import { DeclareParryHandler } from '../../../../src/modules/actions/application/cqrs/handlers/declare-parry.handler.js';
import { PrepareAttackHandler } from '../../../../src/modules/actions/application/cqrs/handlers/prepare-attack.handler.js';
import type { PrepareAttackCommand } from '../../../../src/modules/actions/application/cqrs/commands/prepare-attack.command.js';
import type { Action } from '../../../../src/modules/actions/domain/aggregates/action.js';
import {
  situationalTraitModifiers,
  situationalTraitOptions,
} from '../../../../src/modules/actions/domain/services/situational-trait-bonuses.js';
import { ActorRoundTrait } from '../../../../src/modules/actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import { attack, load } from '../../actor-rounds/actor-round-test.factory.js';
import {
  type CombatPluginContextOptions,
  createCombatPluginContext,
  rollModifierValues,
  runPluginHook,
} from './combat-plugin-test.factory.js';

// Workspace spec 119: invented actors and numbers, no book text.

const trait = (traitId: string, tier = 1, specialization: string | null = null) => new ActorRoundTrait(traitId, tier, specialization);

/** An attack between two characters, an Elf against an Orc, unless told otherwise. */
const context = (options: CombatPluginContextOptions, target: object = {}, source: object = {}) => {
  const ctx = createCombatPluginContext(options);
  Object.assign(ctx.sourceActor!, { actorType: 'character', raceName: 'Elf' }, source);
  Object.assign(ctx.targetActor!, { actorType: 'character', raceName: 'Orc' }, target);
  return ctx;
};

describe('Violent Prejudice', () => {
  const sourceTraits = [trait('violent-prejudice', 1, 'Orc')];

  it('adds +10 in melee against its race', async () => {
    const ctx = context({ sourceTraits });
    expect(await runPluginHook(CombatViolentPrejudicePlugin, 'prepare', ctx)).toBe(true);
    expect(rollModifierValues(ctx)).toMatchObject({ 'violent-prejudice': 10 });
  });

  it('needs the tick of the game master against an NPC', async () => {
    const npc = { actorType: 'npc', raceName: 'humanoid' };
    expect(await runPluginHook(CombatViolentPrejudicePlugin, 'prepare', context({ sourceTraits }, npc))).toBe(false);
    const ticked = context({ sourceTraits, modifiers: { violentPrejudice: true } }, npc);
    expect(await runPluginHook(CombatViolentPrejudicePlugin, 'prepare', ticked)).toBe(true);
  });

  it('adds nothing with a ranged attack, another race or without the flaw', async () => {
    for (const ctx of [context({ sourceTraits, attackType: 'ranged' }), context({ sourceTraits }, { raceName: 'Dwarf' }), context({})]) {
      expect(await runPluginHook(CombatViolentPrejudicePlugin, 'prepare', ctx)).toBe(false);
    }
  });
});

describe('The Slain', () => {
  it('applies to the criticals inflicted by its race', async () => {
    const targetTraits = [trait('the-slain', 1, 'Elf')];
    expect(await runPluginHook(CombatTheSlainPlugin, 'prepare', context({ targetTraits }))).toBe(true);
    expect(await runPluginHook(CombatTheSlainPlugin, 'prepare', context({ targetTraits }, {}, { raceName: 'Orc' }))).toBe(false);
    expect(await runPluginHook(CombatTheSlainPlugin, 'prepare', context({}))).toBe(false);
  });
});

describe('Reverberative Strength', () => {
  const rolled = async (options: CombatPluginContextOptions, severities: string[]) => {
    const ctx = context(options);
    ctx.criticalSeverities = severities;
    await runPluginHook(CombatReverberativeStrengthPlugin, 'afterAttackRoll', ctx);
    return ctx.extraCritical;
  };

  it('adds an Unbalancing critical two below to a melee critical of C or more', async () => {
    const sourceTraits = [trait('reverberative-strength')];
    expect(await rolled({ sourceTraits }, ['D'])).toEqual({ criticalType: 'U', severity: 'B', traitId: 'reverberative-strength' });
    expect(await rolled({ sourceTraits }, ['B'])).toBeUndefined();
    expect(await rolled({ sourceTraits, attackType: 'ranged' }, ['D'])).toBeUndefined();
    expect(await rolled({}, ['D'])).toBeUndefined();
  });
});

describe('Gear Breaker', () => {
  it('asks for a breakage check on a natural 55 too', async () => {
    const flagged = (sourceTraits: ActorRoundTrait[]) => {
      const ctx = context({ sourceTraits });
      ctx.attack!.calculated = { rollModifiers: [], rollTotal: 0 } as never;
      ctx.attackRoll = 55;
      return runPluginHook(CombatBreakagePlugin, 'beforeAttackRoll', ctx);
    };
    expect(await flagged([trait('gear-breaker')])).toBe(true);
    expect(await flagged([])).toBe(false);
  });
});

describe('Passive warnings (decision D4)', () => {
  const passive = () => {
    const round = Object.assign(load({ attacks: [attack('mainHand', 81)], traits: [trait('passive')] }), {
      actorId: 'sam',
      actorName: 'Sam',
    });
    round.startPassive(0);
    return round;
  };

  it('warns when it attacks with more than half its OB', () => {
    const command = (bo: number) => ({ attacks: [{ attackName: 'mainHand', modifiers: { bo } }] }) as unknown as PrepareAttackCommand;
    expect(PrepareAttackHandler.passiveWarnings(command(41), passive()).map(warning => warning.code)).toEqual(['passive-half-ob']);
    expect(PrepareAttackHandler.passiveWarnings(command(40), passive())).toEqual([]);
    expect(PrepareAttackHandler.passiveWarnings(command(81), load({ attacks: [attack('mainHand', 81)] }))).toEqual([]);
  });

  it('warns when it parries with less than half', () => {
    const action = (parry: number) =>
      ({ parries: [{ actorId: 'sam', parryType: 'parry', parry, breakdown: passive().getParryBreakdown() }] }) as unknown as Action;
    expect(DeclareParryHandler.passiveWarnings(action(40), [passive()])).toEqual([
      { code: 'passive-parry', params: { actor: 'Sam', minimum: 41 }, requiresConfirm: false },
    ]);
    expect(DeclareParryHandler.passiveWarnings(action(41), [passive()])).toEqual([]);
  });
});

describe('situational talents', () => {
  const traits = [trait('composure', 2), trait('violent-prejudice', 1, 'Orc')];

  it('Composure starts ticked (decision D3), +10 per tier', () => {
    const options = situationalTraitOptions(traits, { skillId: 'leadership' });
    expect(options.find(option => option.traitId === 'composure')).toMatchObject({ value: 20, defaultTicked: true });
    expect(situationalTraitOptions(traits, { skillId: 'perception' })).toEqual([]);
  });

  it('Violent Prejudice takes 10 from the social maneuvers, except Intimidation', () => {
    const social = { skillId: 'influence', categoryId: 'social', specialization: 'bribery' };
    expect(situationalTraitModifiers(traits, social, ['violent-prejudice'])).toEqual([
      expect.objectContaining({ key: 'situational-violent-prejudice', value: -10 }),
    ]);
    expect(situationalTraitOptions(traits, { ...social, specialization: 'intimidation' }).map(option => option.traitId)).toEqual([
      'composure',
    ]);
  });
});
