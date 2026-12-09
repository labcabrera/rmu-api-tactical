import { GEAR_BREAKER_ROLL } from '../../../../../actor-rounds/domain/services/combat-talents-119.js';
import { GEAR_BREAKER } from '../../../../../actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import { sourceTraitTier } from '../combat-modifiers.js';
import type { CombatContext } from '../combat-context.js';
import type { CombatPlugin } from '../combat-plugin.js';

const BREAKAGE_ROLLS = new Set([33, 77]);

/**
 * Core Law 6.1: a die showing 33 or 77, also one of the extra dice of an open-ended roll, calls for a breakage check.
 * Without the dice, only the first one (the unmodified roll, or the total) is known (spec 056).
 */
const dice = (ctx: CombatContext): number[] => (ctx.attackDice?.length ? ctx.attackDice : [ctx.unmodifiedRoll ?? ctx.attackRoll ?? 0]);

/** Workspace spec 119: a 55 too for an attacker with Gear Breaker. */
const asksForBreakage = (ctx: CombatContext, die: number): boolean =>
  BREAKAGE_ROLLS.has(die) || (die === GEAR_BREAKER_ROLL && sourceTraitTier(ctx, GEAR_BREAKER) > 0);

export const CombatBreakagePlugin: CombatPlugin = {
  id: 'breakage',
  group: 'resolution',
  rule: '§9.8',
  hooks: {
    beforeAttackRoll: [
      {
        condition: ctx => !!ctx.attack?.calculated && dice(ctx).some(die => asksForBreakage(ctx, die)),
        apply: ctx => {
          ctx.attack!.calculated!.breakageRoll = true;
        },
      },
    ],
  },
};
