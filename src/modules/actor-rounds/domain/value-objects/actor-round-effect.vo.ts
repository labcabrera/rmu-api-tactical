import { ApiSchema } from '@nestjs/swagger';
import type { InjurySource } from './injury.vo.js';

/** Bonus of the attacker against the foe it inflicted a critical on (Pressing the Advantage). */
export const PRESSING_ADVANTAGE = 'pressing-advantage';

/** Penalty to the attacks for the rest of the combat after inflicting a critical (Non-violent, workspace spec 039). */
export const NON_VIOLENT = 'non-violent';

/**
 * The Passive flaw (workspace spec 119): `value` (-15) to every action until a check of the upkeep works the actor up.
 * `data.checkBonus` is 3 x its SD bonus. Not the passive level of a dodge or block.
 */
export const PASSIVE_FLAW = 'passive-flaw';

/** Effects that change the action points of the round (spec 011, §1). */
export const SURPRISED = 'surprised';
export const FLATFOOTED = 'flatfooted';
/** Loses 1 AP (or its value) in the phase it is applied in; removed in the upkeep once applied (§8.3). */
export const STAGGERED = 'staggered';
/** Haste and speed: `value` extra AP (1-4). */
export const HASTE = 'haste';
export const SPEED = 'speed';
/** Reflexes: `value` extra AP (1-3) and +10/+15/+20 to the initiative. */
export const REFLEXES = 'reflexes';
/** Adrenal speed: `value` extra AP (2 or 4), only in the round it is applied in. */
export const ADRENAL_SPEED = 'adrenal-speed';
/** Hold Kind: loses `value` AP (3 when missing) from the first phase. */
export const HOLD = 'hold';
/** Mind distraction: loses `value` AP (1-3) from the first phase. */
export const DISTRACTION = 'distraction';
/** At most `value` AP in the round (Collapse Lung: 2). */
export const AP_CAP = 'ap-cap';
/** AP added (positive `value`) or taken (negative `value`) by the game master. */
export const MANUAL_AP = 'manual';

/** Out of the fight until its hits are over 0 again, or the game master ends it (§9.8 Hits). */
export const UNCONSCIOUS = 'unconscious';
export const DEAD = 'dead';
/** Dies when its rounds run out unless stabilized (spec 013, §3). */
export const DYING = 'dying';
/**
 * Frenzy (workspace spec 040, decision 7): `value` 1 (Frenzy) or 2 (Greater Frenzy), no rounds. It lasts until the
 * actor leaves it with an Adrenal Focus maneuver, falls unconscious or the combat ends.
 */
export const FRENZY = 'frenzy';
export const FRENZY_LEVELS = [1, 2];
/**
 * Fell beyond the death threshold while in frenzy (decision 14): unconscious, a physical RR every upkeep until it fails
 * (dead) or the hits are healed back to the threshold.
 */
export const FRENZY_DYING = 'frenzy-dying';
/** Critical states that keep the actor from acting (enriched critical data). */
export const INCAPACITATED = 'incapacitated';
export const PARALYZED = 'paralyzed';
/**
 * Grapple (§9.8; workspace spec 077, decision A3.1): `value` is the percent of the grapple, a penalty to every action
 * of the grappled actor. One effect per grappler (`targetActorId`, from the attacker of the critical): another grapple of
 * the same grappler adds up. An object (a net, a vine) has no grappler and `data.object` true; `data.tightened` is set
 * by an absolute failure of a Contortions escape, after which the actor cannot escape it alone.
 */
export const GRAPPLED = 'grappled';
/** Statuses that make a grappler let go of its grapples (decision A3.4). */
export const GRAPPLE_RELEASE_STATUSES = ['stunned', UNCONSCIOUS, INCAPACITATED, PARALYZED, DEAD];
/** Statuses of the critical data that become injuries instead of effects (spec 013, §3). */
export const PENALTY = 'penalty';
export const BLEEDING = 'bleeding';

/**
 * Fear states (Table 14-3a, workspace spec 022, decision 9), mildest first: they last until a rally or the game master
 * removes them. Routed and broken actors cannot declare attacks (forced actions still can); the rest of each state is a
 * warning for the game master.
 */
