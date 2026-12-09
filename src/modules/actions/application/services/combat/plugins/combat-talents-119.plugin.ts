import {
  COMPANION_RULE,
  racialTraitApplies,
  reverberativeSeverity,
  THE_SLAIN_BONUS,
  VIOLENT_PREJUDICE_BONUS,
} from '../../../../../actor-rounds/domain/services/combat-talents-119.js';
import {
  REVERBERATIVE_STRENGTH,
  THE_SLAIN,
  VIOLENT_PREJUDICE,
} from '../../../../../actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import { MOVING_MANEUVER_CRITICAL_TYPE } from '../../../../../actor-rounds/domain/value-objects/actor-round-alert.vo.js';
import type { CombatContext } from '../combat-context.js';
import { criticalModifiers, isMelee, isPreparing, isSpellAttack, rollModifiers, sourceTraits } from '../combat-modifiers.js';
import type { CombatPlugin } from '../combat-plugin.js';

/** Workspace spec 119: +10 OB in melee against the race of Violent Prejudice. */
export const CombatViolentPrejudicePlugin: CombatPlugin = {
  id: VIOLENT_PREJUDICE,
  group: 'offense',
  rule: COMPANION_RULE,
  hooks: {
    prepare: [
      {
        condition: ctx =>
          isPreparing(ctx) &&
          isMelee(ctx) &&
          !isSpellAttack(ctx) &&
          racialTraitApplies(ctx.sourceActor, VIOLENT_PREJUDICE, ctx.targetActor, ctx.attack?.modifiers.violentPrejudice),
        apply: ctx => void rollModifiers(ctx).add(VIOLENT_PREJUDICE, VIOLENT_PREJUDICE_BONUS),
      },
    ],
  },
};

/** Workspace spec 119: the criticals a race inflicts on an actor with The Slain for it have +10 to their roll. */
export const CombatTheSlainPlugin: CombatPlugin = {
  id: THE_SLAIN,
  group: 'critical',
  rule: COMPANION_RULE,
  hooks: {
    prepare: [
      {
        condition: ctx =>
          isPreparing(ctx) && racialTraitApplies(ctx.targetActor, THE_SLAIN, ctx.sourceActor, ctx.attack?.modifiers.theSlain),
        apply: ctx => void criticalModifiers(ctx).add(THE_SLAIN, THE_SLAIN_BONUS),
      },
    ],
  },
};

const extraSeverity = (ctx: CombatContext) => reverberativeSeverity(sourceTraits(ctx), ctx.criticalSeverities);

/** Workspace spec 119: a melee critical adds an Unbalancing one two severities lower. Runs after the expansion. */
export const CombatReverberativeStrengthPlugin: CombatPlugin = {
  id: REVERBERATIVE_STRENGTH,
  group: 'resolution',
  rule: COMPANION_RULE,
  hooks: {
    afterAttackRoll: [
      {
        condition: ctx => isMelee(ctx) && !isSpellAttack(ctx) && !!extraSeverity(ctx),
        apply: ctx => {
          ctx.extraCritical = {
            criticalType: MOVING_MANEUVER_CRITICAL_TYPE,
            severity: extraSeverity(ctx)!,
            traitId: REVERBERATIVE_STRENGTH,
          };
        },
      },
    ],
  },
};
