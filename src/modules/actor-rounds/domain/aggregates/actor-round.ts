import { randomUUID } from 'crypto';
import type { AttackLocation } from '../../../actions/domain/value-objects/attack-location.vo.js';
import { BaseAggregateRoot } from '../../../shared/domain/aggregates/base-aggregate.js';
import { NotFoundError, UnprocessableEntityError, ValidationError } from '../../../shared/domain/errors/errors.js';
import { ActorRoundCreatedEvent } from '../events/actor-round.events.js';
import {
  ActorRoundAlert,
  type AlertOutcome,
  type ReactionAlertData,
  type StrayShotData,
  type AlertResult,
} from '../value-objects/actor-round-alert.vo.js';
import { type ActorRollProfile, rollProfileOf } from '../value-objects/actor-roll-profile.vo.js';
import { ActorRoundAlertModifier } from '../value-objects/actor-round-alert-modifier.vo.js';
import { ActorRoundAttack, isBodyAttack } from '../value-objects/actor-round-attack.vo.js';
import { ActorRoundDefenseMode, type DefenseLevel } from '../value-objects/actor-round-defense-mode.vo.js';
import { ActorRoundDefense } from '../value-objects/actor-round-defense.vo.js';
import {
  ActorRoundEffect,
  ADRENAL_BLOCK,
  ADRENAL_DEFENSE,
  ADRENAL_FOCUS,
  ADRENAL_SPEED,
  ADRENAL_STRENGTH,
  FORTITUDE,
  AP_CAP,
  ARM_USELESS,
  ATTACK_PENALTY,
  BATTLE_CRY,
  BATTLE_CRY_BONUS,
  BLEEDING,
  CRITICAL_REROLL,
  DB_BONUS,
  OB_BONUS,
  SPASM,
  SPASM_AP_LOSS,
  SPASM_HITS,
  SPASM_STUN,
  SUFFOCATING,
  CANNOT_ATTACK,
  CANNOT_PARRY,
  DEAD,
  DISARMED,
  DISTRACTION,
  DYING,
  FEAR_BROKEN,
  FEAR_EFFECTS,
  FEAR_NO_ATTACK_EFFECTS,
  FEAR_ROUTED,
  FLATFOOTED,
  FRENZY,
  FRENZY_DYING,
  FRENZY_LEVELS,
  GRAPPLED,
  HALF_ACTIVITY,
  HALF_ACTIVITY_AP,
  HALF_MOVEMENT,
  INCAPACITATED,
  INITIATIVE_PENALTY,
  PARALYZED,
  HASTE,
  HOLD,
  MANUAL_AP,
  NON_VIOLENT,
  PASSIVE_FLAW,
  PENALTY,
  PRESSING_ADVANTAGE,
  REFLEXES,
  SPEED,
  STAGGERED,
  SURPRISED,
  UNCONSCIOUS,
} from '../value-objects/actor-round-effect.vo.js';
import {
  ActorRoundFatigue,
  ALTITUDE_REST_ROUNDS_PER_POINT,
  MAX_FATIGUE_PENALTY,
  REST_ROUNDS_PER_POINT,
} from '../value-objects/actor-round-fatigue.vo.js';
import type { ActorRoundHazard } from '../value-objects/actor-round-hazard.vo.js';
import { ActorRoundHP } from '../value-objects/actor-round-hp.vo.js';
import { ActorRoundInitiative } from '../value-objects/actor-round-initiative.vo.js';
import { ActorRoundMovement } from '../value-objects/actor-round-movement.vo.js';
import type { ActorRoundPenaltySource } from '../value-objects/actor-round-penalty-source.vo.js';
import { ActorRoundPenalty } from '../value-objects/actor-round-penalty.vo.js';
import { ActorRoundPhaseLog } from '../value-objects/actor-round-phase-log.vo.js';
import { ActorRoundShield } from '../value-objects/actor-round-shield.vo.js';
import {
  ActorRoundTrait,
  NATURAL_HASTE,
  STRIKE_REFLEX,
  GEAR_BREAKER,
  PAIN_INTOLERANT,
  PASSIVE_TRAIT,
  POWER_BURN,
  SHIELD_BANE,
} from '../value-objects/actor-round-trait.vo.js';
import { ActorRoundUsedBo } from '../value-objects/actor-round-used-bo.vo.js';
import type { ActorRoundBoReservation } from '../value-objects/actor-round-bo-reservation.vo.js';
import type { ActorType } from '../value-objects/actor-type.vo.js';
import { ApLedgerEntry, type ApLedgerKind } from '../value-objects/ap-ledger-entry.vo.js';
import { ApModifier, type ApModifierSource } from '../value-objects/ap-modifier.vo.js';
import type { HpChange, HpLogEntry } from '../value-objects/hp-log-entry.vo.js';
import { ACTION_PHASES, ActionPointCapacity } from '../services/action-point-capacity.js';
import {
  InjuryTreatmentRules,
  type MedicalOutcome,
  type TacticalProcedure,
  type TreatmentApplyOptions,
  type TreatmentEffect,
} from '../services/injury-treatment.js';
import {
  buildInjury,
  deriveInjurySeverity,
  type BodySide,
  type Injury,
  type InjurySource,
  type InjuryTreatment,
  isBleeding,
  isPenalizing,
  type Pace,
  PACES,
  toBodyLocation,
  type TreatmentInProgress,
} from '../value-objects/injury.vo.js';
import type { ItemConsumed, TemporaryModifier, TemporaryModifierKind } from '../value-objects/temporary-modifier.vo.js';
import type { ActorRoundProps, ActorRoundSnapshot } from './actor-round-props.js';
import { isLostLimbLocation, LOST_LEG_MAX_PACE, type LostLimb } from '../value-objects/lost-limb.vo.js';
import { SOUL_DEPARTURE_ROUNDS } from '../services/limb-and-life-rules.js';
import { type ActorRoundBreath, copyBreath } from '../value-objects/actor-round-breath.vo.js';
import {
  BREATH_ADRENAL_FOCUS_BONUS,
  breathCheckDifficulty,
  breathHeldRounds,
  type ResolvedExtremeTemperature,
  suffocationHits,
  WATER_INHALED_STUN,
} from '../services/environment-rules.js';
import { adjustSeverity, expandSeverity } from '../../../shared/domain/severity.js';
import { elementalSeveritySteps } from '../services/elemental-talents.js';
import { toAttackLocation } from '../../../actions/domain/value-objects/attack-location.vo.js';
import { PoisonStages, type Random } from '../services/poison-stages.js';
import type {
  AntidoteData,
  InjuryPoison,
  PoisonCondition,
  PoisonData,
  PoisonExposure,
  PoisonSeverity,
  PoisonSeverityRow,
} from '../value-objects/poison.vo.js';
import type { ActorRoundResistance } from '../value-objects/actor-round-resistance.vo.js';
import {
  activeStyleAbility,
  type ActorRoundActiveStyle,
  type ActorRoundFightingStyle,
  OPTIONAL_STYLE_ABILITIES,
} from '../value-objects/actor-round-fighting-style.vo.js';

import {
  type ActorRoundItem,
  ActorRoundItems,
  type ItemCoating,
  type ItemModifier,
  UNARMORED_AT,
} from '../value-objects/actor-round-item.vo.js';
import {
  COMPANION_RULE,
  GEAR_BREAKER_PENALTY,
  IRON_GRIP_MANEUVER,
  PAIN_FAILURE_PER_ROUND,
  PASSIVE_INJURED_BONUS,
  PASSIVE_PENALTY,
  PASSIVE_SD_MULTIPLIER,
  TALENT_CHECK_PIVOT,
} from '../services/combat-talents-119.js';
import { type BreakageModifier, BreakageResolver, type BreakageResult } from '../services/breakage-resolver.js';
import {
  CONCENTRATING,
  CONCENTRATING_EFFECT_KINDS,
  CONCENTRATION_COST_MULTIPLIER,
  type ConcentrationFocus,
  type ConcentrationKind,
  type ConcentrationSourceAction,
  type HeldActionFocus,
  MENTAL_FOCUS_EXTENDED_ROUNDS,
  type MentalFocusReason,
} from '../value-objects/concentration-focus.vo.js';

/** Lightning Reflexes (workspace spec 032): initiative per time selected. */
const LIGHTNING_REFLEXES = 'lightning-reflexes';
const LIGHTNING_REFLEXES_BONUS = 5;
/** Raging Wind (workspace spec 040, decision 16): initiative when the round starts in frenzy. */
const RAGING_WIND = 'raging-wind';
const RAGING_WIND_BONUS = 5;

/** A breakage check of an item of the actor (spec 019, §2). */
export interface BreakageCheckInput {
  itemId: string;
  roll: number;
  unmodifiedRoll?: number;
  alertId?: string;
  /** The strength of the item when it has none, or the game master's one. */
  strength?: number;
  modifiers?: BreakageModifier[];
  tacticalGameName?: string;
  actionId?: string;
  /** Phase of the game (0-5, as the hits log) the check is made in, for the round log (workspace spec 087). */
  phase?: number;
}

export interface BreakageCheckResult {
  itemId: string;
  roll: number;
  unmodified66: boolean;
  total: number;
  breakdown: BreakageModifier[];
  result: BreakageResult;
  /** The damage (or repair) added to the item; none on a success. */
  modifier?: ItemModifier;
}

/** Fields of an injury the game master can change (spec 013, §3). */
export type InjuryPatch = Partial<
  Pick<Injury, 'type' | 'severity' | 'location' | 'side' | 'penalty' | 'bleeding' | 'bleedingControl' | 'flags' | 'description' | 'status'>
>;

/** When an effect lands: the phase (see `ActorRoundEffect.appliedPhase`) and the AP the actor had spent in the round. */
/** A critical alert rolled by the game master (workspace spec 077, decision D3). */
export interface CriticalAlertRoll {
  alertId: string;
  origin: string | null;
  criticalType: string;
  criticalSeverity: string;
  roll: number;
  criticalKey: string;
  damage: number;
  text: string;
  location: string | null;
}

/** What a pending critical alert asks for: its origin, table, severity and the location its origin fixed. */
export interface PendingCritical {
  alert: ActorRoundAlert;
  origin: string | null;
  criticalType: string | undefined;
  criticalSeverity: string;
  location: AttackLocation | undefined;
}

export interface EffectApplication {
  phase: number;
  spentAp: number;
}

/** Action points lost by a surprised actor when the effect has no value (§8.3 Surprise). */
const DEFAULT_SURPRISE_LOST_AP = 2;

/** Action points of a round before any modifier: one per action phase (§8.3). */
export const BASE_ACTION_POINTS = 4;

/** AP lost by a staggered actor when the effect has no value. */
const DEFAULT_STAGGERED_LOST_AP = 1;

/** AP lost under Hold Kind when the effect has no value. */
const DEFAULT_HOLD_LOST_AP = 3;

/** Initiative bonus of the Reflexes effect by its value (1-3). */
const REFLEXES_INITIATIVE_BONUS: Record<number, number> = { 1: 10, 2: 15, 3: 20 };

/** Range of values of the AP effects that need one. */
const AP_EFFECT_VALUE_RANGES: Record<string, [number, number]> = {
  [HASTE]: [1, 4],
  [SPEED]: [1, 4],
  [REFLEXES]: [1, 3],
  [ADRENAL_SPEED]: [1, 4],
  [DISTRACTION]: [1, 3],
  [HOLD]: [1, BASE_ACTION_POINTS],
  [STAGGERED]: [1, BASE_ACTION_POINTS],
  [AP_CAP]: [0, BASE_ACTION_POINTS * 2],
};

/** An action as the AP ledger sees it, to rebuild the ledger of actor rounds stored without one. */
export interface LedgerSourceAction {
  id: string;
  phaseStart: number;
  phaseEnd: number | null;
  freeAction: boolean;
}

/** Alerts the game master marks as resolved by hand (spec 034, workspace spec 076). */
const MANUALLY_RESOLVED_ALERTS: string[] = [
  'critical',
  'reaction-available',
  'terrible-luck',
  'mental-focus',
  'fall-suggested',
  'death-threshold',
  'knocked-back',
  'stray-shot',
  // Workspace spec 079, C1: the game master confirms the loss of the limb or dismisses it
  'limb-loss',
  // Workspace spec 079, C4: the outcome of the absolute Endurance maneuver of a held breath
  'breath-check',
  // Workspace spec 087: read or rolled elsewhere (a group check, an RR without its alert), the game master closes them
  'wound-reopened',
  'fear-check-suggested',
  'revulsion-rr',
  // Workspace spec 100: the house fear alerts, also closed by an RR or by `fear-ease`
  'fear-surrounded',
  'fear-alone',
  'fear-ease-suggested',
  // Workspace spec 119: resolved with their roll, with an outcome or dismissed
  'iron-grip',
  'passive-check',
  'pain-intolerant',
];

/** Alerts whose roll is sent when they are resolved (workspace spec 119). */
const TALENT_CHECK_ALERTS: string[] = ['iron-grip', 'passive-check'];

/** Hits that ask for the RR of Pain Intolerant (workspace spec 119, decision D6): not the bleeding nor a correction. */
const PAINFUL_HITS: string[] = ['attack', 'critical', 'fumble', 'hazard'];

/** What the upkeep of an actor round reads besides the actor (workspace specs 068, 077 and 079). */
export interface UpkeepOptions {
  tourniquet?: { loosenEveryRounds: number; graceRounds: number };
  slowFatigueRecovery?: boolean;
  /** Workspace spec 079, C3: the extreme temperature of the environment of the game. */
  extremeTemperature?: ResolvedExtremeTemperature | null;
  /** Dice of the upkeep (the suffocation), for the tests. */
  random?: () => number;
}

/** Effect of the critical tables that knocks the target back, its value in feet (workspace spec 079, decision A4). */
export const KNOCKED_BACK_DISTANCE = 'knocked_back_distance';

/** §9.8 Stun: the flat penalty of a creature immune to stun, for 1 round (workspace spec 079, decision A3). */
export const STUN_IMMUNE_PENALTY = -25;

/**
 * §9.8 Penalties (workspace spec 079, decision A3): total penalties (hits lost included) from which an action with effort
 * asks for an endurance roll, from which the actor is dying (a roll every round) and from which it dies.
 */
export const PENALTY_EXERTION_THRESHOLD = -100;
export const PENALTY_DYING_THRESHOLD = -200;
export const PENALTY_DEATH_THRESHOLD = -300;

/** Effects that break every concentration at once (§8.1; workspace spec 077, decision A2.5). */
const CONCENTRATION_BREAKING_EFFECTS = [UNCONSCIOUS, DEAD, PARALYZED];

/** The grapple penalty goes no further than -100 (workspace spec 077, decision A3.2, P3). */
const MAX_GRAPPLE_PENALTY = 100;

/** Phase number of the upkeep (see `Game.getEffectPhase`). */
const UPKEEP_PHASE = 5;

/** Effect each condition of a poisoning puts (workspace spec 042, decision 7). */
const POISON_CONDITION_EFFECTS: Record<PoisonCondition, string> = {
  unconscious: UNCONSCIOUS,
  coma: UNCONSCIOUS,
  paralyzed: PARALYZED,
  incapacitated: INCAPACITATED,
  dead: DEAD,
};

/** What the poisoning needs of a resistance roll. */
export interface PoisonRrResult {
  roll: number;
  bonus: number;
  total: number;
  failure: number;
  resisted: boolean;
  severity?: PoisonSeverity;
}

/** Initiative bonus of an actor with Strike Reflex when the game master declares it. */
const STRIKE_REFLEX_BONUS = 20;

/** A held pressure: only a success stops the bleeding (workspace spec 068). */
const isPressureHeldResult = (result: string): boolean => result === 'success' || result === 'absolute-success';

/** Stun relief of a herb that removes every stun (workspace spec 062). */
export const ALL_STUN_ROUNDS = 999;

/** Fatigue of a critical (a `fatigue` effect, negative value) and its penalty source (workspace spec 077, D8). */
const FATIGUE_EFFECT = 'fatigue';
const FATIGUE_CRITICAL = 'fatigue-critical';
/** Penalty sources Fortitude reduces (§3.5): fatigue, hit loss, injuries and stun. */
/** Adrenal Defense levels (workspace spec 079, decision B3): a full dodge as a concentration, or instantaneous. */
const ADRENAL_DEFENSE_FULL = 2;
const ADRENAL_DEFENSE_INSTANT_FULL = 4;
const FORTITUDE_SOURCES: ActorRoundPenaltySource[] = ['injury', 'critical', 'hp', 'stunned', 'fatigue', 'fatigue-critical'];

/** The OB of the round a calculation works on (workspace spec 083): spent for good, or with the reservations on top. */
interface BoState {
  usedBo: ActorRoundUsedBo[];
  ceiling: number | null;
  parries: number[];
}

export class ActorRound extends BaseAggregateRoot<ActorRoundProps> {
  /** Workspace spec 082: the most OB any attack has, without the parries, after the attacks of the round. Null: no cap. */
  public boCeiling: number | null = null;
  /** Workspace spec 083, ADR 0013: OB committed by actions not applied yet, in the order it was committed. */
  public boReservations: ActorRoundBoReservation[] = [];

  private constructor(
    id: string,
    public readonly gameId: string,
    public readonly round: number,
    public readonly actorType: ActorType,
    public readonly actorId: string,
    public readonly actorName: string,
    public readonly size: number,
    public readonly raceName: string,
    public readonly level: number,
    public readonly factionId: string,
    public readonly movement: ActorRoundMovement,
    public readonly initiative: ActorRoundInitiative,
    public readonly actionPoints: number,
    public hp: ActorRoundHP,
    public fatigue: ActorRoundFatigue,
    public penalty: ActorRoundPenalty,
    public defense: ActorRoundDefense,
    public attacks: ActorRoundAttack[],
    public usedBo: ActorRoundUsedBo[],
    public parries: number[],
    public effects: ActorRoundEffect[],
    public alerts: ActorRoundAlert[],
    public defenseMode: ActorRoundDefenseMode,
    public phaseLog: ActorRoundPhaseLog[],
    /** AP spent, lost or used by instantaneous actions, by phase and action (spec 011, §2). */
    public apLedger: ApLedgerEntry[],
    public traits: ActorRoundTrait[],
    public imageUrl: string | undefined,
    public owner: string,
    public readonly createdAt: Date,
    public readonly updatedAt: Date | null,
  ) {
    super(id);
    this.refreshActionPoints();
  }

  /** Modifiers of the AP capacity, derived from the effects. */
  public apModifiers: ApModifier[] = [];

  /** AP of each action phase (index 0 is phase 1), derived from the modifiers and the ledger. */
  public apCapacity: number[] = [];

  /** AP of phase losses that found no capacity left in the round: they fall on phase 1 of the next one (§9.8). */
  public apPendingLoss = 0;

  /** The AP of `apPendingLoss` by the effect that left them. */
  private apPendingByEffect: Record<string, number> = {};

  /** Injuries of the actor (spec 013, §3): those it brought from its character and those taken in the game. */
  public injuries: Injury[] = [];

  /** Changes of the hits in this round, with their origin (spec 013, §1.1). Each round starts with none. */
  public hpLog: HpLogEntry[] = [];

  /** Strategic character of a character actor. */
  public characterId: string | undefined;

  /** NPC of rmu-api-npcs an NPC actor is a specimen of (spec 055): its stat block gives its skills. */
  public npcId: string | undefined;

  /** Items of the actor (spec 019): those of its character, or the attacks and shield of an NPC. */
  public items: ActorRoundItem[] = [];

  /** Resistance roll bonuses of its character (workspace spec 022): none for NPCs. */
  public resistances: ActorRoundResistance[] = [];

  /** Fighting styles of its character (workspace spec 032): none for NPCs. */
  public fightingStyles: ActorRoundFightingStyle[] = [];

  /**
   * Enc % of the armour its character wears (workspace spec 077, decision B1.2), copied from the sheet: the default
   * `armorEncumbrance` of its casts. 0 for NPCs.
   */
  public armorEncumbrance = 0;

  /** The fighting style it fights with (workspace spec 032), kept from round to round. */
  public activeStyle: ActorRoundActiveStyle | null = null;

  /** Held actions of the actor (§8.3), each a concentration focus (workspace spec 077, decision A2.1). */
  public heldActions: HeldActionFocus[] = [];

  /**
   * Height of the actor in feet (workspace spec 077, decision D12): copied from the character sheet, written by the game
   * master for an NPC. Null: unknown. A deliberate fall takes it off the distance (§15.4).
   */
  public height: number | null = null;

  /** Falls and falling objects of this round (workspace spec 077, decision D2). Each round starts with none. */
  public hazards: ActorRoundHazard[] = [];

  /** Limbs lost for good (workspace spec 079, C1), from the character and confirmed in the game; copied round to round. */
  public lostLimbs: LostLimb[] = [];

  /** The round the actor died in (workspace spec 079, C6): its soul departs `SOUL_DEPARTURE_ROUNDS` later. Null: alive. */
  public deathRound: number | null = null;

  /** The breath the actor holds (workspace spec 079, C4, §15.2); null while it breathes. Copied round to round. */
  public breath: ActorRoundBreath | null = null;

  /**
   * Workspace spec 079, C3 (§15.3): the game master marked the actor protected from the extreme temperature of the
   * environment (clothing, magic, shelter): the upkeep asks for no critical. Copied round to round.
   */
  public protectedFromEnvironment = false;

  /** The last critical rolled from an alert (workspace spec 077, decision D3), for the answer; not stored. */
  public lastCriticalRoll: CriticalAlertRoll | undefined;

  /** The last breakage check (spec 019), for the answer of the check; not stored. */
  public lastBreakageCheck: BreakageCheckResult | undefined;

  /** The attack of the fumble whose effects are being added, for its breakage alert. */
  private fumbleAttackName: string | undefined;

  /** What the actor brought into the game (only in the actor round built from its character). */
  public snapshot: ActorRoundSnapshot | undefined;

  /** Poisons waiting for their RR (workspace spec 042, decision 9). */
  public poisonExposures: PoisonExposure[] = [];

  /** Strategic items spent in the game (workspace spec 068, decision 7), copied from round to round. */
  public itemsConsumed: ItemConsumed[] = [];

  /** Lasting morale and fear RR modifiers (workspace spec 068, decision 19), copied from round to round. */
  public temporaryModifiers: TemporaryModifier[] = [];

  /** Fright level of an NPC from its stat block (workspace spec 068, decision 17); null for characters. */
  public frightLevel: number | null = null;

  /**
   * Size the actor suffers criticals as, in steps from medium (Creature Law T-3.1d; workspace spec 075, decision 3):
   * only for an NPC whose critical size differs from its size; null takes `size`.
   */
  public criticalSize: number | null = null;

  /** Critical code I of an NPC (T-3.1e): every critical it suffers is one severity lower, and below A none. */
  public reduceCriticalSeverity = false;

  /**
   * Critical code @ of an NPC (§9.8 Stun; workspace spec 079, decision A3): a stun becomes a single -25 for 1 round,
   * which does not stack.
   */
  public stunImmune = false;