export const FEAR_BALK = 'fear-balk';
export const FEAR_RETREAT = 'fear-retreat';
export const FEAR_ROUTED = 'fear-routed';
export const FEAR_BROKEN = 'fear-broken';
export const FEAR_EFFECTS = [FEAR_BALK, FEAR_RETREAT, FEAR_ROUTED, FEAR_BROKEN];
/** Fear states that keep the actor from declaring attacks. */
export const FEAR_NO_ATTACK_EFFECTS = [FEAR_ROUTED, FEAR_BROKEN];

/**
 * Effects the critical and fumble tables only gave in the text (workspace spec 034, phase 4). `half_activity` caps the
 * AP at 2 and `half_movement` halves the movement rate; `cannot_parry` and `cannot_attack` keep the actor from parrying
 * and from declaring attacks; `disarmed` from attacking with an item until the game master removes it; `arm_useless`
 * is both (a `limb_useless` arm; a leg is `half_movement`). `initiative_penalty` (negative `value`) lowers the
 * initiative, `attack_penalty` (negative `value`) the OB, and `blinded` fights in pitch black (-100).
 */
export const HALF_ACTIVITY = 'half_activity';
export const HALF_MOVEMENT = 'half_movement';
export const CANNOT_PARRY = 'cannot_parry';
export const CANNOT_ATTACK = 'cannot_attack';
export const DISARMED = 'disarmed';
export const ARM_USELESS = 'arm_useless';
export const INITIATIVE_PENALTY = 'initiative_penalty';
export const ATTACK_PENALTY = 'attack_penalty';
export const BLINDED = 'blinded';
/** AP cap of half activity. */
export const HALF_ACTIVITY_AP = 2;
/** OB modifier of a blinded attacker: the pitch black row of Table 5-1 where sight is required (ch. 15). */
export const BLINDED_MODIFIER = -100;

/**
 * Workspace spec 076, §2.4: positive OB and DB effects. `ob_bonus` and `db_bonus` (`value` > 0) add up, one effect
 * each; `battle-cry` gives `value` (10) to both for the rest of the combat (no rounds) and is unique.
 */
export const OB_BONUS = 'ob_bonus';
export const DB_BONUS = 'db_bonus';
export const BATTLE_CRY = 'battle-cry';
export const BATTLE_CRY_BONUS = 10;
/**
 * Workspace spec 076, §2.4: `aiming` (+`value` to the next ranged attack against `targetActorId` with the item
 * `data.itemId`), `critical-reroll` (a critical against or from `targetActorId` can be rolled again; `data.kind` is
 * `offense` or `defense`) and `precision` (`value` added to the next critical against `targetActorId`, `data.obPenalty`
 * taken from its OB). Each one is unique: the new one replaces the old.
 */
export const AIMING = 'aiming';
export const CRITICAL_REROLL = 'critical-reroll';
export const PRECISION = 'precision';
/** Kind of a `critical-reroll`: the attacker rerolls its critical (`offense`) or the defender the one it takes (`defense`). */
export type CriticalRerollKind = 'offense' | 'defense';
/**
 * Workspace spec 076, §2.4: a spasm for `rounds` rounds: a stun of `value` (-50), 2 AP less and 1 hit lost in every
 * upkeep. Unique: the new one replaces the old.
 */
export const SPASM = 'spasm';
export const SPASM_STUN = -50;
export const SPASM_AP_LOSS = 2;
export const SPASM_HITS = 1;

/**
 * Adrenal moves (§3.4; workspace spec 079, decision B3), created by an `adrenal` maneuver from the next round:
 * - `adrenal-defense`: `value` 1 (partial success) a partial dodge takes no concentration; 2 (success) also a full
 *   dodge declared as a concentration; 4 (the doubled first round of an absolute success) a full dodge as an
 *   instantaneous action; -1 (absolute failure) no dodge at all;
 * - `adrenal-focus`: `value` to the Brawn, Gymnastic and Movement maneuvers (+25, +50 doubled, +12 partial);
 * - `adrenal-strength`: `value` attack sizes of the melee attacks and the weight multiplier of the feats of strength
 *   (+1 ×4, +2 ×8; -1 ×1/4 after an absolute failure);
 * - `adrenal-speed` (above) gives its AP.
 * `adrenal-block`: the mental block of an absolute failure of Table 3-4, `value` (-25) to the skill `data.skillId` for
 * the rest of the combat (an absolute success of that skill lifts it).
 */