  static create(
    gameId: string,
    round: number,
    actorType: ActorType,
    actorId: string,
    actorName: string,
    size: number,
    raceName: string,
    level: number,
    factionId: string,
    movement: ActorRoundMovement,
    initiative: ActorRoundInitiative,
    actionPoints: number,
    hp: ActorRoundHP,
    fatigue: ActorRoundFatigue,
    penalty: ActorRoundPenalty,
    defense: ActorRoundDefense,
    attacks: ActorRoundAttack[],
    effects: ActorRoundEffect[],
    alerts: ActorRoundAlert[],
    imageUrl: string | undefined,
    owner: string,
    traits: ActorRoundTrait[] = [],
  ): ActorRound {
    const actorRound = new ActorRound(
      randomUUID(),
      gameId,
      round,
      actorType,
      actorId,
      actorName,
      size,
      raceName,
      level,
      factionId,
      movement,
      initiative,
      actionPoints,
      hp,
      fatigue,
      penalty,
      defense,
      attacks,
      [],
      [],
      effects,
      alerts,
      ActorRoundDefenseMode.none(),
      [],
      [],
      traits,
      imageUrl,
      owner,
      new Date(),
      null,
    );
    actorRound.calculateCurrentBo();
    actorRound.apply(new ActorRoundCreatedEvent(actorRound));
    return actorRound;
  }

  static empty(): ActorRound {
    return ActorRound.fromProps({
      id: randomUUID(),
      gameId: '',
      round: 0,
      actorType: 'character',
      actorId: '',
      actorName: '',
      size: 1,
      raceName: '',
      level: 0,
      factionId: '',
      movement: new ActorRoundMovement(0, 0, '', ''),
      initiative: new ActorRoundInitiative(0, 0, undefined, undefined),
      actionPoints: 0,
      hp: new ActorRoundHP(0, 0),
      fatigue: new ActorRoundFatigue(0, 0, 0),
      penalty: new ActorRoundPenalty([]),
      defense: new ActorRoundDefense(0, 0, 0, 0, 0, 0, null, 0),
      attacks: [],
      usedBo: [],
      parries: [],
      effects: [],
      alerts: [],
      imageUrl: undefined,
      owner: '',
      createdAt: new Date(),
      updatedAt: null,
    });
  }

  static fromProps(props: ActorRoundProps): ActorRound {
    const actorRound = new ActorRound(
      props.id,
      props.gameId,
      props.round,
      props.actorType,
      props.actorId,
      props.actorName,
      props.size,
      props.raceName,
      props.level,
      props.factionId,
      props.movement,
      props.initiative,
      props.actionPoints,
      props.hp,
      ActorRoundFatigue.from(props.fatigue),
      props.penalty,
      props.defense,
      props.attacks,
      props.usedBo,
      props.parries,
      props.effects,
      (props.alerts || []).map(alert => ActorRoundAlert.from(alert)),
      props.defenseMode ?? ActorRoundDefenseMode.none(),
      props.phaseLog ?? [],
      ActorRound.readLedger(props),
      props.traits ?? [],
      props.imageUrl,
      props.owner,
      props.createdAt,
      props.updatedAt,
    );
    actorRound.injuries = (props.injuries ?? []).map(injury => ActorRound.copyInjury(injury));
    actorRound.poisonExposures = (props.poisonExposures ?? []).map(exposure => structuredClone(exposure));
    actorRound.hpLog = (props.hpLog ?? []).map(entry => ({ ...entry }));
    actorRound.characterId = props.characterId ?? (props.actorType === 'character' ? props.actorId : undefined);
    actorRound.npcId = props.npcId;
    actorRound.items = (props.items ?? []).map(item => ActorRoundItems.copy(item));
    actorRound.snapshot = props.snapshot;
    actorRound.resistances = (props.resistances ?? []).map(resistance => ({ ...resistance }));
    actorRound.fightingStyles = (props.fightingStyles ?? []).map(style => ActorRound.copyStyle(style));
    actorRound.activeStyle = props.activeStyle ? ActorRound.copyActiveStyle(props.activeStyle) : null;
    actorRound.itemsConsumed = (props.itemsConsumed ?? []).map(each => ({ ...each }));
    actorRound.temporaryModifiers = (props.temporaryModifiers ?? []).map(each => ({ ...each }));
    actorRound.frightLevel = props.frightLevel ?? null;
    actorRound.criticalSize = props.criticalSize ?? null;
    actorRound.reduceCriticalSeverity = props.reduceCriticalSeverity ?? false;
    actorRound.stunImmune = props.stunImmune ?? false;
    actorRound.armorEncumbrance = props.armorEncumbrance ?? 0;
    actorRound.heldActions = (props.heldActions ?? []).map(each => ({ ...each }));
    actorRound.height = props.height ?? null;
    actorRound.hazards = (props.hazards ?? []).map(hazard => structuredClone(hazard));
    actorRound.lostLimbs = (props.lostLimbs ?? []).map(limb => ({ ...limb }));
    actorRound.deathRound = props.deathRound ?? null;
    actorRound.breath = copyBreath(props.breath);
    actorRound.protectedFromEnvironment = props.protectedFromEnvironment ?? false;
    actorRound.boCeiling = props.boCeiling ?? null;
    actorRound.boReservations = (props.boReservations ?? []).map(reservation => ({ ...reservation }));
    actorRound.normalizeLegacy();
    // Derived: recomputed so that values stored with the penalties folded in are corrected.
    actorRound.calculateCurrentBo();
    // Derived too: actor rounds stored with older hit point or stun penalties read with the current ones.
    actorRound.applyPenalties();
    // The held actions are concentration foci (workspace spec 077): the AP modifiers count them.
    actorRound.refreshActionPoints();
    return actorRound;
  }

  static createFromPrevious(previous: ActorRound): ActorRound {
    const {
      gameId,
      round,
      actorType,
      actorId,
      actorName,
      size,
      movement,
      raceName,
      level,
      factionId,
      initiative,
      hp,
      fatigue,
      penalty,
      defense,
      attacks,
      effects,
      traits,
      imageUrl,
      owner,
    } = previous;
    const actorRound = new ActorRound(
      randomUUID(),
      gameId,
      round + 1,
      actorType,
      actorId,
      actorName,
      size,
      raceName,
      level,
      factionId,
      movement,
      new ActorRoundInitiative(initiative.base, initiative.penalty, undefined, undefined),
      BASE_ACTION_POINTS,
      hp,
      // Workspace spec 077, decision D7: the rest rounds go on, the exertion is counted again in each round.
      new ActorRoundFatigue(fatigue.endurance, fatigue.fatigue, fatigue.accumulator, fatigue.restRounds ?? 0, false),
      new ActorRoundPenalty([...penalty.modifiers]),
      ActorRound.resetShieldBlocks(defense),
      attacks,
      [],
      [],
      effects,
      previous.alertsForNextRound(),
      ActorRoundDefenseMode.none(),
      [],
      [],
      traits,
      imageUrl,
      owner,
      new Date(),
      null,
    );
    actorRound.injuries = previous.injuries.map(injury => ActorRound.copyInjury(injury));
    actorRound.poisonExposures = previous.poisonExposures.map(exposure => structuredClone(exposure));
    actorRound.characterId = previous.characterId;
    actorRound.npcId = previous.npcId;
    actorRound.items = previous.items.map(item => ActorRoundItems.copy(item));
    actorRound.resistances = previous.resistances.map(resistance => ({ ...resistance }));
    actorRound.fightingStyles = previous.fightingStyles.map(style => ActorRound.copyStyle(style));
    // The style is kept until the player changes it; the optional abilities are declared each round.
    actorRound.activeStyle = previous.activeStyle ? { ...ActorRound.copyActiveStyle(previous.activeStyle), options: [] } : null;
    actorRound.itemsConsumed = previous.itemsConsumed.map(each => ({ ...each }));
    actorRound.temporaryModifiers = previous.temporaryModifiers.map(each => ({ ...each }));
    actorRound.frightLevel = previous.frightLevel;
    actorRound.criticalSize = previous.criticalSize;
    actorRound.reduceCriticalSeverity = previous.reduceCriticalSeverity;
    actorRound.stunImmune = previous.stunImmune;
    actorRound.armorEncumbrance = previous.armorEncumbrance;
    // Workspace spec 077, decision A2.1: a held action goes on held in the next round, and so does its focus.
    actorRound.heldActions = previous.heldActions.map(each => ({ ...each }));
    actorRound.height = previous.height;
    // Workspace spec 079: the lost limbs and the round of the death go on
    actorRound.lostLimbs = previous.lostLimbs.map(limb => ({ ...limb }));
    actorRound.deathRound = previous.deathRound;
    // Workspace spec 079, C3-C4: the held breath and the protection from the environment go on
    actorRound.breath = copyBreath(previous.breath);
    actorRound.protectedFromEnvironment = previous.protectedFromEnvironment;
    actorRound.refreshActionPoints();
    actorRound.applyItemConditions();
    actorRound.calculateCurrentBo();
    actorRound.applyPenalties();
    actorRound.apply(new ActorRoundCreatedEvent(actorRound));
    return actorRound;
  }

  /**
   * Round 1 of a character (spec 013, §3): its injuries not healed (same uuid), its unresolved conditions as effects
   * and what it brought into the game.
   */
  initFromCharacter(
    characterId: string,
    injuries: Injury[],
    conditionEffects: ActorRoundEffect[],
    snapshot: ActorRoundSnapshot,
    temporaryModifiers: TemporaryModifier[] = [],
  ): void {
    this.characterId = characterId;
    // Workspace spec 068, §2: limits, reopenings and tourniquets come with the injuries; a tourniquet counts its
    // rounds again from this game, and no treatment is in progress out of combat.
    this.injuries = injuries.map(injury => {
      const copy = ActorRound.copyInjury(injury);
      if (copy.tourniquet) copy.tourniquet = { ...copy.tourniquet, tightSince: this.round, loosenedAt: null };
      copy.treatmentInProgress = null;
      return copy;
    });
    // Decision 19: the lasting modifiers of the character that strategic did not expire
    this.temporaryModifiers = temporaryModifiers.map(modifier => ({ ...modifier }));
    conditionEffects.forEach(effect => this.addEffect(effect, undefined));
    this.snapshot = snapshot;
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /**
   * Actor rounds stored before spec 013 (and not migrated): `unconcious` is `unconscious`, and the bleeding effects and
   * critical penalties are injuries of unknown type (with the id of the effect or modifier, so it is stable).
   */
  private normalizeLegacy(): void {
    const legacyStatus = 'unconcious';
    this.effects = (this.effects ?? []).map(effect => (effect.status === legacyStatus ? { ...effect, status: UNCONSCIOUS } : effect));
    const createdAt = this.createdAt ? new Date(this.createdAt) : new Date();
    const source: InjurySource = { kind: 'manual', tacticalGameId: this.gameId, round: this.round };
    this.effects
      .filter(effect => effect.status === BLEEDING)
      .forEach(effect =>
        this.injuries.push(buildInjury({ id: effect.id, type: 'unknown', penalty: 0, bleeding: effect.value ?? 0, source, createdAt })),
      );
    this.effects = this.effects.filter(effect => effect.status !== BLEEDING);
    this.penalty.modifiers
      .filter(modifier => modifier.source === 'critical')
      .forEach(modifier =>
        this.injuries.push(buildInjury({ id: modifier.id, type: 'unknown', penalty: modifier.value, source, createdAt })),
      );
    this.penalty.modifiers = this.penalty.modifiers.filter(modifier => modifier.source !== 'critical');
  }

  /**
   * The stored ledger. Actor rounds stored before the ledger existed get one rebuilt from their phase log: the AP of
   * each ended phase, without the action it went to.
   */
  private static readLedger(props: ActorRoundProps): ApLedgerEntry[] {
    if (props.apLedger && props.apLedger.length > 0) {
      return props.apLedger;
    }
    return (props.phaseLog ?? [])
      .filter(entry => entry.spentAp > 0)
      .map(entry => new ApLedgerEntry(entry.phase, undefined, entry.spentAp, 'spent'));
  }

  private static resetShieldBlocks(defense: ActorRoundDefense): ActorRoundDefense {
    if (!defense.shield) {
      return defense;
    }
    const shield = new ActorRoundShield(defense.shield.db, defense.shield.blockCount, 0);
    return new ActorRoundDefense(
      defense.bd,
      defense.at,
      defense.headAt,
      defense.bodyAt,
      defense.armsAt,
      defense.legsAt,
      shield,
      defense.protect,
    );
  }

  /**
   * Applies the hits and the effects of an attack (or of the game master). `application` stamps the effects with the
   * round, phase and AP spent, which decide whether the upkeep of this round shortens them; without it they lose a
   * round in every upkeep. `hpChanges` say where the hits come from (spec 013, §1.1): the hits they do not account for
   * are logged as a game master adjustment.
   */
  applyAttackResults(
    dmg: number | undefined,
    effects: ActorRoundEffect[] | undefined,
    location: AttackLocation | undefined,
    application?: EffectApplication,
    injuries: Injury[] = [],
    hpChanges: HpChange[] = [],
    /** The attack of a fumble, whose item takes its breakage roll (spec 019, decision 6). */
    fumbleAttackName?: string,
  ) {
    this.fumbleAttackName = fumbleAttackName;
    if (dmg) {
      this.hp.current -= dmg;
      this.logDamage(dmg, hpChanges, application?.phase);
    }
    const pain = -hpChanges.filter(change => PAINFUL_HITS.includes(change.kind)).reduce((sum, change) => sum + change.amount, 0);
    injuries.forEach(injury => this.addInjury(injury));
    if (effects) {
      effects.forEach(effect => {
        if (application) {
          effect.appliedRound = this.round;
          effect.appliedPhase = application.phase;
          effect.spentApBefore = application.spentAp;
        }
        this.addEffect(effect, location);
      });
    }
    this.checkHitsState();
    this.addPainIntolerantAlert(pain);
    this.applyPenalties();
    this.refreshActionPoints();
  }

  // --- Remaining combat talents and flaws (workspace spec 119) ---

  /** Passive: the actor starts the combat passive. `selfDiscipline` is its SD bonus (0 for an NPC). */
  startPassive(selfDiscipline: number): void {
    if (this.traitTier(PASSIVE_TRAIT) === 0) return;
    const data = { checkBonus: PASSIVE_SD_MULTIPLIER * selfDiscipline };
    this.addEffect(
      new ActorRoundEffect(
        randomUUID(),
        PASSIVE_FLAW,
        PASSIVE_PENALTY,
        undefined,
        this.round,
        0,
        0,
        undefined,
        undefined,
        undefined,
        undefined,
        data,
      ),
      undefined,
    );
    this.applyPenalties();
  }

  private applyPassivePenalty(): void {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== PASSIVE_FLAW);
    const passive = this.activeEffects().find(effect => effect.status === PASSIVE_FLAW);
    if (passive) this.penalty.addModifier(PASSIVE_FLAW, passive.value ?? PASSIVE_PENALTY);
  }

  /** One pending check at a time; an actor out of the fight makes none. */
  private addPassiveCheck(): void {
    const passive = this.activeEffects().find(effect => effect.status === PASSIVE_FLAW);
    const pending = this.alerts.some(alert => alert.type === 'passive-check' && alert.status === 'pending');
    if (!passive || pending || this.isIncapacitated()) return;
    const hurt = this.injuries.length > 0 || this.hp.current < this.hp.max;
    const bonus = Number(passive.data?.checkBonus ?? 0);
    this.alerts.push(ActorRoundAlert.buildPassiveCheck(bonus, hurt ? PASSIVE_INJURED_BONUS : 0));
  }

  /** Iron Grip I: the fumble of the attack would drop the weapon; the maneuver counts its OB and the penalties. */
  addIronGripAlert(attackName: string): void {
    const ob = this.attacks.find(attack => attack.attackName === attackName)?.baseBo ?? 0;
    this.alerts.push(ActorRoundAlert.buildIronGrip(attackName, ob + IRON_GRIP_MANEUVER + this.getPenaltySum()));
  }

  /** Power Burn: the hits lost with the power points spent in a cast. */
  burnPower(powerPoints: number, phase?: number, actionId?: string): boolean {
    if (powerPoints <= 0 || this.traitTier(POWER_BURN) === 0) return false;
    this.applyAttackResults(
      powerPoints,
      undefined,
      undefined,
      undefined,
      [],
      [{ kind: 'power-burn', amount: -powerPoints, phase, actionId }],
    );
    return true;
  }

  private addPainIntolerantAlert(damage: number): void {
    if (damage <= 0 || this.traitTier(PAIN_INTOLERANT) === 0 || this.isDead() || this.hasEffect(UNCONSCIOUS)) return;
    this.alerts.push(ActorRoundAlert.buildPainIntolerant(this.level ?? 0, damage));
  }

  /** A failed RR of Pain Intolerant: unconscious 1 round per 10 points of failure. Answers the rounds. */
  failPainResistance(failure: number): number {
    const rounds = Math.ceil(failure / PAIN_FAILURE_PER_ROUND);
    if (rounds <= 0) return 0;
    const source: InjurySource = { kind: 'critical', tacticalGameId: this.gameId, round: this.round };
    this.addEffect(
      new ActorRoundEffect(randomUUID(), UNCONSCIOUS, undefined, rounds, undefined, undefined, undefined, undefined, source),
      undefined,
    );
    this.applyPenalties();
    this.refreshActionPoints();
    return rounds;
  }

  /**
   * The Iron Grip maneuver or the Passive check: over 100 it passes. `bonus` replaces the one of the alert; without a
   * roll the game master gives the outcome, or dismisses the alert.
   */
  private resolveTalentCheck(
    alert: ActorRoundAlert,
    outcome: AlertOutcome | undefined,
    phase: number | undefined,
    check: { roll?: number; bonus?: number },
  ): void {
    const bonus = check.bonus ?? (alert.getModifierValue('bonus') ?? 0) + (alert.getModifierValue('injured') ?? 0);
    const total = check.roll === undefined ? undefined : check.roll + bonus;
    const given = outcome === 'passed' || outcome === 'failed' ? outcome : 'dismissed';
    const decided = total === undefined ? given : total > TALENT_CHECK_PIVOT ? 'passed' : 'failed';
    this.closeAlert(alert, phase, { outcome: decided, roll: check.roll ?? null, total: total ?? null });
    if (alert.type === 'iron-grip' && decided === 'failed') {
      this.addEffect(new ActorRoundEffect(randomUUID(), DISARMED, undefined, undefined), undefined);
    }
    if (alert.type === 'passive-check' && decided === 'passed') {
      this.effects = this.effects.filter(effect => effect.status !== PASSIVE_FLAW);
    }
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /**
   * Dead beyond the death threshold, unconscious at 0 or fewer hits. In frenzy (workspace spec 040, decision 14) the
   * actor fights on below 0 hits: it falls unconscious at the threshold, the frenzy ends, and beyond it it is dying in
   * frenzy instead of dead. A frenzy-dying actor does not die from its hits, only from a failed physical RR.
   */
  private checkHitsState(): void {
    if (this.hasEffect(FRENZY)) {
      if (!this.isAtDeathThreshold()) {
        return;
      }
      if (this.isBeyondDeathThreshold()) {
        this.addEffect(new ActorRoundEffect(randomUUID(), FRENZY_DYING, undefined, undefined), undefined);
      }
      this.addEffect(new ActorRoundEffect(randomUUID(), UNCONSCIOUS, undefined, undefined), undefined);
      return;
    }
    if (this.hasEffect(FRENZY_DYING)) {
      this.endFrenzyDyingWhenHealed();
      return;
    }
    if (this.isBeyondDeathThreshold()) {
      this.addEffect(new ActorRoundEffect(randomUUID(), DEAD, undefined, undefined), undefined);
    } else if (this.hp.current < 1) {
      this.addEffect(new ActorRoundEffect(randomUUID(), UNCONSCIOUS, undefined, undefined), undefined);
    }
  }

  /**
   * Game master hits adjustment (`PATCH hp`): `dmg` hits taken (negative heals). The hits never go over the maximum,
   * and an actor brought over 0 hits wakes from the unconsciousness its hits caused (spec 013, §9.7).
   */
  adjustHp(dmg: number, phase?: number): void {
    if (dmg > 0) {
      this.applyAttackResults(dmg, undefined, undefined, undefined, [], [{ kind: 'manual', amount: -dmg, phase }]);
      return;
    }
    this.heal(-dmg, { kind: 'manual', phase });
  }

  /**
   * Heals `hits`, up to the maximum, logged with `origin` (the hits the maximum let in). Over 0 hits, the
   * unconsciousness caused by the hits ends.
   */
  heal(hits: number, origin: Omit<HpChange, 'amount'> = { kind: 'manual' }): void {
    if (hits > 0) {
      const before = this.hp.current;
      this.hp.current = Math.min(this.hp.max, this.hp.current + hits);
      this.logHp({ ...origin, amount: this.hp.current - before });
    }
    this.endFrenzyDyingWhenHealed();
    if (this.hp.current > 0) {
      this.effects = this.effects.filter(effect => effect.status !== UNCONSCIOUS || ActorRound.isFromCritical(effect));
    }
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /**
   * A dose of a herb in combat (workspace spec 062): `hits` healed up to the maximum (logged as a treatment) and
   * `stunRounds` rounds of stun removed, the most severe stun first (999: every stun). Returns what it did.
   */
  useHerb(effects: { hits: number; stunRounds: number }, phase?: number): { healed: number; stunRoundsRemoved: number } {
    const before = this.hp.current;
    if (effects.hits > 0) this.heal(effects.hits, { kind: 'treatment', phase });
    const stunRoundsRemoved = this.relieveStun(effects.stunRounds);
    if (stunRoundsRemoved > 0) {
      this.applyPenalties();
      this.refreshActionPoints();
    }
    return { healed: this.hp.current - before, stunRoundsRemoved };
  }

  /** Removes rounds of stun, from the most severe stun on; a stun without rounds left ends. */
  private relieveStun(rounds: number): number {
    if (!(rounds > 0)) return 0;
    const stuns = this.effects.filter(effect => effect.status === 'stunned').sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
    if (rounds >= ALL_STUN_ROUNDS) {
      const removed = stuns.reduce((sum, stun) => sum + (stun.rounds ?? 1), 0);
      this.effects = this.effects.filter(effect => effect.status !== 'stunned');
      return removed;
    }
    let left = rounds;
    let removed = 0;
    for (const stun of stuns) {
      if (left <= 0) break;
      const current = stun.rounds ?? 1;
      const taken = Math.min(current, left);
      stun.rounds = current - taken;
      left -= taken;
      removed += taken;
    }
    this.effects = this.effects.filter(effect => effect.status !== 'stunned' || (effect.rounds ?? 1) > 0);
    return removed;
  }

  /** Logs `dmg` hits taken by their origins; what they do not account for is a game master adjustment. */
  private logDamage(dmg: number, changes: HpChange[], phase: number | undefined): void {
    const recorded = changes.filter(change => change.amount !== 0);
    const rest = -dmg - recorded.reduce((sum, change) => sum + change.amount, 0);
    if (rest !== 0) {
      recorded.push({ kind: 'manual', amount: rest });
    }
    recorded.forEach(change => this.logHp({ ...change, phase: change.phase ?? phase }));
  }

  /** Adds a change of the hits to the log of the round (spec 013, §1.1); a change of 0 hits is not logged. */
  private logHp(change: HpChange): void {
    if (!change.amount) {
      return;
    }
    const defined = Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined && value !== null)) as HpChange;
    this.hpLog.push({ ...defined, id: randomUUID(), round: this.round, at: new Date().toISOString() });
  }

  /**
   * An unconsciousness of a critical or a fumble does not end with the hits. The one of the hits, and the one brought
   * from a strategic condition (which also ends when the hits are over 0), do.
   */
  private static isFromCritical(effect: ActorRoundEffect): boolean {
    const kind = effect.source?.kind;
    return kind === 'critical' || kind === 'fumble' || kind === 'poison' || kind === 'hazard';
  }

  /** A copy of an injury that shares nothing with it (the poison block changes every round). */
  private static copyInjury(injury: Injury): Injury {
    const copy: Injury = { ...injury, treatments: [...(injury.treatments ?? [])] };
    if (injury.poison) copy.poison = structuredClone(injury.poison);
    if (injury.limits) copy.limits = { ...injury.limits };
    if (injury.tourniquet) copy.tourniquet = { ...injury.tourniquet };
    if (injury.treatmentInProgress) copy.treatmentInProgress = structuredClone(injury.treatmentInProgress);
    if (injury.flags) copy.flags = [...injury.flags];
    return copy;
  }

  // --- Injuries (spec 013, §3) ---

  addInjury(injury: Injury): void {
    if (this.injuries.some(existing => existing.id === injury.id)) {
      return;
    }
    this.injuries.push(injury);
    // Workspace spec 079, C1: a critical result flagged `limb-loss` asks the game master to confirm the loss
    if (injury.flags?.includes('limb-loss') && injury.source?.kind !== 'manual') {
      this.alerts.push(ActorRoundAlert.buildLimbLoss(injury.id, 'critical', injury.location, injury.side));
    }
  }

  findInjury(injuryId: string): Injury {
    const injury = this.injuries.find(each => each.id === injuryId);
    if (!injury) {
      throw new NotFoundError('Injury', injuryId, 'err-injury-not-found');
    }
    return injury;
  }

  /** Game master change of an injury. The severity follows the penalty and bleeding unless it is given. */
  updateInjury(injuryId: string, patch: InjuryPatch): Injury {
    const injury = this.findInjury(injuryId);
    const changed: InjuryPatch = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    if (changed.penalty !== undefined) {
      changed.penalty = Math.min(0, changed.penalty);
    }
    if (changed.bleeding !== undefined) {
      changed.bleeding = Math.max(0, changed.bleeding);
    }
    Object.assign(injury, changed);
    if (patch.severity === undefined && (patch.penalty !== undefined || patch.bleeding !== undefined)) {
      injury.severity = deriveInjurySeverity(Math.min(injury.penalty, injury.initialPenalty), injury.bleeding);
    }
    if (patch.status === 'healed' && !injury.healedAt) {
      injury.healedAt = new Date().toISOString();
    }
    injury.updatedAt = new Date().toISOString();
    this.applyPenalties();
    return injury;
  }

  deleteInjury(injuryId: string): void {
    this.findInjury(injuryId);
    this.injuries = this.injuries.filter(injury => injury.id !== injuryId);
    this.applyPenalties();
  }

  // --- Poisons (workspace spec 042) ---

  /** A poison reaches the actor (decision 9): it waits for its RR. */
  exposeToPoison(poison: PoisonData, source?: InjurySource): PoisonExposure {
    const exposure: PoisonExposure = {
      id: randomUUID(),
      poison: structuredClone(poison),
      source: source ?? { kind: 'manual', tacticalGameId: this.gameId, round: this.round },
      createdAt: new Date().toISOString(),
    };
    this.poisonExposures.push(exposure);
    return exposure;
  }

  findPoisonExposure(exposureId: string): PoisonExposure {
    const exposure = this.poisonExposures.find(each => each.id === exposureId);
    if (!exposure) {
      throw new NotFoundError('Poison exposure', exposureId, 'err-poison-exposure-not-found');
    }
    return exposure;
  }

  /** The game master drops an exposure without an RR. */
  dismissPoisonExposure(exposureId: string): void {
    this.findPoisonExposure(exposureId);
    this.poisonExposures = this.poisonExposures.filter(each => each.id !== exposureId);
  }

  /**
   * The RR of an exposure (decisions 4-7): resisted, the exposure just goes. Failed, it becomes a `poison-disease`
   * injury with its stages up to the severity reached and the poison's immediate hits; the stages that start at once
   * start now. Irritants have no general effects: the game master applies theirs by hand.
   */
  resolvePoisonExposure(
    exposureId: string,
    rr: PoisonRrResult,
    rows: PoisonSeverityRow[],
    random: Random = Math.random,
    phase?: number,
  ): Injury | undefined {
    const exposure = this.findPoisonExposure(exposureId);
    this.poisonExposures = this.poisonExposures.filter(each => each.id !== exposureId);
    if (rr.resisted || !rr.severity || exposure.poison.category === 'irritant') {
      return undefined;
    }
    const { poison } = exposure;
    const severity = PoisonStages.severityOf(rr.severity, poison);
    const now = new Date();
    const injury = buildInjury({
      id: randomUUID(),
      type: 'poison-disease',
      penalty: 0,
      source: exposure.source,
      severity: PoisonStages.injurySeverity(severity),
      description: poison.name,
      createdAt: now,
    });
    injury.poison = PoisonStages.poisoning(
      poison,
      { roll: rr.roll, bonus: rr.bonus, total: rr.total, failure: rr.failure },
      severity,
      rows,
      exposure.createdAt,
      random,
    );
    this.addInjury(injury);
    const hits = poison.immediateHits ? PoisonStages.rollHits(poison.immediateHits, random) : 0;
    if (hits > 0) {
      this.takePoisonHits(hits, injury.id, phase);
    }
    this.stepPoisoning(injury, 0, phase);
    this.applyPenalties();
    this.refreshActionPoints();
    return injury;
  }

  /**
   * An antidote for a poisoning (decision 10): it neutralizes the poison when it fits, and the conditions the poisoning
   * put end. Whether it worked or not, it is kept in the poison block.
   */
  giveAntidote(injuryId: string, antidote: AntidoteData): { injury: Injury; neutralized: boolean } {
    const injury = this.findInjury(injuryId);
    const poison = injury.poison;
    if (!poison) {
      throw new ValidationError('The injury is not a poisoning', 'err-injury-not-poisoned');
    }
    const neutralized = PoisonStages.neutralizes(antidote, poison);
    const now = new Date().toISOString();
    poison.antidotes = [
      ...(poison.antidotes ?? []),
      {
        at: now,
        source: antidote.source,
        name: antidote.name,
        ...(antidote.itemTypeId ? { itemTypeId: antidote.itemTypeId } : {}),
        ...(antidote.level !== undefined && antidote.level !== null ? { level: antidote.level } : {}),
        neutralized,
      },
    ];
    if (neutralized) {
      PoisonStages.neutralize(poison);
      this.effects = this.effects.filter(effect => !(effect.source?.kind === 'poison' && effect.source.injuryId === injury.id));
      this.syncPoisonInjury(injury);
      this.applyPenalties();
      this.refreshActionPoints();
    }
    injury.updatedAt = now;
    return { injury, neutralized };
  }

  /** The poisonings in progress advance one round (§8.3 Upkeep). */
  private advancePoisonings(phase: number): void {
    this.injuries
      .filter(injury => injury.poison && !injury.poison.finished)
      .forEach(injury => this.stepPoisoning(injury, injury.poison!.elapsedRounds + 1, phase));
  }

  private stepPoisoning(injury: Injury, elapsed: number, phase: number | undefined): void {
    const poison = injury.poison as InjuryPoison;
    const step = PoisonStages.step(poison, elapsed, this.hasEffect(UNCONSCIOUS) || this.isDead());
    step.conditions.forEach(({ condition, rounds }) =>
      this.addEffect(this.poisonConditionEffect(condition, rounds, injury, phase), undefined),
    );
    if (step.hits > 0 && !this.isDead()) {
      this.takePoisonHits(step.hits, injury.id, phase);
    }
    this.syncPoisonInjury(injury);
    if (step.started.length > 0 || step.ended.length > 0 || step.conditions.length > 0 || step.hits > 0 || poison.finished) {
      injury.updatedAt = new Date().toISOString();
    }
  }

  /**
   * The injury follows its poisoning: the penalty of the stages in progress. Once it is over (decision 12), the stages
   * already were its course: the permanent ones leave the injury permanent, and without them it is healed.
   */
  private syncPoisonInjury(injury: Injury): void {
    const poison = injury.poison as InjuryPoison;
    if (poison.finished) {
      const permanent = PoisonStages.permanentPenalty(poison);
      injury.penalty = permanent;
      if (permanent < 0) {
        injury.status = 'permanent';
        injury.permanent = { penalty: permanent };
      } else if (injury.status !== 'healed') {
        injury.status = 'healed';
        injury.healedAt = new Date().toISOString();
      }
    } else {
      injury.penalty = PoisonStages.penalty(poison);
    }
    injury.initialPenalty = Math.min(injury.initialPenalty, injury.penalty);
  }

  /** Decision 7: coma is an unconsciousness with no end. */
  private poisonConditionEffect(
    condition: PoisonCondition,
    rounds: number | undefined,
    injury: Injury,
    phase: number | undefined,
  ): ActorRoundEffect {
    const status = POISON_CONDITION_EFFECTS[condition];
    return new ActorRoundEffect(
      randomUUID(),
      status,
      undefined,
      condition === 'coma' || condition === 'dead' ? undefined : rounds,
      this.round,
      phase,
      this.totalSpent(),
      undefined,
      { kind: 'poison', tacticalGameId: this.gameId, round: this.round, injuryId: injury.id },
    );
  }

  private takePoisonHits(hits: number, injuryId: string, phase: number | undefined): void {
    this.hp.current -= hits;
    this.logHp({ kind: 'poison', amount: -hits, phase, injuryId });
    this.checkHitsState();
  }

  /**
   * A medical procedure on one of the actor's injuries, already resolved with the medical maneuver table. The
   * treatment is kept in the injury. The heat critical and hits of a cauterization are left to the caller (see
   * `addHeatCriticalAlert`). Workspace spec 068: a completed pressure reopens with exertion and stitches with a failed
   * roll, a tourniquet starts its count, and a success on the cause of a dying effect marks it `causeTreated`.
   */
  treatInjury(
    injuryId: string,
    procedure: TacticalProcedure,
    outcome: MedicalOutcome,
    treatment: Omit<InjuryTreatment, 'id' | 'procedure' | 'result' | 'healingType' | 'recoveryModifier' | 'at' | 'context'>,
    options: TreatmentApplyOptions = {},
  ): { injury: Injury; effect: TreatmentEffect; treatment: InjuryTreatment } {
    const injury = this.findInjury(injuryId);
    InjuryTreatmentRules.validate(procedure, injury, options.rules);
    const bleedingBefore = Math.max(0, injury.bleeding ?? 0);
    const effect = InjuryTreatmentRules.apply(procedure, injury, outcome, options);
    const record: InjuryTreatment = {
      ...treatment,
      id: randomUUID(),
      procedure,
      result: outcome.result,
      healingType: effect.healingType,
      recoveryModifier: effect.recoveryModifier,
      at: new Date().toISOString(),
      context: 'tactical',
      tacticalGameId: this.gameId,
    };
    if (procedure === 'cast' && options.castSupport) record.castSupport = options.castSupport;
    if (procedure === 'salve' && typeof options.salveModifier === 'number') record.salveModifier = options.salveModifier;
    injury.treatments.push(record);
    injury.updatedAt = record.at;
    if (InjuryTreatmentRules.isSuccess(outcome.result)) {
      this.afterSuccessfulTreatment(injury, procedure, bleedingBefore);
    }
    this.applyPenalties();
    return { injury, effect, treatment: record };
  }

  /** What a successful treatment leaves for the rest of the game (workspace spec 068, decisions 5 and 6). */
  private afterSuccessfulTreatment(injury: Injury, procedure: TacticalProcedure, bleedingBefore: number): void {
    if (bleedingBefore > 0 && (procedure === 'pressure' || procedure === 'stitches')) {
      injury.reopenOn = procedure === 'pressure' ? 'exertion' : 'failed-roll';
      injury.reopenBleeding = bleedingBefore;
    }
    if (procedure === 'tourniquet' && bleedingBefore > 0) {
      injury.tourniquet = { tightSince: this.round, loosenedAt: null, bleeding: bleedingBefore };
    }
    this.markCauseTreated(injury);
  }

  /** The dying effects caused by the action or critical of the injury get `causeTreated` (decision 6). */
  markCauseTreated(injury: Injury): ActorRoundEffect[] {
    const source = injury.source;
    const dying = this.effects.filter(
      effect =>
        effect.status === DYING &&
        !!effect.source &&
        ((!!source?.actionId && effect.source.actionId === source.actionId) ||
          (!!source?.criticalKey && effect.source.criticalKey === source.criticalKey)),
    );
    dying.forEach(effect => (effect.causeTreated = true));
    return dying;
  }

  // --- Treatments in combat (workspace spec 068, §2) ---

  /** The injury a treatment of the action (its first one) is in progress on. */
  treatmentOf(actionId: string): Injury | undefined {
    return this.injuries.find(injury => injury.treatmentInProgress?.actionId === actionId);
  }

  /** The Medicine roll of a `medical` action is made: the treatment is in progress on the injury. */
  startTreatment(injuryId: string, progress: TreatmentInProgress): Injury {
    const injury = this.findInjury(injuryId);
    if (injury.treatmentInProgress && injury.treatmentInProgress.actionId !== progress.actionId) {
      throw new ValidationError(`Injury ${injuryId} is already being treated`, 'err-treatment-in-progress');
    }
    injury.treatmentInProgress = { ...progress, bleeding: Math.max(0, injury.bleeding ?? 0) };
    if (progress.procedure === 'pressure' && isPressureHeldResult(progress.result) && (injury.bleeding ?? 0) > 0) {
      injury.bleedingControl = 'pressure';
    }
    injury.updatedAt = new Date().toISOString();
    return injury;
  }

  /**
   * Completes the treatment in progress of the action with the roll made when it started (decision 3): it is applied
   * as any treatment. `note` marks one completed after the combat (decision 4). Undefined when there is none.
   */
  completeTreatment(
    actionId: string,
    options: TreatmentApplyOptions & { note?: string } = {},
  ): { injury: Injury; effect: TreatmentEffect; treatment: InjuryTreatment } | undefined {
    const injury = this.treatmentOf(actionId);
    if (!injury) return undefined;
    const progress = injury.treatmentInProgress!;
    injury.treatmentInProgress = null;
    if (progress.procedure === 'pressure' && injury.bleedingControl === 'pressure') {
      injury.bleedingControl = undefined;
    }
    const outcome: MedicalOutcome = {
      result: progress.result,
      recoveryModifier: progress.recoveryModifier ?? 0,
      injuryPenalty: progress.injuryPenalty ?? 0,
    };
    const done = this.treatInjury(
      injury.id,
      progress.procedure as TacticalProcedure,
      outcome,
      {
        healer: progress.healer ?? { actorId: progress.healerActorId, name: progress.healerActorId, bonus: 0 },
        difficulty: progress.difficulty ?? 0,
        roll: progress.roll,
        total: progress.total,
        ...(options.note ? { note: options.note } : {}),
      },
      {
        ...options,
        total: options.total ?? progress.total,
        unmodifiedRoll: options.unmodifiedRoll ?? progress.unmodifiedRoll,
        castSupport: options.castSupport ?? progress.castSupport,
        salveModifier: options.salveModifier ?? progress.salveModifier,
      },
    );
    return done;
  }

  /**
   * The treatment of the action is interrupted (decision 4): pressure let go bleeds again as before (alert
   * `wound-reopened`); any other procedure loses its progress. Answers the injury, or undefined when there was none.
   */
  abortTreatment(actionId: string): Injury | undefined {
    const injury = this.treatmentOf(actionId);
    if (!injury) return undefined;
    const progress = injury.treatmentInProgress!;
    injury.treatmentInProgress = null;
    injury.updatedAt = new Date().toISOString();
    if (progress.procedure === 'pressure' && injury.bleedingControl === 'pressure') {
      injury.bleedingControl = undefined;
      if ((injury.bleeding ?? 0) > 0) {
        this.alerts.push(ActorRoundAlert.buildWoundReopened(injury.id, 'pressure-released', injury.bleeding ?? 0));
      }
    }
    return injury;
  }

  /** Injuries that reopen when the actor exerts itself (a completed pressure, decision 5). */
  exertionInjuries(): Injury[] {
    return this.injuries.filter(injury => injury.reopenOn === 'exertion' && injury.status !== 'healed');
  }

  /**
   * A treated wound opens again (decision 5): its bleeding comes back, the reopening condition and the control go, and
   * an alert `wound-reopened` says why. Answers whether it reopened.
   */
  reopenWound(injuryId: string, reason: 'exertion' | 'failed-roll'): boolean {
    const injury = this.findInjury(injuryId);
    if (!injury.reopenOn || injury.status === 'healed') return false;
    const bleeding = Math.max(injury.bleeding ?? 0, injury.reopenBleeding ?? 1);
    injury.bleeding = bleeding;
    injury.bleedingControl = undefined;
    injury.reopenOn = null;
    injury.reopenBleeding = null;
    injury.updatedAt = new Date().toISOString();
    this.alerts.push(ActorRoundAlert.buildWoundReopened(injury.id, reason, bleeding));
    return true;
  }

  /** Reopens every wound of the actor that reopens with `reason`; answers the injuries reopened. */
  reopenWounds(reason: 'exertion' | 'failed-roll'): string[] {
    const reopened = this.injuries
      .filter(injury => injury.reopenOn === reason && injury.status !== 'healed')
      .filter(injury => this.reopenWound(injury.id, reason))
      .map(injury => injury.id);
    return reopened;
  }

  /** The slowest pace the injuries of the actor allow (a splinted or cast leg, decision 10); undefined: no limit. */
  injuryPaceLimit(): Pace | undefined {
    const limits = this.injuries
      .filter(injury => isPenalizing(injury) && !!injury.limits?.pace)
      .map(injury => PACES.indexOf(injury.limits!.pace!))
      .filter(index => index >= 0);
    // Workspace spec 079, C1: a lost leg leaves the actor crawling
    if (this.lostLimbs.some(limb => limb.location === 'leg')) limits.push(PACES.indexOf(LOST_LEG_MAX_PACE));
    return limits.length > 0 ? PACES[Math.min(...limits)] : undefined;
  }

  /** Injuries that leave a limb useless (a splinted arm, decision 10). */
  unusableLimbInjuries(): Injury[] {
    return this.injuries.filter(injury => isPenalizing(injury) && !!injury.limits?.limbUnusable);
  }

  /**
   * `POST injuries/:injuryId/tourniquet/loosen` (decision 5, 0 AP): the wound bleeds what the tourniquet stopped this
   * round, and the tourniquet is tight again from the next one. Its alerts are resolved.
   */
  loosenTourniquet(injuryId: string, phase?: number): Injury {
    const injury = this.findInjury(injuryId);
    if (!injury.tourniquet) {
      throw new ValidationError(`Injury ${injuryId} has no tourniquet`, 'err-injury-no-tourniquet');
    }
    const bleeding = Math.max(0, injury.tourniquet.bleeding ?? 0);
    if (bleeding > 0) {
      this.hp.current -= bleeding;
      this.logHp({ kind: 'bleeding', amount: -bleeding, phase, injuryId });
      this.checkHitsState();
    }
    injury.tourniquet = { ...injury.tourniquet, tightSince: this.round + 1, loosenedAt: this.round };
    injury.updatedAt = new Date().toISOString();
    this.alerts
      .filter(alert => alert.type === 'tourniquet-loosen' && alert.status === 'pending' && ActorRound.alertInjury(alert) === injuryId)
      .forEach(alert => this.closeAlert(alert, phase, { outcome: 'loosened' }));
    this.applyPenalties();
    this.refreshActionPoints();
    return injury;
  }

  private static alertInjury(alert: ActorRoundAlert): string | null | undefined {
    return alert.modifiers?.find(modifier => modifier.key === 'injuryId')?.modifier;
  }

  /**
   * The tourniquets in the upkeep (decision 5): `loosenEveryRounds` rounds after it was tightened, an alert to loosen
   * it; `graceRounds` more without loosening it, the flag `limb-loss` and an alert for the game master (once each).
   */
  private checkTourniquets(rules: { loosenEveryRounds: number; graceRounds: number }): void {
    for (const injury of this.injuries.filter(each => !!each.tourniquet && each.status !== 'healed')) {
      const elapsed = this.round - injury.tourniquet!.tightSince + 1;
      const pendingLoosen = this.alerts.some(
        alert => alert.type === 'tourniquet-loosen' && alert.status === 'pending' && ActorRound.alertInjury(alert) === injury.id,
      );
      if (elapsed >= rules.loosenEveryRounds && !pendingLoosen) {
        this.alerts.push(ActorRoundAlert.buildTourniquet('tourniquet-loosen', injury.id, elapsed));
      }
      // Once: the flag stays on the injury, while the resolved alert stays in its round (workspace spec 087)
      if (elapsed >= rules.loosenEveryRounds + rules.graceRounds && !injury.flags?.includes('limb-loss')) {
        injury.flags = [...new Set([...(injury.flags ?? []), 'limb-loss' as const])];
        injury.updatedAt = new Date().toISOString();
        this.alerts.push(
          ActorRoundAlert.buildTourniquet('limb-loss', injury.id, elapsed, { location: injury.location, side: injury.side }),
        );
      }
    }
  }

  // --- Lost limbs, amputation and death (workspace spec 079, C1 and C6) ---

  /** The lost arms: useless for good (the warnings of the attacks). */
  lostArms(): LostLimb[] {
    return this.lostLimbs.filter(limb => limb.location === 'arm');
  }

  /**
   * The limb is lost for good (§13.1): an arm is useless and a leg leaves the actor crawling. The tourniquet and the
   * bleeding of the injury that cost it end. `err-limb-already-lost` when it is lost already.
   */
  loseLimb(limb: Omit<LostLimb, 'at'>, phase?: number): LostLimb {
    if (this.lostLimbs.some(each => each.location === limb.location && each.side === limb.side)) {
      throw new ValidationError(`The ${limb.side} ${limb.location} is already lost`, 'err-limb-already-lost');
    }
    const lost: LostLimb = { ...limb, at: new Date().toISOString(), tacticalGameId: limb.tacticalGameId ?? this.gameId };
    this.lostLimbs.push(lost);
    const injury = limb.injuryId ? this.injuries.find(each => each.id === limb.injuryId) : undefined;
    if (injury && injury.status !== 'healed') {
      if (injury.bleeding) {
        injury.bleeding = 0;
        injury.bleedingControl = 'cauterized';
      }
      injury.tourniquet = null;
      injury.updatedAt = new Date().toISOString();
      this.alerts
        .filter(alert => alert.type === 'tourniquet-loosen' && alert.status === 'pending' && ActorRound.alertInjury(alert) === injury.id)
        .forEach(alert => this.closeAlert(alert, phase, { outcome: 'limb-lost' }));
    }
    this.applyPenalties();
    this.refreshActionPoints();
    return lost;
  }

  /** A confirmed limb-loss alert: the limb of its injury (an arm or a leg, the side given when the injury has none). */
  private confirmLimbLoss(alert: ActorRoundAlert, side?: BodySide, phase?: number): void {
    const injuryId = alert.getModifierText('injuryId');
    const injury = injuryId ? this.injuries.find(each => each.id === injuryId) : undefined;
    const location = alert.getModifierText('location') ?? injury?.location;
    const limbSide = (alert.getModifierText('side') as BodySide | undefined) ?? injury?.side ?? side;
    if (!isLostLimbLocation(location)) {
      throw new ValidationError('Only an arm or a leg can be lost', 'err-limb-loss-location');
    }
    if (!limbSide) {
      throw new ValidationError('The side of the limb is required', 'err-limb-loss-side-required');
    }
    this.loseLimb({ location, side: limbSide, cause: 'limb-loss', ...(injuryId ? { injuryId } : {}) }, phase);
  }