export const ADRENAL_DEFENSE = 'adrenal-defense';
export const ADRENAL_FOCUS = 'adrenal-focus';
export const ADRENAL_STRENGTH = 'adrenal-strength';
export const ADRENAL_BLOCK = 'adrenal-block';
export const ADRENAL_BLOCK_PENALTY = -25;
/**
 * Fortitude (§3.5; workspace spec 079, decision B4): `value` is the percent of the fatigue, hit loss, injury and stun
 * penalties taken off (50, 100 in the first round of an absolute success, 25 on a partial success).
 */
export const FORTITUDE = 'fortitude';

/**
 * Workspace spec 079, C4 (§15.2): the actor failed a breath check and suffocates: 1d10 hits in every upkeep while it
 * lasts. `data.underwater` when it inhaled water (it is also stunned -50). It ends when the game master stops the breath.
 */
export const SUFFOCATING = 'suffocating';

/** Effects of which only the last one applied counts (workspace spec 076). */
const REPLACING_STATUSES = [AIMING, CRITICAL_REROLL, PRECISION, SPASM];

export const AP_EFFECT_STATUSES = [
  SURPRISED,
  FLATFOOTED,
  STAGGERED,
  HASTE,
  SPEED,
  REFLEXES,
  ADRENAL_SPEED,
  HOLD,
  DISTRACTION,
  AP_CAP,
  MANUAL_AP,
];

@ApiSchema({ description: 'An effect on an actor, such as stun or bleeding.' })
export class ActorRoundEffect {
  constructor(
    public readonly id: string,
    public readonly status: string,
    public value: number | undefined,
    public rounds: number | undefined,
    /** Round the effect was applied in. Effects stored without it lose a round in every upkeep. */
    public appliedRound?: number,
    /** Phase the effect was applied in: 0 before the action phases, 1-4 in an action phase, 5 in the upkeep. */
    public appliedPhase?: number,
    /** Action points the actor had spent in the round before the effect (§8.3 Upkeep). */
    public spentApBefore?: number,
    /** Actor the effect refers to, such as the foe of a `pressing-advantage`. */
    public targetActorId?: string,
    /** Where the effect comes from: the critical or fumble, or the strategic condition it was copied from. */
    public source?: InjurySource,
    /** First round the effect counts in (a delayed effect, spec 034): before it, it neither applies nor loses rounds. */
    public fromRound?: number,
    /**
     * Workspace spec 068, decision 6: a dying effect whose cause (the injury of the same action or critical) was
     * treated; the next successful stabilization removes it.
     */
    public causeTreated?: boolean,
    /** Data the effect needs that `value` and `targetActorId` do not hold (workspace spec 076, §2.4). */
    public data?: Record<string, unknown>,
  ) {}

  /** The effect is delayed and has not started by `round`. */
  static isPending(effect: ActorRoundEffect, round: number): boolean {
    return effect.fromRound !== undefined && effect.fromRound !== null && effect.fromRound > round;
  }

  static isUnique(effect: ActorRoundEffect): boolean {
    switch (effect.status) {
      case DEAD:
      case UNCONSCIOUS:
      case DISARMED:
      case FRENZY:
      case FRENZY_DYING:
      case BATTLE_CRY:
      case SUFFOCATING:
      case PASSIVE_FLAW:
      case 'surprised':
      case 'flatfooted':
        return true;
    }
    return false;
  }

  /** Only the last one counts: a new one replaces the one the actor had (workspace spec 076). */
  static isReplacing(effect: ActorRoundEffect): boolean {
    return REPLACING_STATUSES.includes(effect.status);
  }

  static isStackable(effect: ActorRoundEffect): boolean {
    switch (effect.status) {
      case 'penalty':
      case 'fatigue':
        return true;
    }
    return false;
  }

  /** Surprise states (§8.3 Surprise): they last the round they are set in, whatever the action points spent. */
  static isRoundBound(effect: ActorRoundEffect): boolean {
    return effect.status === 'surprised' || effect.status === 'flatfooted';
  }
}