  /**
   * An emergency amputation (§13.1), whatever its result: the limb is lost and the stump heals as its own injuries. A
   * failure adds the critical alert of the stump, and an absolute failure system shock (`dyingRounds` of dying).
   */
  amputate(
    limb: Omit<LostLimb, 'at' | 'cause'>,
    stump: Injury[],
    consequence: { critical?: boolean; dyingRounds?: number },
    source: InjurySource,
  ): LostLimb {
    const lost = this.loseLimb({ ...limb, cause: 'amputation' });
    stump.forEach(injury => this.addInjury(injury));
    if (consequence.critical) {
      this.alerts.push(ActorRoundAlert.buildAmputationCritical(toAttackLocation(limb.location) ?? limb.location));
    }
    if (consequence.dyingRounds) {
      this.addEffect(
        new ActorRoundEffect(randomUUID(), DYING, undefined, consequence.dyingRounds, undefined, undefined, undefined, undefined, source),
        undefined,
      );
    }
    this.applyPenalties();
    this.refreshActionPoints();
    return lost;
  }

  /** Round in which the soul of a dead actor departs (§13.2): five minutes after the death. Null while alive. */
  soulDepartureRound(): number | null {
    return this.isDead() && this.deathRound !== null ? this.deathRound + SOUL_DEPARTURE_ROUNDS : null;
  }

  /** Rounds left before the soul departs (0 once it left); null while alive or for a death of unknown round. */
  soulRoundsLeft(): number | null {
    const departure = this.soulDepartureRound();
    return departure === null ? null : Math.max(0, departure - this.round);
  }

  /**
   * Whether the body can be revived (§13.2): dead, with its soul still there and its hits no longer beyond the death
   * threshold (a revived body would die again at once). `err-revive-*` otherwise.
   */
  checkRevivable(): void {
    if (!this.isDead()) {
      throw new ValidationError('The actor is not dead', 'err-revive-not-dead');
    }
    if (this.soulRoundsLeft() === 0) {
      throw new ValidationError('The soul of the actor has departed', 'err-revive-soul-departed');
    }
    if (this.isBeyondDeathThreshold()) {
      throw new ValidationError('The hits of the actor are still beyond the death threshold', 'err-revive-beyond-death-threshold', {
        hits: this.hp.current,
        threshold: -this.deathThreshold(),
      });
    }
  }

  /** The body breathes again: dead becomes unconscious (§13.2). */
  revive(source: InjurySource): void {
    this.checkRevivable();
    this.effects = this.effects.filter(effect => effect.status !== DEAD);
    this.deathRound = null;
    this.addEffect(
      new ActorRoundEffect(randomUUID(), UNCONSCIOUS, undefined, undefined, undefined, undefined, undefined, undefined, source),
      undefined,
    );
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /** The hits of an electricity shock (a defibrillation, Table 13-2a), logged as a critical, and the state of the hits. */
  takeShockHits(hits: number, phase?: number): void {
    if (hits <= 0) return;
    this.hp.current -= hits;
    this.logHp({ kind: 'treatment', amount: -hits, phase });
    this.checkHitsState();
    this.applyPenalties();
    this.refreshActionPoints();
  }

  // --- Extreme temperatures and held breath (workspace spec 079, C3 and C4) ---

  /**
   * §15.3: every round in an extreme temperature without protection asks for its critical (several above E), as
   * `critical` alerts with origin `environment` the game master rolls. Nothing for a dead actor or one marked protected,
   * and nothing twice in the same round. Workspace spec 079, D4: Elemental Resistance or Susceptibility of the element
   * (steam is heat) moves the severity one step per 2 tiers; below A there is no critical.
   */
  addEnvironmentCriticalAlerts(temperature: ResolvedExtremeTemperature): ActorRoundAlert[] {
    if (this.protectedFromEnvironment || this.isDead()) {
      return [];
    }
    const raised = this.alerts.some(
      alert =>
        alert.type === 'critical' && alert.getModifierText('origin') === 'environment' && alert.getModifierValue('round') === this.round,
    );
    if (raised) {
      return [];
    }
    const steps = elementalSeveritySteps(this.traits, temperature.kind === 'cold' ? 'cold' : 'heat');
    const severity = steps ? adjustSeverity(temperature.severity, steps, true) : temperature.severity;
    if (!severity) {
      return [];
    }
    const alerts = expandSeverity(severity).map(severity =>
      ActorRoundAlert.buildEnvironmentCritical(temperature.criticalType, severity, temperature.kind, this.round),
    );
    this.alerts.push(...alerts);
    return alerts;
  }

  /** The game master marks the actor protected from the extreme temperature of the environment, or not. */
  setEnvironmentProtection(value: boolean): void {
    this.protectedFromEnvironment = value;
  }

  /**
   * The actor starts holding its breath in this round (§15.2). `err-breath-already-held` when it holds it already.
   */
  startBreath(breath: Omit<ActorRoundBreath, 'sinceRound' | 'failedRound'>): ActorRoundBreath {
    if (this.breath) {
      throw new ValidationError('The actor holds its breath already', 'err-breath-already-held');
    }
    if (this.isDead()) {
      throw new ValidationError('A dead actor does not breathe', 'err-breath-dead');
    }
    this.breath = { ...breath, sinceRound: this.round, failedRound: null };
    return this.breath;
  }

  /**
   * The actor breathes again (§15.2): the held breath and the suffocation end, and the pending breath checks are closed.
   * A stun of inhaled water stays until the game master removes it (the lungs are cleared). `err-breath-not-held`.
   */
  stopBreath(phase?: number): void {
    if (!this.breath) {
      throw new ValidationError('The actor does not hold its breath', 'err-breath-not-held');
    }
    this.breath = null;
    this.effects = this.effects.filter(effect => effect.status !== SUFFOCATING);
    this.alerts
      .filter(alert => alert.type === 'breath-check' && alert.status === 'pending')
      .forEach(alert => {
        alert.modifiers?.push(new ActorRoundAlertModifier('outcome', null, 'breathing'));
        this.closeAlert(alert, phase, { outcome: 'breathing' });
      });
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /** Rounds the actor has held its breath at the end of this round; null while it breathes. */
  breathHeldRounds(): number | null {
    return this.breath ? breathHeldRounds(this.breath.sinceRound, this.round) : null;
  }

  /**
   * In the upkeep (§15.2): past its limit, the actor makes an absolute Endurance maneuver every round, Easy the first
   * one and a step harder each round after; an active Adrenal Focus adds +25. One alert per round; none after a failure
   * (the actor suffocates) or when dead.
   */
  private checkBreath(): void {
    const breath = this.breath;
    const held = this.breathHeldRounds();
    if (!breath || held === null || breath.failedRound !== null || this.isDead() || held <= breath.limitRounds) {
      return;
    }
    const raised = this.alerts.some(alert => alert.type === 'breath-check' && alert.getModifierValue('round') === this.round);
    if (raised) {
      return;
    }
    const focus = this.activeEffects().some(effect => effect.status === ADRENAL_FOCUS && (effect.value ?? 0) > 0);
    this.alerts.push(
      ActorRoundAlert.buildBreathCheck({
        round: this.round,
        heldRounds: held,
        limitRounds: breath.limitRounds,
        difficulty: breathCheckDifficulty(held - breath.limitRounds - 1),
        adrenalFocus: focus ? BREATH_ADRENAL_FOCUS_BONUS : 0,
      }),
    );
  }

  /**
   * A failed breath check (§15.2): the actor takes a breath of whatever is around and suffocates (1d10 hits per round);
   * underwater it inhales water and is also stunned -50 until it clears its lungs. The later rolls are the game master's.
   */
  private failBreath(): void {
    if (!this.breath || this.breath.failedRound !== null) {
      return;
    }
    this.breath.failedRound = this.round;
    const underwater = this.breath.underwater;
    const source: InjurySource = { kind: 'manual', tacticalGameId: this.gameId, round: this.round };
    const effect = new ActorRoundEffect(
      randomUUID(),
      SUFFOCATING,
      undefined,
      undefined,
      this.round,
      undefined,
      undefined,
      undefined,
      source,
    );
    effect.data = { underwater };
    this.addEffect(effect, undefined);
    if (underwater) {
      this.addEffect(
        new ActorRoundEffect(randomUUID(), 'stunned', WATER_INHALED_STUN, undefined, this.round, undefined, undefined, undefined, source),
        undefined,
      );
    }
    this.applyPenalties();
    this.refreshActionPoints();
  }

  // --- Items consumed and temporary modifiers (workspace spec 068, decisions 7 and 19) ---

  /** One more unit of a strategic item spent in the game. */
  recordItemConsumed(itemId: string, amount = 1): void {
    const existing = this.itemsConsumed.find(each => each.itemId === itemId);
    if (existing) {
      existing.amount += amount;
    } else {
      this.itemsConsumed.push({ itemId, amount });
    }
  }

  addTemporaryModifier(modifier: TemporaryModifier): TemporaryModifier {
    this.temporaryModifiers.push({ ...modifier });
    return modifier;
  }

  removeTemporaryModifier(modifierId: string): void {
    if (!this.temporaryModifiers.some(each => each.id === modifierId)) {
      throw new NotFoundError('Temporary modifier', modifierId, 'err-temporary-modifier-not-found');
    }
    this.temporaryModifiers = this.temporaryModifiers.filter(each => each.id !== modifierId);
  }

  /** The temporary modifiers of a kind (they last until removed or until strategic expires them). */
  temporaryModifiersOf(kind: TemporaryModifierKind): TemporaryModifier[] {
    return this.temporaryModifiers.filter(each => each.kind === kind);
  }

  /** Raises the hits (current and maximum of this game), as the unusual event of a rally (decision 19). */
  raiseHits(hits: number): void {
    if (!(hits > 0)) return;
    this.hp = new ActorRoundHP(this.hp.max + hits, this.hp.current + hits, this.hp.deathThreshold);
    this.logHp({ kind: 'manual', amount: hits });
    this.applyPenalties();
  }

  /** The heat critical of a cauterization for the game master to resolve, on the location of the injury (Table 13-1c). */
  addHeatCriticalAlert(severity: string, location: AttackLocation | undefined): ActorRoundAlert {
    const alert = ActorRoundAlert.buildCritical('H', severity, `Cauterization: ${severity} Heat critical`);
    if (location) {
      alert.modifiers?.push(new ActorRoundAlertModifier('location', null, location));
    }
    this.alerts.push(alert);
    return alert;
  }

  /**
   * A dying actor stabilized (spec 013, §3): the dying effect gains the rounds of the result. Workspace spec 068,
   * decision 6: once its cause is treated, a success removes the effect. Answers the effect and whether it ended.
   */
  stabilize(effectId: string, rounds: number): ActorRoundEffect {
    const effect = this.findDying(effectId);
    if (rounds > 0 && effect.causeTreated) {
      this.effects = this.effects.filter(each => each !== effect);
      this.refreshActionPoints();
      return effect;
    }
    if (rounds > 0) {
      effect.rounds = (effect.rounds ?? 0) + rounds;
    }
    return effect;
  }

  findDying(effectId: string): ActorRoundEffect {
    const effect = this.effects.find(each => each.id === effectId);
    if (!effect) {
      throw new NotFoundError('Effect', effectId, 'err-effect-not-found');
    }
    if (effect.status !== DYING) {
      throw new ValidationError(`Effect ${effectId} is not a dying effect`, 'err-effect-not-dying');
    }
    return effect;
  }

  /** Bleeding of the actor's injuries, hits per round. */
  getBleeding(): number {
    return this.injuries.filter(isBleeding).reduce((sum, injury) => sum + (injury.bleeding ?? 0), 0);
  }

  /** At risk when the game ends (spec 013, §3): bleeding or dying, and not dead yet. */
  isAtRisk(): boolean {
    return !this.isDead() && (this.getBleeding() > 0 || this.hasEffect(DYING) || this.hasEffect(FRENZY_DYING));
  }

  /** §9.8 Hits: dead when the hits below zero exceed the Body Development bonus (`max` for older actor rounds). */
  private isBeyondDeathThreshold(): boolean {
    return this.hp.current < -this.deathThreshold();
  }

  /** Workspace spec 040: the frenzy ends when the hits below zero reach the Body Development bonus. */
  private isAtDeathThreshold(): boolean {
    return this.hp.current <= -this.deathThreshold();
  }

  private deathThreshold(): number {
    return this.hp.deathThreshold ?? this.hp.max;
  }

  /** Healed back to the death threshold, the frenzy-dying actor is no longer dying; it stays unconscious. */
  private endFrenzyDyingWhenHealed(): void {
    if (!this.isBeyondDeathThreshold() && this.effects.some(effect => effect.status === FRENZY_DYING)) {
      this.effects = this.effects.filter(effect => effect.status !== FRENZY_DYING);
      this.alerts
        .filter(alert => alert.type === 'frenzy-dying' && alert.status === 'pending')
        .forEach(alert => this.closeAlert(alert, undefined, { outcome: 'healed' }));
    }
  }

  /**
   * Physical RR of a frenzy-dying actor in the upkeep (workspace spec 040, decision 14): failed, it dies; resisted, it
   * stays dying until the next one.
   */
  resolveFrenzyDyingRr(resisted: boolean, rolled?: { roll: number; total: number }, phase?: number): void {
    if (!this.hasEffect(FRENZY_DYING)) {
      throw new UnprocessableEntityError('The actor is not dying in frenzy', 'err-frenzy-not-dying');
    }
    if (!resisted) {
      this.effects = this.effects.filter(effect => effect.status !== FRENZY_DYING);
      this.addEffect(new ActorRoundEffect(randomUUID(), DEAD, undefined, undefined), undefined);
    }
    this.alerts
      .filter(alert => alert.type === 'frenzy-dying' && alert.status === 'pending')
      .forEach(alert =>
        this.closeAlert(alert, phase, { outcome: resisted ? 'resisted' : 'failed', roll: rolled?.roll, total: rolled?.total }),
      );
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /** The actor is in frenzy: 0 when not, 1 for Frenzy and 2 for Greater Frenzy (workspace spec 040). */
  frenzyLevel(): number {
    return this.activeEffects().find(effect => effect.status === FRENZY)?.value ?? 0;
  }

  private addEffect(effect: ActorRoundEffect, location: AttackLocation | undefined): void {
    // Penalties and bleeding are injuries (spec 013, §3): those not built from a critical are game master ones.
    if (effect.status === PENALTY || effect.status === BLEEDING) {
      if (!effect.value) throw new UnprocessableEntityError(`A ${effect.status} effect requires a value`, 'err-effect-invalid-value');
      this.addInjury(
        buildInjury({
          id: effect.id,
          type: 'unknown',
          location: toBodyLocation(location),
          penalty: effect.status === PENALTY ? effect.value : 0,
          bleeding: effect.status === BLEEDING ? effect.value : 0,
          source: effect.source ?? { kind: 'manual', tacticalGameId: this.gameId, round: this.round },
        }),
      );
      return;
    }
    if (effect.status === 'breakage_roll') {
      if (effect.source?.kind === 'fumble') {
        this.addFumbleBreakageAlert(this.fumbleAttackName, effect.value);
      } else {
        this.addCriticalBreakageAlert(location, effect.value, Number(effect.data?.shieldBane ?? 0));
      }
      return;
    }
    // Workspace spec 079, decision A4: a knock-back is not an effect but an alert for the game master (§9.8 Knocked Back).
    if (effect.status === KNOCKED_BACK_DISTANCE) {
      this.addKnockedBackAlert(effect.value ?? 0, effect.source?.criticalKey);
      return;
    }
    if (this.isDead() && effect.status === DYING) {
      return;
    }
    // Workspace spec 079, C6: the round of the death, from which the soul departs
    if (effect.status === DEAD && !this.isDead()) {
      this.deathRound = this.round;
    }
    if (effect.status === FRENZY) {
      effect.value = effect.value ?? 1;
      effect.rounds = undefined;
      if (!FRENZY_LEVELS.includes(effect.value)) {
        throw new ValidationError('A frenzy effect takes the value 1 (frenzy) or 2 (greater frenzy)', 'err-effect-invalid-value');
      }
    }
    // Workspace spec 040, decision 14: falling unconscious (or dead) ends the frenzy.
    if (effect.status === UNCONSCIOUS || effect.status === DEAD) {
      this.effects = this.effects.filter(e => e.status !== FRENZY);
    }
    // Workspace spec 077, decision A2.5: unconscious, dead or paralyzed, every concentration breaks at once; stunned, it
    // takes a Mental Focus maneuver.
    if (CONCENTRATION_BREAKING_EFFECTS.includes(effect.status) && !ActorRoundEffect.isPending(effect, this.round)) {
      this.breakConcentration();
    } else if (effect.status === 'stunned' && this.concentration().length > 0) {
      this.addMentalFocusAlert('stunned');
    }
    if (effect.status === CONCENTRATING) {
      this.normalizeConcentrating(effect);
    }
    if (effect.status === GRAPPLED && this.mergeGrapple(effect)) {
      return;
    }
    if (effect.status === SURPRISED) {
      this.normalizeSurprise(effect);
    }
    ActorRound.normalizeApEffect(effect);
    ActorRound.normalizeCombatTalentEffect(effect);
    // Workspace spec 076: aiming, a critical reroll, precision and a spasm count once; the new one replaces the old.
    // A Sense Weakness (offense) and a Study Offense (defense) reroll can be held at once: each replaces its own kind.
    if (ActorRoundEffect.isReplacing(effect)) {
      const kindOf = (e: ActorRoundEffect) => (e.status === CRITICAL_REROLL ? (e.data?.kind ?? 'offense') : null);
      this.effects = this.effects.filter(e => e.status !== effect.status || kindOf(e) !== kindOf(effect));
    }
    if (ActorRoundEffect.isRoundBound(effect)) {
      effect.rounds = 1;
    }
    // Only the last one counts: it is against the last foe hit.
    if (effect.status === PRESSING_ADVANTAGE) {
      this.effects = this.effects.filter(e => e.status !== PRESSING_ADVANTAGE);
    }
    // Non-Violent (workspace spec 039): one penalty for the rest of the combat, the most severe.
    if (effect.status === NON_VIOLENT) {
      const current = this.effects.find(e => e.status === NON_VIOLENT);
      if (current) {
        current.value = Math.min(current.value ?? 0, effect.value ?? 0);
        return;
      }
    }
    // §9.8 Stun, workspace spec 079, decision A3: a creature immune to stun takes a flat -25 for 1 round instead, whatever
    // the severity and rounds of the stun; a new one replaces it and nothing stacks.
    if (effect.status === 'stunned' && this.stunImmune) {
      effect.value = STUN_IMMUNE_PENALTY;
      effect.rounds = 1;
      this.effects = this.effects.filter(e => e.status !== 'stunned');
      this.effects.push(effect);
      return;
    }
    // §9.8 Stun: stuns of the same severity add up their rounds. The merged one keeps the stamp of the first.
    if (effect.status === 'stunned') {
      const sameValue = this.effects.find(e => e.status === 'stunned' && e.value === effect.value);
      if (sameValue) {
        sameValue.rounds = (sameValue.rounds ?? 0) + (effect.rounds ?? 0);
        return;
      }
    }
    const existing = this.effects.filter(e => e.status === effect.status);
    const isUnique = ActorRoundEffect.isUnique(effect);
    if (isUnique && existing.length > 0) {
      // Spec 034: a unique effect that applies now replaces the delayed ones (unconscious by hits before the hold).
      const pending = existing.filter(e => ActorRoundEffect.isPending(e, this.round));
      if (pending.length === existing.length && !ActorRoundEffect.isPending(effect, this.round)) {
        this.effects = this.effects.filter(e => !pending.includes(e));
        this.effects.push(effect);
      }
      return;
    }
    const isStackable = ActorRoundEffect.isStackable(effect);
    if (isStackable) {
      if (existing.length > 1) {
        throw new UnprocessableEntityError(`Multiple non-unique effects found: ${effect.status}`);
      } else if (existing.length === 1) {
        existing[0].value! += effect.value!;
        return;
      }
    }
    this.effects.push(effect);
  }

  /** Workspace spec 077, decision A2.1: the kind of a `concentrating` effect (manual by default) and when it started. */
  private normalizeConcentrating(effect: ActorRoundEffect): void {
    const kind = (effect.data?.kind as ConcentrationKind | undefined) ?? 'manual';
    if (!CONCENTRATING_EFFECT_KINDS.includes(kind)) {
      throw new ValidationError(
        `A concentrating effect is of kind ${CONCENTRATING_EFFECT_KINDS.join(', ')}, not ${kind}`,
        'err-effect-invalid-value',
      );
    }
    const since = typeof effect.data?.since === 'number' ? effect.data.since : this.round;
    effect.data = { ...(effect.data ?? {}), kind, since };
    effect.rounds = undefined;
  }

  private normalizeSurprise(effect: ActorRoundEffect): void {
    const lost = effect.value ?? DEFAULT_SURPRISE_LOST_AP;
    if (lost < 1 || lost > DEFAULT_SURPRISE_LOST_AP) {
      throw new ValidationError(`A surprised actor loses 1 or 2 action points, not ${lost}`);
    }
    effect.value = lost;
  }

  /**
   * Workspace spec 076, §2.4: an OB or DB bonus needs a positive value; Battle Cry gives +10 for the whole combat and a
   * spasm a stun of -50 by default.
   */
  private static normalizeCombatTalentEffect(effect: ActorRoundEffect): void {
    if (effect.status === OB_BONUS || effect.status === DB_BONUS) {
      if (!effect.value || effect.value <= 0) {
        throw new ValidationError(`A ${effect.status} effect needs a positive value`, 'err-effect-invalid-value');
      }
    }
    if (effect.status === BATTLE_CRY) {
      effect.value = effect.value ?? BATTLE_CRY_BONUS;
      effect.rounds = undefined;
    }
    if (effect.status === SPASM) {
      effect.value = effect.value ?? SPASM_STUN;
    }
  }

  /** Checks the value of an AP effect, and sets the default one of those that have it. */
  private static normalizeApEffect(effect: ActorRoundEffect): void {
    if (effect.status === STAGGERED && (effect.value === undefined || effect.value === null)) {
      effect.value = DEFAULT_STAGGERED_LOST_AP;
    }
    if (effect.status === HOLD && (effect.value === undefined || effect.value === null)) {
      effect.value = DEFAULT_HOLD_LOST_AP;
    }
    if (effect.status === MANUAL_AP) {
      if (!effect.value || !Number.isInteger(effect.value)) {
        throw new ValidationError('A manual AP effect needs a whole value other than 0', 'err-effect-invalid-value');
      }
      return;
    }
    const range = AP_EFFECT_VALUE_RANGES[effect.status];
    if (!range) {
      return;
    }
    const value = effect.value;
    if (value === undefined || value === null || !Number.isInteger(value) || value < range[0] || value > range[1]) {
      throw new ValidationError(`The ${effect.status} effect takes a value from ${range[0]} to ${range[1]}`, 'err-effect-invalid-value');
    }
  }

  deleteEffect(effectId: string) {
    const frenzy = this.effects.some(e => e.id === effectId && e.status === FRENZY);
    this.effects = this.effects.filter(e => e.id !== effectId);
    if (frenzy) {
      this.checkHitsState();
    }
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /**
   * Workspace spec 040, decision 8: the actor enters frenzy (`level` 1) or greater frenzy (2), stamped with `application`
   * (the phase of the maneuver). Already in frenzy, the new level replaces the old one.
   */
  enterFrenzy(level: number, application?: EffectApplication): ActorRoundEffect {
    this.effects = this.effects.filter(e => e.status !== FRENZY);
    const effect = new ActorRoundEffect(randomUUID(), FRENZY, level, undefined, application ? this.round : undefined);
    if (application) {
      effect.appliedPhase = application.phase;
      effect.spentApBefore = application.spentAp;
    }
    this.addEffect(effect, undefined);
    this.applyPenalties();
    this.refreshActionPoints();
    return effect;
  }

  /** Leaves the frenzy: the hits penalty is back, and at 0 or fewer hits the actor falls unconscious. */
  leaveFrenzy(): void {
    const frenzy = this.effects.find(e => e.status === FRENZY);
    if (frenzy) {
      this.deleteEffect(frenzy.id);
    }
  }

  /** Removes the effects used up by an action, such as a `pressing-advantage` once its attack is applied. */
  consumeEffects(effectIds: string[]): void {
    if (effectIds.length === 0) {
      return;
    }
    this.effects = this.effects.filter(e => !effectIds.includes(e.id));
    this.applyPenalties();
    this.refreshActionPoints();
  }

  /** The parry takes its OB for good. What the action had reserved for it stops counting (workspace spec 083). */
  declareParry(parry: number, actionId?: string): void {
    if (actionId) {
      this.boReservations = this.boReservations.filter(each => each.actionId !== actionId || each.kind !== 'parry');
    }
    this.parries.push(parry);
    this.calculateCurrentBo();
  }

  addUsedBo(attackName: string, bo: number) {
    this.spendBo([{ attackName, bo }]);
  }

  /**
   * The OB used by the attacks of one action (workspace spec 082, ADR 0012). It leaves a margin that caps the OB of all
   * the attacks of the actor: with one attack, the best OB less the OB used; with several, the least any of them has left.
   * What the action had reserved when it rolled stops counting (workspace spec 083).
   */
  spendBo(spends: { attackName: string; bo: number }[], actionId?: string): void {
    if (actionId) {
      this.boReservations = this.boReservations.filter(each => each.actionId !== actionId || each.kind !== 'attack');
    }
    const committed: BoState = { usedBo: this.usedBo, ceiling: this.boCeiling, parries: this.parries };
    this.addSpends(committed, spends);
    this.boCeiling = committed.ceiling;
    this.calculateCurrentBo();
  }

  /**
   * Workspace spec 083, decision 1: the parries of one action count from when they are declared. Declaring them again
   * replaces them, and a parry that gives no OB reserves nothing. Returns whether the reservation changed.
   */
  reserveParryBo(actionId: string, parry: number): boolean {
    return this.reserveBo(parry > 0 ? { actionId, kind: 'parry', parry } : { actionId, kind: 'parry' }, parry > 0);
  }

  /**
   * Workspace spec 083, decision 1: the attacks of one action count from its first roll. Rolling again does not count
   * them twice. Returns whether the reservation changed.
   */
  reserveAttackBo(actionId: string, spends: { attackName: string; bo: number }[]): boolean {
    const used = spends.filter(spend => spend.bo > 0);
    return this.reserveBo({ actionId, kind: 'attack', spends: used }, used.length > 0);
  }

  private reserveBo(reservation: ActorRoundBoReservation, counts: boolean): boolean {
    const index = this.boReservations.findIndex(each => each.actionId === reservation.actionId && each.kind === reservation.kind);
    const unchanged = index < 0 ? !counts : counts && JSON.stringify(this.boReservations[index]) === JSON.stringify(reservation);
    if (unchanged) {
      return false;
    }
    if (index >= 0 && counts) {
      this.boReservations[index] = reservation;
    } else if (index >= 0) {
      this.boReservations.splice(index, 1);
    } else {
      this.boReservations.push(reservation);
    }
    this.calculateCurrentBo();
    return true;
  }

  /** Gives back what an action had reserved (workspace spec 083). Returns whether there was anything to give back. */
  releaseBoReservations(actionId: string, kind?: ActorRoundBoReservation['kind']): boolean {
    const before = this.boReservations.length;
    this.boReservations = this.boReservations.filter(each => each.actionId !== actionId || (!!kind && each.kind !== kind));
    if (this.boReservations.length === before) {
      return false;
    }
    this.calculateCurrentBo();
    return true;
  }

  /** The parries of the round, also those of actions not applied yet: what the actor has given so far. */
  committedParries(): number[] {
    return this.boState().parries;
  }

  /**
   * Activity points towards the next endurance roll (§5.5): the alert is raised from 100. Positive points are exertion,
   * so the round is no rest (workspace spec 077, decision D7).
   */
  addFatigue(fatigue: number) {
    if (fatigue > 0) {
      this.fatigue.exerted = true;
    }
    this.fatigue.accumulator += fatigue;
    if (this.fatigue.accumulator >= 100) {
      if (this.alerts.some(a => ActorRoundAlert.isFatigueEndurance(a) && a.status === 'pending')) {
        return;
      }
      const alert = ActorRoundAlert.buildEndurance();
      this.alerts.push(alert);
    } else {
      this.alerts = this.alerts.filter(a => !ActorRoundAlert.isFatigueEndurance(a) || a.status !== 'pending');
    }
  }

  /**
   * Applies an endurance roll (§5.5, Table 5-5): `fatigueChange` adds to the fatigue penalty (negative shakes it off)
   * and `hits` are taken. Fatigue beyond -50 becomes an injury penalty (§5.5 Injuries due to Fatigue): an injury of
   * unknown type with a fatigue source, the one of this game made worse if there is one. The roll uses up the activity
   * points that called for it and closes its alert with the roll (workspace spec 087).
   */
  applyEnduranceResult(
    fatigueChange: number,
    hits: number,
    alertId?: string,
    gameName?: string,
    phase?: number,
    rolled?: { roll: number; total: number },
  ): void {
    const fatigue = Math.max(0, (this.fatigue.fatigue || 0) + fatigueChange);
    const excess = Math.max(0, fatigue - MAX_FATIGUE_PENALTY);
    if (excess > 0) {
      this.addFatigueInjury(excess, gameName);
    }
    this.fatigue.fatigue = Math.min(fatigue, MAX_FATIGUE_PENALTY);
    // Workspace spec 079, decision A3: a roll asked by the total penalties does not use up the activity points.
    const resolved = this.alerts.find(alert => alert.id === alertId);
    if (!resolved || ActorRoundAlert.isFatigueEndurance(resolved)) {
      this.fatigue.accumulator = Math.max(0, (this.fatigue.accumulator || 0) - 100);
    }
    if (resolved && resolved.status === 'pending') {
      this.closeAlert(resolved, phase, {
        roll: rolled?.roll,
        total: rolled?.total,
        values: { fatigue: fatigueChange, hits: Math.max(0, hits) },
      });
    }
    if (this.fatigue.accumulator < 100) {
      this.alerts = this.alerts.filter(alert => !ActorRoundAlert.isFatigueEndurance(alert) || alert.status !== 'pending');
    }
    // applyAttackResults checks unconsciousness and death, and recomputes the penalties (the fatigue one included).
    const taken = Math.max(0, hits);
    this.applyAttackResults(taken || undefined, undefined, undefined, undefined, [], [{ kind: 'endurance', amount: -taken, phase }]);
  }

  private addFatigueInjury(excess: number, gameName: string | undefined): void {
    const existing = this.injuries.find(
      injury => injury.source.kind === 'fatigue' && injury.source.tacticalGameId === this.gameId && injury.status === 'active',
    );
    if (existing) {
      existing.penalty -= excess;
      existing.initialPenalty = Math.min(existing.initialPenalty, existing.penalty);
      existing.severity = deriveInjurySeverity(existing.penalty, existing.bleeding);
      existing.updatedAt = new Date().toISOString();
      return;
    }
    this.addInjury(
      buildInjury({
        id: randomUUID(),
        type: 'unknown',
        penalty: -excess,
        source: { kind: 'fatigue', tacticalGameId: this.gameId, tacticalGameName: gameName, round: this.round },
      }),
    );
  }

  /**
   * §8.3 Upkeep Phase: bleeding, then the effects' durations. An unconscious actor stays unconscious: it only dies
   * when bleeding takes it beyond its death threshold or a dying effect runs out.
   */
  applyUpkeep(options: UpkeepOptions = {}) {
    // Workspace spec 077, decision D7: a round without exertion is rest.
    this.recoverFatigue(!!options.slowFatigueRecovery);
    // Workspace spec 079, C3-C4: the critical of an extreme temperature and the breath held past its limit
    if (options.extremeTemperature) this.addEnvironmentCriticalAlerts(options.extremeTemperature);
    this.checkBreath();
    // Workspace spec 042: the poisonings advance one round before the bleeding.
    this.advancePoisonings(UPKEEP_PHASE);
    // Workspace spec 068, decision 5
    if (options.tourniquet) this.checkTourniquets(options.tourniquet);
    // Workspace spec 077, decisions A2.4 and A2.6
    this.addConcentrationAlerts();
    this.addPassiveCheck();
    const bleeding = this.getBleeding();
    if (this.effects.length === 0 && bleeding === 0) {
      this.applyPenalties();
      this.checkPenaltyThresholds();
      return;
    }
    this.applyStaggeredUpkeep();
    this.applySpasmUpkeep();
    this.applySuffocationUpkeep(options.random ?? Math.random);
    // Spec 013, §3: the bleeding of the injuries, logged by injury (§1.1).
    this.hp.current -= bleeding;
    this.injuries
      .filter(injury => isBleeding(injury) && (injury.bleeding ?? 0) > 0)
      .forEach(injury =>
        this.logHp({
          kind: 'bleeding',
          amount: -(injury.bleeding ?? 0),
          phase: UPKEEP_PHASE,
          injuryId: injury.id,
          actionId: injury.source?.actionId,
          attackerId: injury.source?.attackerId,
          attackerName: injury.source?.attackerName,
          criticalKey: injury.source?.criticalKey,
        }),
      );
    this.getEffectsLosingARound().forEach(e => (e.rounds! -= 1));
    if (this.effects.some(e => e.status === DYING && e.rounds !== undefined && e.rounds !== null && e.rounds <= 0)) {
      this.addEffect(new ActorRoundEffect(randomUUID(), DEAD, undefined, undefined), undefined);
    }
    this.effects = this.effects.filter(e => e.rounds === undefined || e.rounds === null || e.rounds > 0);
    this.checkHitsState();
    if (this.isDead()) {
      this.effects = this.effects.filter(e => e.status !== DYING);
    }
    // Workspace spec 040, decision 14: a physical RR in every upkeep while dying in frenzy.
    if (this.hasEffect(FRENZY_DYING) && !this.alerts.some(alert => alert.type === 'frenzy-dying' && alert.status === 'pending')) {
      this.alerts.push(ActorRoundAlert.buildFrenzyDying());
    }
    // Workspace spec 077, decision A2.5: still stunned and concentrating for the next round, a Mental Focus maneuver.
    if (this.hasEffect('stunned') && this.lastingConcentration().length > 0) {
      this.addMentalFocusAlert('stunned');
    }
    this.applyPenalties();
    this.checkPenaltyThresholds();
    this.refreshActionPoints();
  }

  /**
   * §9.8 Penalties in the upkeep (workspace spec 079, decision A3), with the total of every penalty, hits lost included:
   * from -200 the actor is dying and makes an endurance roll every round; from -300 a `death-threshold` alert asks the game
   * master to confirm the death (it is never applied by itself). One pending alert of each kind at a time.
   */
  private checkPenaltyThresholds(): void {
    if (this.isDead()) {
      return;
    }
    const total = this.getPenaltySum();
    if (total <= PENALTY_DEATH_THRESHOLD && !this.alerts.some(alert => alert.type === 'death-threshold' && alert.status === 'pending')) {
      this.alerts.push(ActorRoundAlert.buildDeathThreshold(total, this.round));
    }
    if (total <= PENALTY_DYING_THRESHOLD && !this.alerts.some(alert => ActorRoundAlert.isPendingPenaltyEndurance(alert, 'penalty-dying'))) {
      this.alerts.push(ActorRoundAlert.buildPenaltyEndurance('penalty-dying', total, this.round));
    }
  }

  /**
   * Workspace spec 079, decision A4 (§9.8 Knocked Back): a critical knocked the actor `feet` away. The alert keeps the
   * severity of that critical (read from its key, `<type>-<severity>-<roll>`), the most a hazard of the knock-back can
   * give. Without a distance nothing is raised.
   */
  addKnockedBackAlert(feet: number, criticalKey?: string): ActorRoundAlert | undefined {
    if (!feet || feet <= 0) {
      return undefined;
    }
    const alert = ActorRoundAlert.buildKnockedBack(feet, ActorRound.severityOfCriticalKey(criticalKey), criticalKey);
    this.alerts.push(alert);
    return alert;
  }

  /** A pending `knocked-back` alert of the actor (`err-alert-not-resolvable` otherwise), workspace spec 079. */
  pendingKnockedBack(alertId: string): ActorRoundAlert {
    const alert = this.alerts.find(each => each.id === alertId);
    if (!alert) {
      throw new NotFoundError('Alert', alertId);
    }
    if (alert.type !== 'knocked-back' || alert.status !== 'pending') {
      throw new ValidationError(`The ${alert.type} alert is not a pending knock-back`, 'err-alert-not-resolvable');
    }
    return alert;
  }

  /** Closes a `knocked-back` alert with the hazard the game master resolved for it (workspace spec 079). */
  resolveKnockedBack(alertId: string, hazardId: string, phase?: number): void {
    const alert = this.pendingKnockedBack(alertId);
    this.closeAlert(alert, phase, { outcome: 'hazard', values: { hazardId } });
    alert.modifiers?.push(new ActorRoundAlertModifier('hazardId', null, hazardId));
  }

  /** Severity of a critical key (`K-C-45`, `steam-B-12`); null when it is not one. */
  static severityOfCriticalKey(criticalKey: string | undefined | null): string | null {
    const parts = (criticalKey ?? '').split('-');
    const severity = parts.length >= 3 ? parts[parts.length - 2] : '';
    return /^[A-JZ]$/.test(severity) ? severity : null;
  }

  /**
   * §9.8 Penalties (workspace spec 079, decision A3): with total penalties of -100 or worse, an action with effort
   * (movement, attacks, spells, physical maneuvers) asks for an endurance roll, once per round. From -200 the roll of
   * every round covers it: it is raised here if it is not pending yet. Answers whether the alert was raised.
   */
  addPenaltyExertionAlert(): boolean {
    const total = this.getPenaltySum();
    if (this.isDead() || total > PENALTY_EXERTION_THRESHOLD) {
      return false;
    }
    const reason = total <= PENALTY_DYING_THRESHOLD ? 'penalty-dying' : 'penalty-exertion';
    const round = reason === 'penalty-exertion' ? this.round : undefined;
    if (this.alerts.some(alert => ActorRoundAlert.isPendingPenaltyEndurance(alert, reason, round))) {
      return false;
    }
    this.alerts.push(ActorRoundAlert.buildPenaltyEndurance(reason, total, this.round));
    return true;
  }

  /**
   * §5.5 Recovery (workspace spec 077, decision D7, P14 and P15): a round without exertion adds one rest round, one
   * with exertion starts them again. Every 12 rest rounds (24 at altitude, a negative altitude modifier) take one point
   * of fatigue away. After 12 rest rounds the activity points go back to 0 and the fatigue of the criticals goes
   * (decision D8). Hunger and thirst are left to the game master.
   */
  private recoverFatigue(slow: boolean): void {
    const fatigue = this.fatigue;
    if (fatigue.exerted) {
      fatigue.restRounds = 0;
      return;
    }
    fatigue.restRounds = (fatigue.restRounds ?? 0) + 1;
    const perPoint = slow ? ALTITUDE_REST_ROUNDS_PER_POINT : REST_ROUNDS_PER_POINT;
    if (fatigue.restRounds % perPoint === 0 && fatigue.fatigue > 0) {
      fatigue.fatigue -= 1;
    }
    if (fatigue.restRounds >= REST_ROUNDS_PER_POINT) {
      fatigue.accumulator = 0;
      this.alerts = this.alerts.filter(alert => !ActorRoundAlert.isFatigueEndurance(alert) || alert.status !== 'pending');
      this.effects = this.effects.filter(effect => effect.status !== FATIGUE_EFFECT);
    }
  }

  // --- Concentration (§8.1; workspace spec 077, block A2) ---

  /**
   * What the actor concentrates on (decision A2.1): a partial dodge or block, its held actions and its `concentrating`
   * effects.
   */
  concentration(): ConcentrationFocus[] {
    const foci: ConcentrationFocus[] = [];
    // Workspace spec 079, decision B3: Adrenal Defense makes a partial dodge instantaneous, and a full dodge declared
    // without the 4 AP action a concentration (instantaneous too in the doubled round of an absolute success).
    const adrenalDefense = this.adrenalDefenseLevel();
    if (this.defenseMode?.dodge === 'partial' && adrenalDefense < 1) foci.push({ kind: 'partial-dodge' });
    if (this.defenseMode?.dodge === 'full' && this.defenseMode.adrenal && adrenalDefense < ADRENAL_DEFENSE_INSTANT_FULL) {
      foci.push({ kind: 'full-dodge' });
    }
    if (this.defenseMode?.block === 'partial') foci.push({ kind: 'partial-block' });
    (this.heldActions ?? []).forEach(held => foci.push({ kind: 'held-action', actionId: held.actionId, since: held.since }));
    this.activeEffects()
      .filter(effect => effect.status === CONCENTRATING)
      .forEach(effect => {
        const data = effect.data ?? {};
        foci.push({
          kind: (data.kind as ConcentrationKind | undefined) ?? 'manual',
          effectId: effect.id,
          ...(typeof data.actionId === 'string' ? { actionId: data.actionId } : {}),
          ...(typeof data.since === 'number' ? { since: data.since } : effect.appliedRound ? { since: effect.appliedRound } : {}),
          ...(typeof data.note === 'string' ? { note: data.note } : {}),
        });
      });
    return foci;
  }

  /** Two foci at once (decision A2.4): the actor only moves at creeping pace. */
  isDoubleConcentrating(): boolean {
    return this.concentration().length >= 2;
  }

  /** The foci that go on into the next round: a partial dodge or block is declared every round. */
  private lastingConcentration(): ConcentrationFocus[] {
    return this.concentration().filter(focus => !['partial-dodge', 'partial-block', 'full-dodge'].includes(focus.kind));
  }

  /** Capacity each AP of another action takes now (decision A2.2): 2 while concentrating, else 1. */
  costMultiplier(): number {
    return this.apModifiers
      .filter(modifier => modifier.kind === 'cost-multiplier')
      .reduce((max, modifier) => Math.max(max, modifier.value), 1);
  }

  /**
   * The held actions of the actor's round (decision A2.1), kept as foci: a held action keeps the round it was first held
   * in, also as the continuation of an action held in the previous round. Returns whether they changed.
   */
  syncHeldActions(actions: ConcentrationSourceAction[]): boolean {
    // An unconscious, paralyzed or dead actor holds nothing (decision A2.5): its held actions stop being foci.
    const broken = this.effects.some(
      effect => CONCENTRATION_BREAKING_EFFECTS.includes(effect.status) && !ActorRoundEffect.isPending(effect, this.round),
    );
    const next = actions
      .filter(action => action.status === 'held' && !broken)
      .map(action => {
        const known = this.heldActions.find(held => held.actionId === action.id || held.actionId === action.continuesActionId);
        return { actionId: action.id, since: known?.since ?? this.round };
      });
    const same =
      next.length === this.heldActions.length &&
      next.every((held, index) => held.actionId === this.heldActions[index].actionId && held.since === this.heldActions[index].since);
    if (same) {
      return false;
    }
    this.heldActions = next;
    this.refreshActionPoints();
    return true;
  }

  /**
   * Every concentration of the actor breaks (decisions A2.4-A2.5): a partial dodge or block goes back to none, the
   * `concentrating` effects go and the held actions stop being foci. Returns the held actions, which the caller
   * interrupts.
   */
  breakConcentration(): string[] {
    const held = this.heldActions.map(each => each.actionId);
    this.heldActions = [];
    this.effects = this.effects.filter(effect => effect.status !== CONCENTRATING);
    // Workspace spec 079, decision B3: a full dodge of Adrenal Defense is a concentration too.
    const adrenalFull = this.defenseMode.dodge === 'full' && !!this.defenseMode.adrenal;
    const dodge = this.defenseMode.dodge === 'partial' || adrenalFull ? 'none' : this.defenseMode.dodge;
    const block = this.defenseMode.block === 'partial' ? 'none' : this.defenseMode.block;
    this.defenseMode = new ActorRoundDefenseMode(dodge, block);
    this.refreshActionPoints();
    return held;
  }

  // --- Grapple (§9.8; workspace spec 077, block A3) ---

  /**
   * Decision A3.1: the grapple percent is positive, and its grappler the attacker of the critical. A grapple of a
   * grappler the actor already has adds up to it (answers true: nothing else to add); one without a grappler is an
   * object.
   */
  private mergeGrapple(effect: ActorRoundEffect): boolean {
    const value = Math.abs(effect.value ?? 0);
    if (!value) {
      throw new ValidationError('A grappled effect requires its percent as value', 'err-effect-invalid-value');
    }
    effect.value = value;
    effect.rounds = undefined;
    effect.targetActorId = effect.targetActorId ?? effect.source?.attackerId;
    if (!effect.targetActorId) {
      effect.data = { ...(effect.data ?? {}), object: true };
      return false;
    }
    const same = this.effects.find(e => e.status === GRAPPLED && e.targetActorId === effect.targetActorId);
    if (!same) {
      return false;
    }
    same.value = (same.value ?? 0) + value;
    return true;
  }

  /** The grapples the actor is held in. */
  grapples(): ActorRoundEffect[] {
    return this.activeEffects().filter(effect => effect.status === GRAPPLED);
  }

  /** Penalty of the grapples (negative), -100 at most (decision A3.2). */
  grapplePenalty(): number {
    const total = this.grapples().reduce((sum, effect) => sum + Math.abs(effect.value ?? 0), 0);
    return -Math.min(MAX_GRAPPLE_PENALTY, total);
  }

  /** The actor holds `actorId` in a grapple. */
  isGrappledBy(actorId: string): boolean {
    return this.grapples().some(effect => effect.targetActorId === actorId);
  }

  /** Decision A3.4: a grappler stunned, out of the fight or dead lets go. Answers the grapples removed. */
  releaseGrapplesOf(grapplerId: string): ActorRoundEffect[] {
    const released = this.effects.filter(effect => effect.status === GRAPPLED && effect.targetActorId === grapplerId);
    if (released.length > 0) {
      this.effects = this.effects.filter(effect => !released.includes(effect));
      this.applyPenalties();
    }
    return released;
  }

  /**
   * Decisions A3.3 and A3.6 (P5): the result of an escape maneuver lowers the grapple, which goes at 0 or less. An
   * absolute failure of Contortions (`tightened`) tightens it instead: no more escapes from it.
   */
  escapeGrapple(effectId: string, percent: number, tightened = false): { remaining: number; released: boolean; tightened: boolean } {
    const grapple = this.findGrapple(effectId);
    if (tightened) {
      grapple.data = { ...(grapple.data ?? {}), tightened: true };
      return { remaining: grapple.value ?? 0, released: false, tightened: true };
    }
    const remaining = (grapple.value ?? 0) - Math.max(0, percent);
    if (remaining <= 0) {
      this.effects = this.effects.filter(effect => effect.id !== effectId);
    } else {
      grapple.value = remaining;
    }
    this.applyPenalties();
    return { remaining: Math.max(0, remaining), released: remaining <= 0, tightened: false };
  }

  /** A grapple of the actor (`err-grapple-not-grappled`, `err-grapple-effect-not-found`, `err-grapple-escape-blocked`). */
  findGrapple(effectId: string): ActorRoundEffect {
    const grapples = this.grapples();
    if (grapples.length === 0) {
      throw new ValidationError('The actor is not grappled', 'err-grapple-not-grappled');
    }
    const grapple = grapples.find(effect => effect.id === effectId);
    if (!grapple) {
      throw new NotFoundError('Grapple', effectId, 'err-grapple-effect-not-found');
    }
    if (grapple.data?.tightened) {
      throw new ValidationError('The grapple tightened: the actor cannot escape it alone', 'err-grapple-escape-blocked');
    }
    return grapple;
  }

  /** A Mental Focus alert, unless one of the same reason (and rounds) is still pending. */
  private addMentalFocusAlert(reason: MentalFocusReason, focus?: ConcentrationFocus, rounds?: number): void {
    const pending = this.alerts.some(
      alert =>
        alert.type === 'mental-focus' &&
        alert.status === 'pending' &&
        alert.getModifierText('reason') === reason &&
        alert.getModifierValue('rounds') === rounds,
    );
    if (!pending) {
      this.alerts.push(ActorRoundAlert.buildMentalFocus(reason, focus, rounds));
    }
  }

  /**
   * In the upkeep, for the round that starts (decisions A2.4 and A2.6): two lasting foci ask for a Mental Focus maneuver
   * every round; a focus held for 6 rounds, in its 6th round and then every 6.
   */
  private addConcentrationAlerts(): void {
    const lasting = this.lastingConcentration();
    if (lasting.length >= 2) {
      this.addMentalFocusAlert('double');
    }
    lasting
      .filter(focus => focus.since !== undefined)
      .forEach(focus => {
        const rounds = this.round + 2 - focus.since!;
        if (rounds >= MENTAL_FOCUS_EXTENDED_ROUNDS && rounds % MENTAL_FOCUS_EXTENDED_ROUNDS === 0) {
          this.addMentalFocusAlert('extended', focus, rounds);
        }
      });
  }

  /**
   * §8.3 and §9.8: the staggered effects of the round are applied by now, so they go. The AP they could not take in the
   * round (no capacity left) are lost in phase 1 of the next one: a staggered effect stamped with that round and phase
   * keeps them.
   */
  private applyStaggeredUpkeep(): void {
    this.refreshActionPoints();
    // A lasting loss that goes on in the next round takes its AP from phase 1 there anyway: its pending ones are not
    // carried twice.
    const pending = this.effects
      .filter(e => this.apPendingByEffect[e.id] && (e.status === STAGGERED || !this.outlivesUpkeep(e)))
      .reduce((sum, e) => sum + this.apPendingByEffect[e.id], 0);
    this.effects = this.effects.filter(e => e.status !== STAGGERED || this.isFromLaterRound(e));
    if (pending > 0) {
      this.effects.push(new ActorRoundEffect(randomUUID(), STAGGERED, pending, undefined, this.round + 1, 1, 0));
    }
  }

  /** Workspace spec 079, C4 (§15.2): a suffocating actor takes 1d10 hits in every upkeep. */
  private applySuffocationUpkeep(random: () => number): void {
    if (!this.hasEffect(SUFFOCATING) || this.isDead()) {
      return;
    }
    const hits = suffocationHits(random);
    this.hp.current -= hits;
    this.logHp({ kind: 'suffocation', amount: -hits, phase: UPKEEP_PHASE });
  }

  /** Workspace spec 076, §2.4: a spasm takes 1 hit in every upkeep while it lasts. */
  private applySpasmUpkeep(): void {
    if (!this.hasEffect(SPASM)) {
      return;
    }
    this.hp.current -= SPASM_HITS;
    this.logHp({ kind: 'spasm', amount: -SPASM_HITS, phase: UPKEEP_PHASE });
  }

  /** The effect is still there after this upkeep: no duration, more than one round left, or applied late. */
  private outlivesUpkeep(effect: ActorRoundEffect): boolean {
    if (effect.rounds === undefined || effect.rounds === null) {
      return true;
    }
    return effect.rounds > 1 || (!ActorRoundEffect.isRoundBound(effect) && this.isAppliedThisRoundLate(effect));
  }

  private isFromLaterRound(effect: ActorRoundEffect): boolean {
    return effect.appliedRound !== undefined && effect.appliedRound !== null && effect.appliedRound > this.round;
  }

  /**
   * Effects whose duration goes down in this upkeep (§8.3 Upkeep): every timed effect except the stuns, of which only
   * the most severe loses a round (§9.8 Stun). An effect applied in this round only loses one if the actor had spent
   * fewer than 2 AP before it; applied later in the round, it keeps its rounds until the next upkeep. Surprise states
   * always end with their round.
   */
  private getEffectsLosingARound(): ActorRoundEffect[] {
    const timed = this.activeEffects().filter(e => e.rounds !== undefined && e.rounds !== null);
    const worstStun = this.getWorstStun();
    return timed
      .filter(e => e.status !== 'stunned' || e === worstStun)
      .filter(e => ActorRoundEffect.isRoundBound(e) || !this.isAppliedThisRoundLate(e));
  }

  private isAppliedThisRoundLate(effect: ActorRoundEffect): boolean {
    if (effect.appliedRound === undefined || effect.appliedRound === null) {
      return false;
    }
    return effect.appliedRound === this.round && (effect.spentApBefore ?? 0) >= 2;
  }

  /** The active stun with the highest penalty. */
  private getWorstStun(): ActorRoundEffect | undefined {
    return this.effects
      .filter(e => e.status === 'stunned')
      .reduce<ActorRoundEffect | undefined>((worst, e) => (!worst || (e.value ?? 0) < (worst.value ?? 0) ? e : worst), undefined);
  }

  private applyPenalties() {
    this.applyInjuryPenalty();
    this.applyHpPenalty();
    this.applyStunPenalty();
    this.applyNonViolentPenalty();
    this.applyPassivePenalty();
    this.applyFatiguePenalty();
    this.applyGrapplePenalty();
    this.applyFortitude();
  }

  /**
   * §3.5 Fortitude (workspace spec 079, decision B4): while a `fortitude` effect lasts, its percent of the fatigue, hit
   * loss, injury and stun penalties is taken off as a `fortitude` source of its own (positive, rounded in favour of the
   * actor), so the breakdown shows it. The actor is still stunned for the attacks against it and for concentration.
   */
  private applyFortitude() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== FORTITUDE);
    const percent = this.fortitudePercent();
    if (percent <= 0) {
      return;
    }
    const reduced = this.penalty.modifiers
      .filter(m => (FORTITUDE_SOURCES as string[]).includes(m.source))
      .reduce((sum, m) => sum + Math.min(0, m.value), 0);
    const relief = Math.ceil((-reduced * percent) / 100);
    if (relief > 0) {
      this.penalty.addModifier(FORTITUDE, relief);
    }
  }

  /** Percent of the penalties Fortitude takes off this round: the best active `fortitude` effect, at most 100. */
  fortitudePercent(): number {
    const best = this.activeEffects()
      .filter(effect => effect.status === FORTITUDE)
      .reduce((max, effect) => Math.max(max, effect.value ?? 0), 0);
    return Math.min(100, best);
  }

  /**
   * Penalties without the relief of Fortitude (workspace spec 079, decision B4): every injury penalty applies to a
   * Fortitude maneuver even after a successful one (§3.5).
   */
  getPenaltiesWithoutFortitude(): Array<{ source: ActorRoundPenaltySource; value: number }> {
    return this.getPenaltiesBySource().filter(penalty => penalty.source !== FORTITUDE);
  }

  /** Bonus of Adrenal Focus to a Brawn, Gymnastic or Movement maneuver this round (§3.4): the best active one. */
  adrenalFocusBonus(): number {
    return this.activeEffects()
      .filter(effect => effect.status === ADRENAL_FOCUS)
      .reduce((max, effect) => Math.max(max, effect.value ?? 0), 0);
  }

  /**
   * Attack size steps of Adrenal Strength this round (§3.4): the best active bonus (+1, +2 doubled), else the -1 of an
   * absolute failure; 0 without the effect.
   */
  adrenalStrengthSteps(): number {
    const values = this.activeEffects()
      .filter(effect => effect.status === ADRENAL_STRENGTH)
      .map(effect => effect.value ?? 0);
    if (values.length === 0) return 0;
    const best = Math.max(...values);
    return best > 0 ? best : Math.min(...values);
  }

  /** Level of Adrenal Defense this round (§3.4, see `ADRENAL_DEFENSE`): the best active one, -1 when it cannot dodge. */
  adrenalDefenseLevel(): number {
    const values = this.activeEffects()
      .filter(effect => effect.status === ADRENAL_DEFENSE)
      .map(effect => effect.value ?? 0);
    if (values.length === 0) return 0;
    const best = Math.max(...values);
    return best > 0 ? best : Math.min(...values);
  }

  /** The mental block of Table 3-4 on a skill (§3.4): its penalty (-25), or 0. */
  adrenalBlockPenalty(skillId: string): number {
    return this.activeEffects()
      .filter(effect => effect.status === ADRENAL_BLOCK && effect.data?.skillId === skillId)
      .reduce((min, effect) => Math.min(min, effect.value ?? 0), 0);
  }

  /** An absolute success lifts the mental block of the skill (Table 3-4). Answers whether there was one. */
  liftAdrenalBlock(skillId: string): boolean {
    const before = this.effects.length;
    this.effects = this.effects.filter(effect => effect.status !== ADRENAL_BLOCK || effect.data?.skillId !== skillId);
    return this.effects.length !== before;
  }

  /**
   * Adds a fatigue penalty (positive `amount`) as a failed endurance roll does (§5.5), without touching the activity
   * points: beyond -50 it becomes an injury (workspace spec 079, decision B4: the absolute failure of Fortitude).
   */
  addFatiguePenalty(amount: number, gameName?: string): void {
    if (amount <= 0) {
      return;
    }
    const fatigue = (this.fatigue.fatigue || 0) + amount;
    const excess = Math.max(0, fatigue - MAX_FATIGUE_PENALTY);
    if (excess > 0) {
      this.addFatigueInjury(excess, gameName);
    }
    this.fatigue.fatigue = Math.min(fatigue, MAX_FATIGUE_PENALTY);
    this.applyPenalties();
  }

  /** Workspace spec 077, decision A3.2: the grapples add up to a penalty to every action, -100 at most. */
  private applyGrapplePenalty() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== GRAPPLED);
    const penalty = this.grapplePenalty();
    if (penalty !== 0) {
      this.penalty.addModifier(GRAPPLED, penalty);
    }
  }

  /**
   * Spec 013, §3: the penalties of the injuries that still penalize, in full (no location rule). Workspace spec 068,
   * decision 10: a cast injury counts its `maneuverPenaltyFactor` (half) of it in the game.
   */
  private applyInjuryPenalty() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== 'injury');
    const value = (this.injuries ?? [])
      .filter(isPenalizing)
      .reduce((sum, injury) => sum + Math.trunc(Math.min(0, injury.penalty || 0) * (injury.limits?.maneuverPenaltyFactor ?? 1)), 0);
    if (value !== 0) {
      this.penalty.addModifier('injury', value);
    }
  }

  /**
   * §5.5: the accumulated fatigue penalty applies to all actions. Workspace spec 077, decision D8: the temporary
   * fatigue of the criticals (`fatigue` effects) is a source of its own, outside the -50 cap.
   */
  private applyFatiguePenalty() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== 'fatigue' && m.source !== FATIGUE_CRITICAL);
    const fatigue = Math.min(this.fatigue?.fatigue || 0, MAX_FATIGUE_PENALTY);
    if (fatigue > 0) {
      this.penalty.addModifier('fatigue', -fatigue);
    }
    const critical = this.activeEffects()
      .filter(effect => effect.status === FATIGUE_EFFECT)
      .reduce((sum, effect) => sum + Math.min(0, effect.value ?? 0), 0);
    if (critical < 0) {
      this.penalty.addModifier(FATIGUE_CRITICAL, critical);
    }
  }

  /**
   * Non-Violent no longer penalizes every action (workspace spec 039): only the attacks, through its combat plugin.
   * Actor rounds stored with the old penalty drop it.
   */
  private applyNonViolentPenalty() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== NON_VIOLENT);
  }

  /** §9.8 Stun: the penalty of the most severe active stun, to every action. */
  private applyStunPenalty() {
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== 'stunned');
    // Workspace spec 076: a spasm stuns as a Stun of its value (-50).
    const spasm = this.activeEffects().find(effect => effect.status === SPASM);
    const stunPenalty = Math.min(0, this.getWorstStun()?.value ?? 0, spasm ? (spasm.value ?? SPASM_STUN) : 0);
    if (stunPenalty !== 0) {
      this.penalty.addModifier('stunned', stunPenalty);
    }
  }

  /**
   * Table 9-8b: same thresholds by hits lost (over 25 %, 50 % and 75 %), penalties of -10, -20 and -30. None in frenzy
   * (workspace spec 040, decision 12).
   */
  private applyHpPenalty() {
    if (this.hasEffect(FRENZY)) {
      this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== 'hp');
      return;
    }
    const hpPercent = this.hp.current / this.hp.max;
    let hpPenalty = 0;
    if (hpPercent < 0.25) {
      hpPenalty = -30;
    } else if (hpPercent < 0.5) {
      hpPenalty = -20;
    } else if (hpPercent < 0.75) {
      hpPenalty = -10;
    }
    this.penalty.modifiers = this.penalty.modifiers.filter(m => m.source !== 'hp');
    if (hpPenalty !== 0) {
      this.penalty.addModifier('hp', hpPenalty);
    }
  }

  /**
   * OB left to spend this round: what the attack has without the parries, less the parries, never negative. Penalties
   * are not in it; the combat plugins apply them to the roll, and they cap the parry (`getAvailableParry`).
   */
  private calculateCurrentBo() {
    const state = this.boState();
    this.attacks.forEach(attack => {
      attack.currentBo = this.boLeft(attack, state);
    });
  }

  /** What the actor has spent for good, with the reservations on top: giving one back is taking it off this list. */
  private boState(): BoState {
    const state: BoState = {
      usedBo: this.usedBo.map(used => new ActorRoundUsedBo(used.attackName, used.usedBo)),
      ceiling: this.boCeiling,
      parries: [...this.parries],
    };
    this.boReservations.forEach(reservation => {
      if (reservation.kind === 'parry') {
        state.parries.push(reservation.parry ?? 0);
      } else {
        this.addSpends(state, reservation.spends ?? []);
      }
    });
    return state;
  }

  private addSpends(state: BoState, spends: { attackName: string; bo: number }[]): void {
    const used = spends.filter(spend => spend.bo > 0);
    if (used.length === 0) {
      return;
    }
    const currentBoOf = (spend: { attackName: string }) => {
      const attack = this.attacks.find(a => a.attackName === spend.attackName);
      if (!attack) {
        throw new UnprocessableEntityError(`Attack not found: ${spend.attackName}`);
      }
      return this.boLeft(attack, state);
    };
    const current = used.map(spend => currentBoOf(spend) - spend.bo);
    if (!ActorRound.isLegacyBoState(state)) {
      const best = Math.max(...this.usableAttacks().map(attack => this.boLeft(attack, state)), ...used.map(currentBoOf));
      const margin = Math.max(0, used.length === 1 ? best - used[0].bo : Math.min(...current));
      const ceiling = margin + ActorRound.parriesSum(state);
      state.ceiling = state.ceiling === null ? ceiling : Math.min(state.ceiling, ceiling);
    }
    used.forEach(spend => {
      const index = state.usedBo.findIndex(u => u.attackName === spend.attackName);
      if (index >= 0) {
        state.usedBo[index] = new ActorRoundUsedBo(spend.attackName, state.usedBo[index].usedBo + spend.bo);
      } else {
        state.usedBo.push(new ActorRoundUsedBo(spend.attackName, spend.bo));
      }
    });
  }

  private boLeft(attack: ActorRoundAttack, state: BoState): number {
    const left = this.boWithoutParries(attack, state) - ActorRound.parriesSum(state);
    return ActorRound.isLegacyBoState(state) ? left : Math.max(0, left);
  }

  /**
   * Workspace spec 082, decision 4: the base OB less what the attack itself used, capped by the margin of the round.
   * A round started before the spec (OB used, no ceiling) takes all the OB used from every attack until it ends.
   */
  private boWithoutParries(attack: ActorRoundAttack, state: BoState): number {
    // Spec 019: the base OB counts the breakage the item brought; the one of the game is applied here.
    const base = attack.baseBo + (attack.breakagePenalty || 0);
    if (ActorRound.isLegacyBoState(state)) {
      return state.usedBo.reduce((left, used) => left - used.usedBo, base);
    }
    const own = state.usedBo.find(used => used.attackName === attack.attackName)?.usedBo ?? 0;
    return Math.min(base - own, state.ceiling ?? Infinity);
  }

  private static isLegacyBoState(state: BoState): boolean {
    return state.ceiling === null && state.usedBo.length > 0;
  }

  private static parriesSum(state: BoState): number {
    return state.parries.reduce((sum, parry) => sum + parry, 0);
  }

  /** The attacks the actor can still use: not broken and, disarmed, only the ones of its body (workspace spec 082). */
  private usableAttacks(): ActorRoundAttack[] {
    return this.attacks.filter(attack => !attack.broken && (!this.isDisarmed() || isBodyAttack(attack)));
  }

  /** The attacks the actor can parry with (workspace spec 082, decision 9): the melee ones it can still use. */
  parryAttacks(): ActorRoundAttack[] {
    return this.usableAttacks().filter(attack => attack.type === 'melee');
  }

  /** Sum of the penalties (negative). */
  getPenaltySum(): number {
    return this.penalty.modifiers.reduce((sum, m) => sum + m.value, 0);
  }

  /** Penalties by source, the zero ones left out. */
  getPenaltiesBySource(): Array<{ source: ActorRoundPenaltySource; value: number }> {
    const bySource = new Map<ActorRoundPenaltySource, number>();
    this.penalty.modifiers.forEach(m => bySource.set(m.source, (bySource.get(m.source) || 0) + m.value));
    return [...bySource.entries()].filter(([, value]) => value !== 0).map(([source, value]) => ({ source, value }));
  }

  /** Most it can parry with its melee attacks: the OB left, with the penalties applied. */
  getAvailableParry(): number {
    if (this.isParryForbidden()) {
      return 0;
    }
    const penalty = this.getPenaltySum();
    return this.parryAttacks()
      .map(a => a.currentBo + penalty)
      .reduce((max, value) => Math.max(max, value), 0);
  }

  /**
   * The melee attack the actor parries with, the one with the most OB left, and its penalties (spec 051): the
   * numbers `getAvailableParry` comes from. Undefined without a melee attack.
   */
  getParryBreakdown(): { attackName: string; bo: number; penalty: number; passiveMinimum?: number } | undefined {
    const best = this.parryAttacks().reduce<ActorRoundAttack | undefined>(
      (max, a) => (!max || a.currentBo > max.currentBo ? a : max),
      undefined,
    );
    if (!best) return undefined;
    const breakdown = { attackName: best.attackName, bo: best.currentBo, penalty: this.getPenaltySum() };
    return this.hasEffect(PASSIVE_FLAW) ? { ...breakdown, passiveMinimum: this.passiveMinimumParry(best) } : breakdown;
  }

  /** Half the OB a passive actor has to parry with (workspace spec 119), less what it already parried this round. */
  private passiveMinimumParry(attack: ActorRoundAttack): number {
    const parried = this.getBoIgnoringParries(attack.attackName) - attack.currentBo;
    const left = Math.ceil(attack.baseBo / 2) - parried;
    return Math.max(0, Math.min(left, this.getAvailableParry()));
  }

  /** The effect that keeps the actor from parrying (undefined if none). */
  parryForbiddenBy(): string | undefined {
    return [CANNOT_PARRY, ARM_USELESS, FRENZY].find(effect => this.hasEffect(effect));
  }

  /**
   * OB left of the attack without taking off the parries of the round (workspace spec 076, decision B1): the most a
   * reaction attack can use.
   */
  getBoIgnoringParries(attackName: string): number {
    const attack = this.attacks.find(a => a.attackName === attackName);
    if (!attack) {
      throw new UnprocessableEntityError(`Attack not found: ${attackName}`);
    }
    return this.boWithoutParries(attack, this.boState());
  }

  getCurrentBo(attackName: string): number {
    const attack = this.attacks.find(a => a.attackName === attackName);
    if (!attack) {
      throw new UnprocessableEntityError(`Attack not found: ${attackName}`);
    }
    return attack.currentBo;
  }

  isDead(): boolean {
    return this.effects.some(e => e.status === DEAD);
  }

  /** The actor has the effect, started (a delayed effect counts from its round, spec 034). */
  hasEffect(status: string): boolean {
    return this.activeEffects().some(e => e.status === status);
  }

  /** The effects that count this round: all but the delayed ones not started yet (spec 034). */
  activeEffects(): ActorRoundEffect[] {
    return (this.effects ?? []).filter(e => !ActorRoundEffect.isPending(e, this.round));
  }

  // --- Effects of the critical and fumble texts (workspace spec 034, phase 4) ---

  /** `cannot_attack`: the actor cannot declare attacks. */
  isAttackForbidden(): boolean {
    return this.hasEffect(CANNOT_ATTACK);
  }

  /** `cannot_parry`, a useless arm or frenzy (workspace spec 040, decision 13): the actor cannot parry nor protect. */
  isParryForbidden(): boolean {
    return this.hasEffect(CANNOT_PARRY) || this.hasEffect(ARM_USELESS) || this.hasEffect(FRENZY);
  }

  /** Disarmed or with a useless arm: the actor cannot attack with an item until the game master removes it. */
  isDisarmed(): boolean {
    return this.hasEffect(DISARMED) || this.hasEffect(ARM_USELESS);
  }

  /** Half movement rate. */
  hasHalfMovement(): boolean {
    return this.hasEffect(HALF_MOVEMENT);
  }

  /** Sum of the OB penalties of the `attack_penalty` effects (negative). */
  getAttackPenalty(): number {
    return this.activeEffects()
      .filter(e => e.status === ATTACK_PENALTY)
      .reduce((sum, e) => sum + Math.min(0, e.value ?? 0), 0);
  }

  /** Sum of the `initiative_penalty` effects (negative). */
  private getInitiativeEffectPenalty(): number {
    return this.activeEffects()
      .filter(e => e.status === INITIATIVE_PENALTY)
      .reduce((sum, e) => sum + Math.min(0, e.value ?? 0), 0);
  }

  /** Dead, dying, unconscious, incapacitated or paralyzed: the actor's open actions cannot go on (spec 011, §5). */
  isIncapacitated(): boolean {
    return this.isDead() || [DYING, UNCONSCIOUS, INCAPACITATED, PARALYZED].some(status => this.hasEffect(status));
  }

  /** Routed or broken: the actor flees the fight (workspace spec 100, decision 10). */
  isFled(): boolean {
    return this.hasEffect(FEAR_ROUTED) || this.hasEffect(FEAR_BROKEN);
  }

  /**
   * Workspace spec 100, decision 10: the one definition of fallen, shared by the fear alerts and the strength of the
   * sides: incapacitated (dead, dying, unconscious, incapacitated or paralyzed) or fled (routed or broken).
   */
  isFallen(): boolean {
    return this.isIncapacitated() || this.isFled();
  }

  /** The actor can carry on an action: it is not incapacitated and has some AP this round (spec 011, §5). */
  canAct(): boolean {
    return !this.isIncapacitated() && this.totalCapacity() > 0;
  }

  /**
   * §8.3 Initiative Phase: 2d10 plus the base, less 1 per -10 of the penalties to all actions, rounded toward zero
   * (-75 gives -7). A flatfooted actor does not roll initiative. The Reflexes effect adds +10, +15 or +20 (value 1-3).
   */
  declareInitiative(roll: number, strikeReflex = false): void {
    if (this.hasEffect('flatfooted')) {
      throw new ValidationError('A flatfooted actor does not roll initiative');
    }
    if (strikeReflex && ActorRoundTrait.tierOf(this.traits, STRIKE_REFLEX) === 0) {
      throw new ValidationError('The actor has not the Strike Reflex talent', 'err-strike-reflex-without-trait');
    }
    const penalty = (Math.trunc(this.getPenaltySum() / 10) || 0) + this.getInitiativeEffectPenalty();
    const strikeReflexBonus = strikeReflex ? STRIKE_REFLEX_BONUS : 0;
    const reflexesBonus = this.getReflexesInitiativeBonus();
    const styleBonus = this.getStyleInitiativeBonus();
    this.initiative.penalty = penalty;
    this.initiative.roll = roll;
    this.initiative.strikeReflex = strikeReflexBonus || undefined;
    this.initiative.reflexes = reflexesBonus || undefined;
    this.initiative.style = styleBonus || undefined;
    this.initiative.lowered = undefined;
    this.initiative.total = (this.initiative.base || 0) + penalty + strikeReflexBonus + reflexesBonus + styleBonus + roll;
  }

  /**
   * §8.3 (workspace spec 083, decision 4): the actor lowers its initiative for the rest of the round, down to its value
   * in negative. It cannot raise it again, and the next round rolls a new one.
   */
  lowerInitiative(total: number): void {
    const current = this.initiative.total;
    if (current === undefined) {
      throw new ValidationError('The actor has not declared its initiative', 'err-initiative-not-declared');
    }
    const lowest = -Math.abs(current - (this.initiative.lowered || 0));
    if (total >= current || total < lowest) {
      throw new ValidationError(`The initiative can only go down, to ${lowest} at most`, 'err-initiative-lower', { current, lowest });
    }
    this.initiative.lowered = (this.initiative.lowered || 0) + total - current;
    this.initiative.total = total;
  }

  // --- Fighting styles (workspace spec 032) ---

  /**
   * Lightning Reflexes: +5 initiative per time selected, when the round starts with suitable weapons. Raging Wind
   * (workspace spec 040, decision 16): +5 when the round starts in frenzy.
   */
  private getStyleInitiativeBonus(): number {
    const ability = activeStyleAbility(this.activeStyle, LIGHTNING_REFLEXES);
    const lightningReflexes = ability ? LIGHTNING_REFLEXES_BONUS * ability.times : 0;
    const ragingWind = this.startedInFrenzy() && activeStyleAbility(this.activeStyle, RAGING_WIND) ? RAGING_WIND_BONUS : 0;
    return lightningReflexes + ragingWind;
  }

  /** The frenzy comes from an earlier round (or was set by the game master before the round's actions). */
  private startedInFrenzy(): boolean {
    const frenzy = this.activeEffects().find(effect => effect.status === FRENZY);
    if (!frenzy) return false;
    return frenzy.appliedRound === undefined || frenzy.appliedRound === null || frenzy.appliedRound < this.round || !frenzy.appliedPhase;
  }

  /**
   * Sets the fighting style of the actor, or none, already evaluated against its equipment (only one per round). An
   * initiative already rolled is corrected with the new style bonus.
   */
  setActiveStyle(style: ActorRoundActiveStyle | null): void {
    if (style && !this.fightingStyles.some(each => each.skillId === style.skillId && each.styleId === style.styleId)) {
      throw new ValidationError(`The actor has no ranks in the fighting style ${style.styleId}`, 'err-fighting-style-not-known');
    }
    const invalid = (style?.options || []).find(
      option => !OPTIONAL_STYLE_ABILITIES.includes(option) || !style!.abilities.some(ability => ability.abilityId === option),
    );
    if (invalid) {
      throw new ValidationError(`The ability ${invalid} cannot be declared with the style`, 'err-fighting-style-option');
    }
    this.activeStyle = style;
    if (this.initiative.total !== undefined) {
      const previous = this.initiative.style || 0;
      const current = this.getStyleInitiativeBonus();
      this.initiative.style = current || undefined;
      this.initiative.total += current - previous;
    }
  }

  private static copyStyle(style: ActorRoundFightingStyle): ActorRoundFightingStyle {
    return { ...style, abilities: style.abilities.map(ability => ({ ...ability })) };
  }

  private static copyActiveStyle(style: ActorRoundActiveStyle): ActorRoundActiveStyle {
    return {
      ...style,
      attackNames: style.attackNames ? [...style.attackNames] : null,
      abilities: (style.abilities || []).map(ability => ({
        ...ability,
        attackNames: ability.attackNames ? [...ability.attackNames] : null,
      })),
      warnings: [...(style.warnings || [])],
      options: [...(style.options || [])],
    };
  }

  /** Initiative bonus of the strongest Reflexes effect. */
  private getReflexesInitiativeBonus(): number {
    return this.effects
      .filter(e => e.status === REFLEXES)
      .reduce((max, e) => Math.max(max, REFLEXES_INITIATIVE_BONUS[Math.min(3, Math.max(0, e.value ?? 0))] ?? 0), 0);
  }

  // --- Fear (workspace spec 022, decision 9) ---

  /** The fear effect of the actor (one at most), undefined when it is not afraid. */
  fearEffect(): ActorRoundEffect | undefined {
    return this.effects.find(effect => FEAR_EFFECTS.includes(effect.status));
  }

  /** Healers must be able (workspace spec 068, decision 1): not incapacitated, stunned, routed nor broken. */
  canHeal(): boolean {
    return !this.isIncapacitated() && !this.hasEffect('stunned') && !this.hasEffect(SPASM) && !this.isFearBlockingAttacks();
  }

  /**
   * `POST drop-items` (workspace spec 068, decision 14): a broken actor drops what it holds in its hands. The items stay
   * in its inventory (the strategic sheet is not changed), but out of its hands for the rest of the game. Answers the
   * items dropped.
   */
  dropHeldItems(): ActorRoundItem[] {
    if (!this.hasEffect(FEAR_BROKEN)) {
      throw new ValidationError('Only a broken actor drops its equipment', 'err-action-fear', { state: this.fearEffect()?.status ?? null });
    }
    const held = (this.items ?? []).filter(item => item.slot === 'mainHand' || item.slot === 'offHand');
    held.forEach(item => {
      delete item.slot;
      item.kind = 'other';
      item.dropped = true;
    });
    if (held.length > 0) this.applyItemConditions();
    return held;
  }

  /** Routed or broken: the actor cannot declare an attack. */
  isFearBlockingAttacks(): boolean {
    return this.effects.some(effect => FEAR_NO_ATTACK_EFFECTS.includes(effect.status));
  }

  /**
   * A failed fear RR (Table 14-3a): the actor takes the fear effect unless it already has a worse one (a failure
   * includes the milder ones). `value` is the failure margin. Answers the fear effect the actor ends with.
   */
  frighten(status: string, value: number, source?: InjurySource): ActorRoundEffect {
    if (!FEAR_EFFECTS.includes(status)) {
      throw new ValidationError(`Unknown fear effect ${status}`, 'err-effect-invalid-fear');
    }
    const current = this.fearEffect();
    if (current && FEAR_EFFECTS.indexOf(current.status) >= FEAR_EFFECTS.indexOf(status)) {
      return current;
    }
    this.effects = this.effects.filter(effect => !FEAR_EFFECTS.includes(effect.status));
    const effect = new ActorRoundEffect(randomUUID(), status, value, undefined, this.round, undefined, undefined, undefined, source);
    this.effects.push(effect);
    return effect;
  }

  /**
   * A rally (Table 14-3c): the fear changes by `steps` severities (negative calms it down; below the mildest it ends,
   * above the worst it stays the worst). An actor that is not afraid stays so. Answers the fear effect left.
   */
  changeFear(steps: number): ActorRoundEffect | undefined {
    const current = this.fearEffect();
    if (!current || !steps) {
      return current;
    }
    const index = FEAR_EFFECTS.indexOf(current.status) + steps;
    this.effects = this.effects.filter(effect => effect !== current);
    if (index < 0) {
      return undefined;
    }
    const status = FEAR_EFFECTS[Math.min(index, FEAR_EFFECTS.length - 1)];
    const effect = new ActorRoundEffect(
      current.id,
      status,
      current.value,
      undefined,
      current.appliedRound,
      undefined,
      undefined,
      undefined,
      current.source,
    );
    this.effects.push(effect);
    return effect;
  }

  /** Resistance roll bonus of a type, from the character sheet; undefined when the actor has none (NPCs). */
  resistanceBonus(resistance: string): number | undefined {
    return this.resistances.find(each => each.resistance === resistance)?.totalBonus;
  }

  /** How the actor's talents change its rolls (workspace spec 076, §2.8), from its traits. */
  rollProfile(): ActorRollProfile {
    return rollProfileOf(this.traits);
  }

  /** Tier of one of the actor's traits, 0 when it does not have it. */
  traitTier(traitId: string): number {
    return ActorRoundTrait.tierOf(this.traits, traitId);
  }

  /**
   * Action points spent in the round before `phase`, plus `spentInPhase` (the actions already completed in that
   * phase). From the ledger, or from the phase log while the actor round has no ledger.
   */
  getSpentAp(phase: number, spentInPhase = 0): number {
    const logged =
      this.apLedger.length > 0
        ? this.apLedger.filter(entry => entry.phase < phase && ApLedgerEntry.usesCapacity(entry)).reduce((sum, entry) => sum + entry.ap, 0)
        : this.phaseLog.filter(entry => entry.phase < phase).reduce((sum, entry) => sum + entry.spentAp, 0);
    return logged + spentInPhase;
  }

  /** Records the action points spent in an action phase that ends, replacing an earlier entry of that phase. */
  logPhase(phase: number, spentAp: number): void {
    const totalSpentAp = this.phaseLog.filter(entry => entry.phase < phase).reduce((sum, entry) => sum + entry.spentAp, 0) + spentAp;
    this.phaseLog = this.phaseLog.filter(entry => entry.phase !== phase);
    this.phaseLog.push(new ActorRoundPhaseLog(phase, spentAp, totalSpentAp));
    this.phaseLog.sort((a, b) => a.phase - b.phase);
  }

  /**
   * The phase log: the AP spent in each phase and up to it. Derived from the ledger when there is one (for every phase
   * up to the last one logged or with entries), else the stored one.
   */
  getPhaseLog(): ActorRoundPhaseLog[] {
    if (this.apLedger.length === 0) {
      return this.phaseLog;
    }
    const lastPhase = Math.max(...this.apLedger.map(entry => entry.phase), ...this.phaseLog.map(entry => entry.phase));
    const log: ActorRoundPhaseLog[] = [];
    let total = 0;
    for (let phase = 1; phase <= Math.min(lastPhase, ACTION_PHASES); phase++) {
      const spent = this.spentInPhase(phase);
      total += spent;
      log.push(new ActorRoundPhaseLog(phase, spent, total));
    }
    return log;
  }

  // --- Action points: capacity and ledger (spec 011, §1 and §2) ---

  /** AP of the round once every modifier is applied. */
  totalCapacity(): number {
    return this.apCapacity.reduce((sum, value) => sum + value, 0);
  }

  /** AP of a phase (1-4) once every modifier is applied. */
  capacityOf(phase: number): number {
    return this.apCapacity[phase - 1] ?? 0;
  }

  /** AP of a phase already used: spent on actions or on instantaneous actions past the first one. */
  spentInPhase(phase: number): number {
    return this.apLedger
      .filter(entry => entry.phase === phase && ApLedgerEntry.usesCapacity(entry))
      .reduce((sum, entry) => sum + entry.ap, 0);
  }

  /** AP of a phase not used yet (0 when the phase has none). */
  freeCapacity(phase: number): number {
    return Math.max(0, this.capacityOf(phase) - this.spentInPhase(phase));
  }

  /**
   * AP an action spent (lost entries left out). Those spent while concentrating on something else count half, rounded
   * down over all of them (§8.1; workspace spec 077, decision A2.2).
   */
  spentByAction(actionId: string): number {
    const entries = this.apLedger.filter(entry => entry.actionId === actionId && ApLedgerEntry.usesCapacity(entry));
    const normal = entries.filter(entry => !entry.concentrated).reduce((sum, entry) => sum + entry.ap, 0);
    const concentrated = entries.filter(entry => entry.concentrated).reduce((sum, entry) => sum + entry.ap, 0);
    return normal + Math.floor(concentrated / CONCENTRATION_COST_MULTIPLIER);
  }

  /** Ledger entries of an action, lost ones included, in phase order. */
  ledgerOf(actionId: string): ApLedgerEntry[] {
    return this.apLedger.filter(entry => entry.actionId === actionId).sort((a, b) => a.phase - b.phase);
  }

  /** AP used in the round. */
  totalSpent(): number {
    return this.apLedger.filter(entry => ApLedgerEntry.usesCapacity(entry)).reduce((sum, entry) => sum + entry.ap, 0);
  }

  /** AP of the round not used yet, from `fromPhase` on. */
  remainingCapacity(fromPhase = 1): number {
    let remaining = 0;
    for (let phase = Math.max(1, fromPhase); phase <= ACTION_PHASES; phase++) {
      remaining += this.freeCapacity(phase);
    }
    return remaining;
  }

  /**
   * Records `ap` AP of `phase` on an action. A `spent` or `instant` entry needs that free capacity in the phase
   * (`err-action-points-exceeded`); a `lost` one records an AP an open action could not get, and uses none.
   */
  spend(phase: number, actionId: string | undefined, ap: number, kind: ApLedgerKind = 'spent', concentrable = true): ApLedgerEntry {
    if (!Number.isInteger(phase) || phase < 1 || phase > ACTION_PHASES) {
      throw new ValidationError(`Action points are spent in a phase from 1 to ${ACTION_PHASES}`, 'err-action-invalid-phase');
    }
    if (!Number.isInteger(ap) || ap < 0) {
      throw new ValidationError('Action points spent must be a whole number from 0', 'err-action-points-invalid');
    }
    // Workspace spec 077, decision A2.2: from the phase a focus is declared, the AP of another action count half (a
    // movement keeps its AP and halves its BMR instead, decision A2.3).
    const concentrated =
      concentrable && kind !== 'lost' && ap > 0 && this.concentration().some(focus => !focus.actionId || focus.actionId !== actionId);
    const entry = new ApLedgerEntry(phase, actionId, ap, kind, concentrated || undefined);
    if (ApLedgerEntry.usesCapacity(entry) && ap > this.freeCapacity(phase)) {
      throw new ValidationError(`The actor has no action points left in phase ${phase}`, 'err-action-points-exceeded');
    }
    this.apLedger.push(entry);
    this.refreshActionPoints();
    return entry;
  }

  /** Removes the ledger entries of a deleted action: the AP it took are free again. */
  releaseAction(actionId: string): boolean {
    const before = this.apLedger.length;
    this.apLedger = this.apLedger.filter(entry => entry.actionId !== actionId);
    if (this.apLedger.length === before) {
      return false;
    }
    this.refreshActionPoints();
    return true;
  }

  /** Removes the AP an action took in one phase (an interrupted medical action, workspace spec 068). */
  releaseActionPhase(actionId: string, phase: number): boolean {
    const before = this.apLedger.length;
    this.apLedger = this.apLedger.filter(entry => entry.actionId !== actionId || entry.phase !== phase);
    if (this.apLedger.length === before) {
      return false;
    }
    this.refreshActionPoints();
    return true;
  }

  /**
   * Fills the ledger from the actions of the round, as AP were counted before it existed: 1 AP per phase an action
   * spans (an action still open spans up to `upToPhase`), whatever the number of actions, and an `instant` 0 AP entry
   * for each instantaneous action. Phases that already have AP used or lost are left as they are, so it can run again.
   */
  fillLedgerFromActions(actions: LedgerSourceAction[], upToPhase: number): void {
    const lastPhase = Math.min(upToPhase, ACTION_PHASES);
    const sorted = [...actions].sort((a, b) => a.phaseStart - b.phaseStart);
    sorted
      .filter(action => action.freeAction && action.phaseStart <= lastPhase && !this.apLedger.some(entry => entry.actionId === action.id))
      .forEach(action => this.apLedger.push(new ApLedgerEntry(action.phaseStart, action.id, 0, 'instant')));
    for (let phase = 1; phase <= lastPhase; phase++) {
      const recorded = this.apLedger.some(entry => entry.phase === phase && (entry.kind === 'lost' || entry.ap > 0));
      if (recorded) {
        continue;
      }
      const spanning = sorted.find(action => !action.freeAction && action.phaseStart <= phase && (action.phaseEnd ?? lastPhase) >= phase);
      if (spanning) {
        this.apLedger.push(new ApLedgerEntry(phase, spanning.id, 1, 'spent'));
      }
    }
    this.refreshActionPoints();
  }

  /** Recomputes the AP modifiers from the effects, and the capacity of each phase from them and the ledger. */
  private refreshActionPoints(): void {
    this.apModifiers = this.deriveApModifiers();
    const spent = Array.from({ length: ACTION_PHASES }, (_, i) => this.spentInPhase(i + 1));
    const result = ActionPointCapacity.compute(this.apModifiers, { spent });
    this.apCapacity = result.capacity;
    this.apPendingLoss = result.pendingLoss;
    this.apPendingByEffect = result.pendingByEffect;
  }

  /** AP modifiers of the effects (spec 011, §1, initial sources) and of the talents. */
  private deriveApModifiers(): ApModifier[] {
    const modifiers: ApModifier[] = [];
    for (const effect of this.activeEffects()) {
      const value = effect.value ?? 0;
      switch (effect.status) {
        case SURPRISED:
          modifiers.push(new ApModifier('surprised', 'loss', effect.value ?? DEFAULT_SURPRISE_LOST_AP, undefined, effect.id));
          break;
        case FLATFOOTED:
          modifiers.push(new ApModifier('flatfooted', 'cap', 0, undefined, effect.id));
          break;
        case STAGGERED:
          if (!this.isFromLaterRound(effect)) {
            modifiers.push(
              new ApModifier('staggered', 'loss', effect.value ?? DEFAULT_STAGGERED_LOST_AP, this.staggeredPhase(effect), effect.id),
            );
          }
          break;
        case HASTE:
        case SPEED:
        case REFLEXES:
          modifiers.push(new ApModifier(effect.status, 'bonus', value, undefined, effect.id));
          break;
        case ADRENAL_SPEED:
          if (effect.appliedRound === undefined || effect.appliedRound === null || effect.appliedRound === this.round) {
            modifiers.push(new ApModifier('adrenal-speed', 'bonus', value, undefined, effect.id));
          }
          break;
        case HOLD:
          this.pushLoss(modifiers, 'hold', effect.value ?? DEFAULT_HOLD_LOST_AP, effect);
          break;
        case DISTRACTION:
          this.pushLoss(modifiers, 'distraction', value, effect);
          break;
        case AP_CAP:
          if (effect.value !== undefined && effect.value !== null) {
            modifiers.push(new ApModifier('cap', 'cap', effect.value, undefined, effect.id));
          }
          break;
        case HALF_ACTIVITY:
          modifiers.push(new ApModifier('half-activity', 'cap', HALF_ACTIVITY_AP, undefined, effect.id));
          break;
        case SPASM:
          // Workspace spec 076, §2.4: 2 AP less while it lasts.
          this.pushLoss(modifiers, 'spasm', SPASM_AP_LOSS, effect);
          break;
        case MANUAL_AP:
          if (value > 0) {
            modifiers.push(new ApModifier('manual', 'bonus', value, undefined, effect.id));
          } else if (value < 0) {
            this.pushLoss(modifiers, 'manual', -value, effect);
          }
          break;
      }
    }
    // Workspace spec 040, decisions 1-2: Natural Haste adds its tier every round, on top of any other extra AP.
    const naturalHaste = ActorRoundTrait.tierOf(this.traits, NATURAL_HASTE);
    if (naturalHaste > 0) {
      modifiers.push(new ApModifier('natural-haste', 'bonus', naturalHaste));
    }
    // Workspace spec 077, decision A2.2: concentrating, each AP of another action counts half.
    if (this.concentration().length > 0) {
      modifiers.push(new ApModifier('concentration', 'cost-multiplier', CONCENTRATION_COST_MULTIPLIER));
    }
    return modifiers;
  }

  /**
   * A lasting loss (Hold Kind, distraction, manual): from phase 1 when the round starts with it, else from the phase
   * it was applied in onwards, leaving the phases before it and those already spent as they were. Applied in the
   * upkeep of this round, it only counts from the next one.
   */
  private pushLoss(modifiers: ApModifier[], source: ApModifierSource, value: number, effect: ActorRoundEffect): void {
    const appliedThisRound = effect.appliedRound !== undefined && effect.appliedRound !== null && effect.appliedRound === this.round;
    const phase = appliedThisRound ? (effect.appliedPhase ?? 0) : 0;
    if (phase > ACTION_PHASES) {
      return;
    }
    modifiers.push(new ApModifier(source, 'loss', value, phase >= 1 ? phase : undefined, effect.id));
  }

  /**
   * Phase a staggered effect takes its AP from: the one it was applied in (phase 1 when applied before the action
   * phases, in an earlier round or without a stamp). Applied in the upkeep (5), there is none left in the round.
   */
  private staggeredPhase(effect: ActorRoundEffect): number {
    if (effect.appliedRound !== undefined && effect.appliedRound !== null && effect.appliedRound < this.round) {
      return 1;
    }
    return Math.max(1, effect.appliedPhase ?? 1);
  }

  hasShieldBlocksLeft(): boolean {
    const shield = this.defense.shield;
    return !!shield && shield.currentBlocks < shield.blockCount;
  }

  /** Counts an attack blocked with the shield this round (§9.6 Shields). */
  useShieldBlock(): void {
    if (!this.defense.shield) {
      throw new UnprocessableEntityError('The actor has no shield');
    }
    if (!this.hasShieldBlocksLeft()) {
      throw new UnprocessableEntityError(`The shield already blocked ${this.defense.shield.blockCount} attacks this round`);
    }
    this.defense.shield.currentBlocks += 1;
  }

  /**
   * Declares the passive or partial dodge and block of the round; an undefined one is kept. A full one is only set by
   * `setFullDefense`.
   */
  setDefenseMode(dodge: DefenseLevel | undefined, block: DefenseLevel | undefined): void {
    const newDodge = dodge ?? this.defenseMode.dodge;
    const newBlock = block ?? this.defenseMode.block;
    // Workspace spec 079, decision B3: the absolute failure of Adrenal Defense keeps the actor from dodging next round,
    // and its success lets it declare a full dodge here, without the 4 AP action.
    const adrenalDefense = this.adrenalDefenseLevel();
    if (newDodge !== 'none' && adrenalDefense < 0) {
      throw new ValidationError('The actor cannot dodge this round (Adrenal Defense)', 'err-adrenal-no-dodge');
    }
    const adrenalFullDodge = newDodge === 'full' && this.defenseMode.dodge !== 'full' && adrenalDefense >= ADRENAL_DEFENSE_FULL;
    if (
      (newDodge === 'full' && this.defenseMode.dodge !== 'full' && !adrenalFullDodge) ||
      (newBlock === 'full' && this.defenseMode.block !== 'full')
    ) {
      throw new ValidationError('A full dodge or block is declared with a 4 AP dodge action');
    }
    if (newBlock !== 'none' && !this.defense.shield) {
      throw new ValidationError('The actor has no shield to block with');
    }
    const adrenal = adrenalFullDodge || (newDodge === 'full' && !!this.defenseMode.adrenal);
    this.defenseMode = ActorRoundDefenseMode.of(newDodge, newBlock, adrenal);
    // A partial dodge or block is a concentration focus (workspace spec 077, decision A2.1).
    this.refreshActionPoints();
  }

  /** Full dodge or block (§9.6): the whole round spent on it, set when a 4 AP dodge action completes. */
  setFullDefense(defenseType: 'dodge' | 'block'): void {
    if (defenseType === 'block' && !this.defense.shield) {
      throw new ValidationError('The actor has no shield to block with');
    }
    if (defenseType === 'dodge' && this.adrenalDefenseLevel() < 0) {
      throw new ValidationError('The actor cannot dodge this round (Adrenal Defense)', 'err-adrenal-no-dodge');
    }
    this.defenseMode =
      defenseType === 'dodge'
        ? ActorRoundDefenseMode.of('full', this.defenseMode.block === 'full' ? 'none' : this.defenseMode.block)
        : ActorRoundDefenseMode.of(this.defenseMode.dodge === 'full' ? 'none' : this.defenseMode.dodge, 'full');
    this.refreshActionPoints();
  }

  /** A 33 or 77 on the attack roll: the item of the attack (spec 019, decision 6). */
  addAttackBreakageAlert(attackName: string) {
    const itemId = this.attackItem(attackName)?.itemId;
    this.alerts.push(
      ActorRoundAlert.buildBreakage('attack-roll', { attackName, itemId, candidates: itemId ? [itemId] : this.usableItemIds() }),
    );
  }

  /**
   * The location of the critical comes with the effects (spec 013, §9.5); `chest` only when there is none. Its
   * candidates are the armor of the location, the shield and the weapons, the armor first (spec 019, decision 6).
   */
  addCriticalBreakageAlert(location: AttackLocation | undefined, penalty?: number, shieldBane?: number) {
    const at = location || 'chest';
    const slot = ActorRoundItems.slotOf(at);
    const armor = (this.items ?? []).filter(item => item.kind === 'armor' && item.slot === slot);
    const shields = (this.items ?? []).filter(item => item.kind === 'shield' && item.slot === 'offHand');
    const weapons = (this.items ?? []).filter(item => item.kind === 'weapon' && (item.slot === 'mainHand' || item.slot === 'offHand'));
    const candidates = [...armor, ...shields, ...weapons].map(item => item.itemId);
    this.alerts.push(ActorRoundAlert.buildBreakage('critical', { location: at, penalty, itemId: candidates[0], candidates, shieldBane }));
  }

  /** A fumble breaks the item of the attack that fumbled. */
  /**
   * Spec 034: the game master is done with an alert handled by hand (the critical of a fumble). Endurance and breakage
   * alerts are resolved with their rolls.
   */
  resolveAlert(
    alertId: string,
    outcome?: AlertOutcome,
    limbSide?: BodySide,
    phase?: number,
    check: { roll?: number; bonus?: number } = {},
  ): string[] {
    const alert = this.alerts.find(a => a.id === alertId);
    if (!alert) {
      throw new NotFoundError('Alert', alertId);
    }
    // Workspace spec 076: the game master can dismiss a reaction or a Terrible Luck alert.
    if (!MANUALLY_RESOLVED_ALERTS.includes(alert.type)) {
      throw new ValidationError(`A ${alert.type} alert is resolved with its roll`, 'err-alert-not-resolvable');
    }
    if (TALENT_CHECK_ALERTS.includes(alert.type)) {
      if (alert.status !== 'pending') throw new ValidationError(`Alert ${alert.id} is already resolved`, 'err-alert-already-resolved');
      this.resolveTalentCheck(alert, outcome, phase, check);
      return [];
    }
    if (alert.type === 'breath-check' && outcome !== 'passed' && outcome !== 'failed') {
      throw new ValidationError('A breath check is resolved with its outcome, passed or failed', 'err-alert-not-resolvable');
    }
    // Workspace spec 087: what the game master decided goes to the round log
    const confirmable = alert.type === 'death-threshold' || alert.type === 'limb-loss';
    const passable = alert.type === 'breath-check' || alert.type === 'mental-focus';
    const decided =
      confirmable && outcome === 'confirmed'
        ? 'confirmed'
        : passable && (outcome === 'passed' || outcome === 'failed')
          ? outcome
          : 'dismissed';
    this.closeAlert(alert, phase, { outcome: decided });
    // Workspace spec 079, decision A3: the game master confirms the death of a `death-threshold` alert, or dismisses it.
    if (alert.type === 'death-threshold') {
      alert.modifiers?.push(new ActorRoundAlertModifier('outcome', null, outcome === 'confirmed' ? 'confirmed' : 'dismissed'));
      if (outcome === 'confirmed' && !this.isDead()) {
        this.addEffect(new ActorRoundEffect(randomUUID(), DEAD, undefined, undefined), undefined);
        this.effects = this.effects.filter(e => e.status !== DYING);
        this.applyPenalties();
      }
      return [];
    }
    // Workspace spec 079, C4: the outcome of a breath check; a failure starts the suffocation
    if (alert.type === 'breath-check') {
      alert.modifiers?.push(new ActorRoundAlertModifier('outcome', null, decided));
      if (outcome === 'failed') this.failBreath();
      return [];
    }
    // Workspace spec 079, C1: a confirmed limb-loss alert costs the actor the limb; otherwise it is dismissed
    if (alert.type === 'limb-loss') {
      alert.modifiers?.push(new ActorRoundAlertModifier('outcome', null, outcome === 'confirmed' ? 'confirmed' : 'dismissed'));
      if (outcome === 'confirmed') this.confirmLimbLoss(alert, limbSide, phase);
      return [];
    }
    // Workspace spec 077, decision A2.4: a failed Mental Focus maneuver breaks every focus; the caller interrupts the
    // held actions it returns.
    if (alert.type !== 'mental-focus' || (outcome !== 'passed' && outcome !== 'failed')) {
      return [];
    }
    alert.modifiers?.push(new ActorRoundAlertModifier('outcome', null, outcome));
    return outcome === 'failed' ? this.breakConcentration() : [];
  }

  /**
   * Workspace spec 087: the alert is resolved in this round and `phase` (0 before the action phases, 1-4, 5 the upkeep;
   * null when unknown), with what it left. It stays in this round, which the round log reads.
   */
  closeAlert(alert: ActorRoundAlert, phase: number | null | undefined, result: AlertResult | null = null): void {
    alert.close(this.round, phase, result);
  }

  /**
   * Workspace spec 087: the alerts the next round takes, copies of the pending ones with the round they were raised in.
   * The resolved and the expired ones stay in this round.
   */
  alertsForNextRound(): ActorRoundAlert[] {
    return this.alerts
      .filter(alert => alert.status === 'pending')
      .map(alert => {
        const copy = ActorRoundAlert.from(structuredClone({ ...alert }));
        copy.raisedRound = alert.raisedRound ?? this.round;
        return copy;
      });
  }

  /**
   * Workspace spec 077, decision D3: a pending `critical` alert to roll (`err-alert-not-resolvable` otherwise): a fumble,
   * a movement or percent maneuver gone wrong, the heat of a cauterization or a hazard.
   */
  pendingCritical(alertId: string): PendingCritical {
    const alert = this.alerts.find(each => each.id === alertId);
    if (!alert) {
      throw new NotFoundError('Alert', alertId);
    }
    if (alert.type !== 'critical' || alert.status !== 'pending') {
      throw new ValidationError(`The ${alert.type} alert is not a pending critical`, 'err-alert-not-resolvable');
    }
    const severity = alert.getModifierText('criticalSeverity');
    if (!severity) {
      throw new ValidationError('The critical alert has no severity', 'err-alert-not-resolvable');
    }
    const location = alert.getModifierText('location') as AttackLocation | undefined;
    return {
      alert,
      origin: alert.getModifierText('origin') ?? null,
      criticalType: alert.getModifierText('criticalType'),
      criticalSeverity: severity,
      location,
    };
  }

  /**
   * Closes a critical alert once its critical is applied (decision D3): the roll stays in the alert, and the critical of
   * a hazard of this round gets its result.
   */
  completeCriticalAlert(rolled: CriticalAlertRoll, phase?: number): void {
    const alert = this.alerts.find(each => each.id === rolled.alertId);
    if (!alert) return;
    this.closeAlert(alert, phase, {
      roll: rolled.roll,
      text: rolled.text,
      values: { criticalKey: rolled.criticalKey, damage: rolled.damage, location: rolled.location },
    });
    alert.modifiers?.push(
      new ActorRoundAlertModifier('roll', rolled.roll, null),
      new ActorRoundAlertModifier('criticalKey', null, rolled.criticalKey),
      new ActorRoundAlertModifier('damage', rolled.damage, null),
    );
    const hazardId = alert.getModifierText('hazardId');
    const critical = this.hazards.find(hazard => hazard.id === hazardId)?.criticals.find(each => each.alertId === rolled.alertId);
    if (critical) {
      Object.assign(critical, { roll: rolled.roll, damage: rolled.damage, text: rolled.text, location: rolled.location });
    }
    this.lastCriticalRoll = rolled;
  }

  /**
   * Workspace spec 076, decision B1: a reaction talent of the actor can attack out of turn. One alert per talent and
   * triggering action: a repeated roll or application does not raise it again.
   */
  addReactionAlert(reaction: ReactionAlertData): ActorRoundAlert | undefined {
    const raised = this.alerts.some(
      alert =>
        alert.type === 'reaction-available' &&
        alert.reaction?.traitId === reaction.traitId &&
        alert.reaction?.triggerActionId === reaction.triggerActionId,
    );
    if (raised) {
      return undefined;
    }
    const alert = ActorRoundAlert.buildReaction(reaction);
    this.alerts.push(alert);
    return alert;
  }

  /**
   * Workspace spec 076, decision B10: a natural 01 of an actor with Terrible Luck. One alert per roll: the same roll
   * sent again does not raise it twice. Answers whether it was raised.
   */
  addTerribleLuckAlert(origin: string, actionId: string, attackName?: string): boolean {
    const raised = this.alerts.some(
      alert =>
        alert.type === 'terrible-luck' &&
        alert.getModifierText?.('origin') === origin &&
        alert.getModifierText?.('actionId') === actionId &&
        (alert.getModifierText?.('attackName') ?? undefined) === attackName,
    );
    if (raised) {
      return false;
    }
    this.alerts.push(ActorRoundAlert.buildTerribleLuck(origin, actionId, attackName));
    return true;
  }

  /**
   * Workspace spec 076, decision B10: a natural 66 of an actor with Spasm gives it a spasm of `rounds` rounds (stun -50,
   * 2 AP less, 1 hit per upkeep). `origin` names the roll: the same roll sent again gives no second spasm. Answers
   * whether it was given.
   */
  addSpasm(rounds: number, origin: string, application?: EffectApplication): boolean {
    if (this.effects.some(effect => effect.status === SPASM && effect.data?.origin === origin)) {
      return false;
    }
    const effect = new ActorRoundEffect(randomUUID(), SPASM, SPASM_STUN, rounds);
    effect.data = { origin };
    this.applyAttackResults(undefined, [effect], undefined, application);
    return true;
  }

  /** A pending `reaction-available` alert of the actor (undefined when it is not there, or is resolved or expired). */
  pendingReactionAlert(alertId: string): ActorRoundAlert | undefined {
    return this.alerts.find(alert => alert.id === alertId && alert.type === 'reaction-available' && alert.status === 'pending');
  }

  /** Workspace spec 076, decision B1: the reactions not taken expire when their phase ends. Answers whether any did. */
  expireReactionAlerts(): boolean {
    const pending = this.alerts.filter(alert => alert.type === 'reaction-available' && alert.status === 'pending');
    pending.forEach(alert => (alert.status = 'expired'));
    return pending.length > 0;
  }

  /**
   * Workspace spec 079, decision A6: a missed shot into a melee may hit a combatant in the way. One alert per attack: the
   * same attack applied again does not raise it twice.
   */
  addStrayShotAlert(data: StrayShotData): ActorRoundAlert | undefined {
    const raised = this.alerts.some(
      alert =>
        alert.type === 'stray-shot' &&
        alert.getModifierText?.('actionId') === data.actionId &&
        alert.getModifierText?.('attackName') === data.attackName,
    );
    if (raised) {
      return undefined;
    }
    const alert = ActorRoundAlert.buildStrayShot(data);
    this.alerts.push(alert);
    return alert;
  }

  /** A pending `stray-shot` alert of the actor, of this round (workspace spec 079). */
  pendingStrayShotAlert(alertId: string): ActorRoundAlert | undefined {
    return this.alerts.find(alert => alert.id === alertId && alert.type === 'stray-shot' && alert.status === 'pending');
  }

  /**
   * Workspace spec 079, decision A7 (Table 9-7a): a successful disarm drops the foe's weapon, which takes a breakage check.
   * Its candidates are the weapons in hand, then the shield.
   */
  addDisarmBreakageAlert(shieldBane?: number): void {
    const weapons = (this.items ?? []).filter(item => item.kind === 'weapon' && (item.slot === 'mainHand' || item.slot === 'offHand'));
    const shields = (this.items ?? []).filter(item => item.kind === 'shield' && item.slot === 'offHand');
    const candidates = [...weapons, ...shields].map(item => item.itemId);
    this.alerts.push(ActorRoundAlert.buildBreakage('disarm', { itemId: candidates[0], candidates, shieldBane }));
  }

  /** Spec 034: the fumble gives the fumbler a critical of that severity, for the game master to roll. */
  addFumbleCriticalAlert(severity: string, attackName?: string): void {
    this.alerts.push(ActorRoundAlert.buildFumbleCritical(severity, attackName));
  }

  addFumbleBreakageAlert(attackName: string | undefined, penalty?: number) {
    const itemId = attackName ? this.attackItem(attackName)?.itemId : undefined;
    this.alerts.push(
      ActorRoundAlert.buildBreakage('fumble', { attackName, penalty, itemId, candidates: itemId ? [itemId] : this.usableItemIds() }),
    );
  }

  /** The poison on the weapon of an attack (workspace spec 042, decision 11). */
  attackCoating(attackName: string): { itemId: string; coating: ItemCoating } | undefined {
    const item = this.attackItem(attackName);
    return item?.coating ? { itemId: item.itemId, coating: item.coating } : undefined;
  }

  /** A hit spends the poison on the weapon. */
  spendCoating(itemId: string): void {
    const item = (this.items ?? []).find(each => each.itemId === itemId);
    if (!item?.coating) {
      return;
    }
    // Spec 044, decision 3: which coating was spent, so strategic keeps one applied during the game
    item.coatingSpent = { appliedAt: item.coating.appliedAt };
    item.coating = null;
  }

  private attackItem(attackName: string): ActorRoundItem | undefined {
    const itemId = this.attacks.find(attack => attack.attackName === attackName)?.itemId;
    return itemId ? (this.items ?? []).find(item => item.itemId === itemId) : undefined;
  }

  /** Weapons and shields held, when the item of the alert is not known. */
  private usableItemIds(): string[] {
    return (this.items ?? []).filter(item => item.kind === 'weapon' || item.kind === 'shield').map(item => item.itemId);
  }

  /** Spec 019, §2: the items of the actor, when round 1 is built. */
  initItems(items: ActorRoundItem[]): void {
    this.items = items.map(item => ActorRoundItems.copy(item));
    this.applyItemConditions();
    this.calculateCurrentBo();
  }

  /**
   * Breakage check (§6.1, spec 019 decisions 4 and 5): the roll with the strength of the item, its quality, its earlier
   * damage, the penalty of the alert and the game master's modifiers, resolved on Table 6-1. The damage goes to the
   * item and from there to its attacks, the shield and the armor of its area.
   */
  resolveBreakageCheck(input: BreakageCheckInput): BreakageCheckResult {
    const item = (this.items ?? []).find(each => each.itemId === input.itemId);
    if (!item) {
      throw new NotFoundError('Item', input.itemId, 'err-breakage-item-not-found');
    }
    const alert = input.alertId ? this.alerts.find(each => each.id === input.alertId) : undefined;
    if (input.alertId && !alert) {
      throw new NotFoundError('Alert', input.alertId, 'err-alert-not-found');
    }
    if (alert && alert.status === 'resolved') {
      throw new ValidationError(`Alert ${alert.id} is already resolved`, 'err-alert-already-resolved');
    }
    const strength = input.strength ?? item.strength;
    if (typeof strength !== 'number' || !Number.isFinite(strength)) {
      throw new ValidationError(`Item ${item.name} has no strength`, 'err-breakage-strength-required');
    }
    const condition = ActorRoundItems.condition(item.modifiers);
    const breakdown: BreakageModifier[] = [
      // Workspace spec 052: the rule each entry comes from (§6.1, Table 6-1)
      { key: 'strength', value: strength, rule: '§6.1' },
      { key: 'quality', value: ActorRoundItems.breakageBonus(item), rule: 'Table 6-1' },
      { key: 'item-damage', value: condition.breakagePenalty, rule: '§6.1' },
      { key: 'origin', value: alert?.getModifierValue('penalty') ?? 0, rule: 'Table 6-1' },
      // Workspace spec 119: Gear Breaker of the owner, and Shield Bane of the attacker on a shield
      { key: GEAR_BREAKER, value: this.traitTier(GEAR_BREAKER) > 0 ? GEAR_BREAKER_PENALTY : 0, rule: COMPANION_RULE },
      { key: SHIELD_BANE, value: item.kind === 'shield' ? (alert?.getModifierValue('shieldBane') ?? 0) : 0, rule: COMPANION_RULE },
      ...(input.modifiers || []).map(modifier => ({ key: modifier.key, value: modifier.value || 0 })),
    ].filter(modifier => modifier.key === 'strength' || modifier.value !== 0);
    const outcome = BreakageResolver.resolve(
      { roll: input.roll, unmodifiedRoll: input.unmodifiedRoll, modifiers: breakdown },
      condition.breakagePenalty,
    );
    let modifier: ItemModifier | undefined;
    if (outcome.damage !== 0 || outcome.broken) {
      modifier = {
        id: randomUUID(),
        type: 'breakage',
        value: outcome.damage,
        appliesTo: 'all',
        ...(outcome.broken ? { broken: true } : {}),
        ...(outcome.temporary ? { temporary: true } : {}),
        source: {
          kind: 'tactical',
          tacticalGameId: this.gameId,
          ...(input.tacticalGameName ? { tacticalGameName: input.tacticalGameName } : {}),
          round: this.round,
          ...(input.actionId ? { actionId: input.actionId } : {}),
        },
        createdAt: new Date().toISOString(),
      };
      item.modifiers.push(modifier);
    }
    if (alert) {
      alert.resolveBreakage(item.itemId, outcome.result, outcome.total);
      this.closeAlert(alert, input.phase, {
        outcome: outcome.result,
        roll: input.roll,
        total: outcome.total,
        text: item.name,
        values: { itemId: item.itemId, itemTypeId: item.itemTypeId ?? null, damage: outcome.damage, broken: outcome.broken },
      });
    }
    this.applyItemConditions();
    this.calculateCurrentBo();
    this.lastBreakageCheck = {
      itemId: item.itemId,
      roll: input.roll,
      unmodified66: outcome.unmodified66,
      total: outcome.total,
      breakdown,
      result: outcome.result,
      ...(modifier ? { modifier } : {}),
    };
    return this.lastBreakageCheck;
  }

  /**
   * The breakage of the game on the attacks, the shield and the armor (spec 019, decisions 8-10). The base OB, the
   * shield DB and the ATs the actor brought count the damage its items brought; the one of the game is added here.
   */
  applyItemConditions(): void {
    this.attacks.forEach(attack => {
      const item = attack.itemId ? (this.items ?? []).find(each => each.itemId === attack.itemId) : undefined;
      const condition = item ? ActorRoundItems.gameCondition(item) : { breakagePenalty: 0, broken: false };
      attack.breakagePenalty = condition.breakagePenalty;
      attack.broken = condition.broken;
    });
    this.defense = this.defenseWithItems(this.defense);
  }

  private defenseWithItems(defense: ActorRoundDefense): ActorRoundDefense {
    let shield = defense.shield;
    const shieldItem = (this.items ?? []).find(item => item.kind === 'shield' && item.slot === 'offHand' && item.baseValue !== undefined);
    if (shieldItem && shield) {
      const condition = ActorRoundItems.gameCondition(shieldItem);
      shield = condition.broken
        ? null
        : new ActorRoundShield(Math.max(0, shieldItem.baseValue! + condition.breakagePenalty), shield.blockCount, shield.currentBlocks);
    }
    const armorAt = (slot: string, current: number | null): number | null => {
      const piece = (this.items ?? []).find(item => item.kind === 'armor' && item.slot === slot && item.baseValue !== undefined);
      if (!piece) return current;
      return ActorRoundItems.isUnprotected(ActorRoundItems.condition(piece.modifiers)) ? UNARMORED_AT : piece.baseValue!;
    };
    const headAt = armorAt('head', defense.headAt ?? defense.at);
    const bodyAt = armorAt('body', defense.bodyAt ?? defense.at);
    const armsAt = armorAt('arms', defense.armsAt ?? defense.at);
    const legsAt = armorAt('legs', defense.legsAt ?? defense.at);
    const uniform = headAt === bodyAt && bodyAt === armsAt && armsAt === legsAt;
    return new ActorRoundDefense(
      defense.bd,
      uniform ? headAt : null,
      uniform ? null : headAt,
      uniform ? null : bodyAt,
      uniform ? null : armsAt,
      uniform ? null : legsAt,
      shield,
      defense.protect,
    );
  }

  /** Spec 019, decision 10: the breakage armor took in the game, a maneuver penalty (the sheet counts the earlier one). */
  getArmorBreakagePenalty(): number {
    return this.items
      .filter(item => item.kind === 'armor')
      .reduce((sum, item) => sum + ActorRoundItems.gameCondition(item).breakagePenalty, 0);
  }

  getProps(): ActorRoundProps {
    return {
      id: this.id,
      gameId: this.gameId,
      round: this.round,
      actorType: this.actorType,
      actorId: this.actorId,
      actorName: this.actorName,
      size: this.size,
      movement: this.movement,
      raceName: this.raceName,
      level: this.level,
      factionId: this.factionId,
      initiative: this.initiative,
      actionPoints: this.actionPoints,
      hp: this.hp,
      fatigue: this.fatigue,
      penalty: this.penalty,
      defense: this.defense,
      attacks: this.attacks,
      usedBo: this.usedBo,
      boCeiling: this.boCeiling,
      boReservations: this.boReservations,
      parries: this.parries,
      effects: this.effects,
      alerts: this.alerts,
      defenseMode: this.defenseMode,
      phaseLog: this.phaseLog,
      apModifiers: this.apModifiers,
      apCapacity: this.apCapacity,
      apLedger: this.apLedger,
      traits: this.traits,
      injuries: this.injuries,
      poisonExposures: this.poisonExposures,
      hpLog: this.hpLog,
      characterId: this.characterId,
      npcId: this.npcId,
      items: this.items,
      snapshot: this.snapshot,
      resistances: this.resistances,
      fightingStyles: this.fightingStyles,
      activeStyle: this.activeStyle,
      itemsConsumed: this.itemsConsumed,
      temporaryModifiers: this.temporaryModifiers,
      frightLevel: this.frightLevel,
      criticalSize: this.criticalSize,
      reduceCriticalSeverity: this.reduceCriticalSeverity,
      stunImmune: this.stunImmune,
      armorEncumbrance: this.armorEncumbrance,
      heldActions: this.heldActions,
      height: this.height,
      hazards: this.hazards,
      lostLimbs: this.lostLimbs,
      deathRound: this.deathRound,
      breath: this.breath,
      protectedFromEnvironment: this.protectedFromEnvironment,
      imageUrl: this.imageUrl,
      owner: this.owner,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
