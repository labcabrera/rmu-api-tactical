import { racialTraitApplies } from '../../../actor-rounds/domain/services/combat-talents-119.js';
import { VIOLENT_PREJUDICE } from '../../../actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import { paceFatigue } from '../services/movement-rules.js';
import type { Pace } from '../value-objects/pace.vo.js';
import { BaseAggregateRoot } from '../../../shared/domain/aggregates/base-aggregate.js';
import { randomUUID } from 'crypto';
import { ActorRound } from '../../../actor-rounds/domain/aggregates/actor-round.js';
import { UnprocessableEntityError, ValidationError } from '../../../shared/domain/errors/errors.js';
import { ActionCreatedEvent } from '../events/action.events.js';
import type { ProtectPosition } from '../value-objects/action-attack-modifiers.vo.js';
import { ActionParry, type ParryExclusion, type ParryPositional } from '../value-objects/action-attack-parry.vo.js';
import { ActionAttack } from '../value-objects/action-attack.vo.js';
import { ActionManeuver } from '../value-objects/action-maneuver.vo.js';
import { ActionApProfile, type OtherActionKind } from '../value-objects/action-ap-profile.vo.js';
import { ActionMovement } from '../value-objects/action-movement.vo.js';
import type { ActionSpell } from '../value-objects/action-spell.vo.js';
import type { ActionMedical, ActionUseItem, ActionWarning } from '../value-objects/action-medical.vo.js';
import { ActionResolution, type ForceReason, isApFreeReason } from '../value-objects/action-resolution.vo.js';
import { ActorRoundTrait, QUICK_ACTION } from '../../../actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import { type ActionStatus, CLOSED_ACTION_STATUSES, IN_RESOLUTION_ACTION_STATUSES } from '../value-objects/action-status.vo.js';
import type { ActionType } from '../value-objects/action-type.vo.js';
import type { ParryType } from '../value-objects/parry-type.vo.js';
import { isShieldManeuverPending } from '../value-objects/shield-maneuver.vo.js';
import type { ModifierParams } from '../value-objects/key-value-modifier.vo.js';
import type { ManeuverActionPoints } from '../value-objects/maneuver-profile.vo.js';

/** Action phases of a round (§8.3). */
const ACTION_PHASES = 4;

/** How close an action is to being resolved (spec 011, §4). */
export type ActionReadiness = 'blocked' | 'unreachable' | 'ready' | 'optimal' | 'held' | 'in-resolution' | 'done';

/** AP of an action and its readiness, as of the actor round and phase they were computed with (not stored). */
export interface ActionApState {
  actionPoints: number | null;
  readiness: ActionReadiness | null;
  /** Penalty of resolving the action with its AP (0 or negative); null while it cannot be resolved or is resolved. */
  readinessPenalty: number | null;
}

/** AP an action takes from the ledger of a new action: the phase, the AP and how they are recorded. */
export interface DeclarationSpend {
  phase: number;
  ap: number;
  kind: 'spent' | 'instant';
}

/** What declaring an action does to the round of the actor (spec 011, §2). */
export interface DeclarationPlan {
  /** AP recorded on the new action; null when it takes none (forced). */
  spend: DeclarationSpend | null;
  /** Open actions of the actor that the new one interrupts. */
  interrupted: Action[];
  /** Interrupted medical actions whose AP of the phase go back to the new one (workspace spec 068). */
  released?: string[];
}

export interface DeclarationRequest {
  actionType: ActionType;
  phaseStart: number;
  freeAction: boolean;
  forced?: ForceReason;
  /**
   * The action costs 0 AP and is not one of the instantaneous actions of the round (a draw with Quickdraw, workspace
   * spec 076, decision B4). It interrupts nothing.
   */
  zeroCost?: boolean;
  /** Workspace spec 089: the game master declares it in a past phase of the round, forgotten when it was its turn. */
  retroactive?: boolean;
}

/** Free instantaneous actions of a round: 1, or 2 with Quick Action (workspace spec 076, decision B5). */
export const FREE_INSTANTS = 1;
export const QUICK_ACTION_FREE_INSTANTS = 2;

/**
 * The reaction an attack forced as `reaction` comes from (workspace spec 076, decision B1): the talent, the action that
 * triggered it, the fixed OB (Riposte; null for the actor's OB) and the alert it was declared from (null when the game
 * master forced it without one).
 */
export interface ActionReaction {
  traitId: string;
  triggerActionId: string;
  obOverride: number | null;
  alertId: string | null;
}

/** The weapon of a `draw_and_load` action (workspace spec 076, decision B4); null when not given. */
export interface ActionDrawAndLoad {
  itemId: string | null;
}

/**
 * The fixed-cost action of Table 8-1 an `other` action is (workspace spec 079, decision A5): its kind, the attack of the
 * weapon strung or loaded (null when not given) and the AP it takes.
 */
export interface ActionOther {
  kind: OtherActionKind;
  attackName: string | null;
  ap: number;
}

/**
 * Workspace spec 079, decision A6 (§9.7 Firing into Melee): the second attack of a ranged attack that missed, against a
 * combatant that gave cover, declared from the `stray-shot` alert of the attacker.
 */
export interface ActionStrayShot {
  alertId: string;
  triggerActionId: string;
  attackName: string;
  targetActorId: string;
}

/** What an `aim` action aims at (Sharpshooter, workspace spec 076, decision B6): the foe, with that ranged weapon. */
export interface ActionAim {
  targetActorId: string;
  itemId: string;
}

/** §9.6 Parrying (workspace spec 079, decision A2): the DB of a parry toward the flank or the rear. */
const PARRY_POSITIONAL_PENALTIES: Record<'flank' | 'rear', number> = { flank: -30, rear: -70 };

/** Table 9-7c: OB penalty of a protector by where it stands. */
const PROTECT_PENALTIES: Record<ProtectPosition, number> = {
  protector_between: -25,
  defender_between: -100,
  other: -50,
};

export interface ActionProps {
  id: string;
  gameId: string;
  actorId: string;
  round: number;
  actionType: ActionType;
  freeAction: boolean;
  phaseStart: number;
  phaseEnd: number | null;
  status: ActionStatus;
  actionPoints: number | null;
  movement: ActionMovement | null;
  attacks: ActionAttack[] | null;
  parries: ActionParry[] | null;
  maneuver: ActionManeuver | null;
  fatigue: number | null;
  description: string | null;
  /** How the action is resolved. Missing in actions stored before spec 011 (their AP come from their phases). */
  resolution?: ActionResolution | null;
  /** AP range of the action when it is not the one of its type: the maneuver's skill, standing up with Acrobatics. */
  apRange?: ManeuverActionPoints | null;
  /** Action of the previous round this one continues (open rounds, multi-round actions or held ones; spec 011, §5). */
  continuesActionId?: string | null;
  /** AP the continued action had at the end of its round: they count toward this one's AP. */
  carriedAp?: number | null;
  retroactive?: boolean;
  /** The spell of a `cast_spell` action (spec 030). */
  spell?: ActionSpell | null;
  /** Actors who cannot parry or protect against the attacks, and why (spec 051). */
  parryExclusions?: ParryExclusion[] | null;
  /** The procedure of a `medical` action (workspace spec 068). */
  medical?: ActionMedical | null;
  /** The item of a `use_item` action (workspace spec 068). */
  useItem?: ActionUseItem | null;
  /** The reaction of an attack forced as `reaction` (workspace spec 076). */
  reaction?: ActionReaction | null;
  /** The weapon of a `draw_and_load` action (workspace spec 076). */
  drawAndLoad?: ActionDrawAndLoad | null;
  /** The foe and weapon of an `aim` action (workspace spec 076). */
  aim?: ActionAim | null;
  /** The fixed-cost subtype of an `other` action (workspace spec 079). */
  otherAction?: ActionOther | null;
  /** The stray shot an attack forced as `stray-shot` comes from (workspace spec 079). */
  strayShot?: ActionStrayShot | null;
  owner: string;
  createdAt: Date;
  updatedAt: Date | null;
}

export class Action extends BaseAggregateRoot<ActionProps> {
  private constructor(
    public readonly id: string,
    public readonly gameId: string,
    public readonly actorId: string,
    public readonly round: number,
    public readonly actionType: ActionType,
    public readonly freeAction: boolean,
    public phaseStart: number,
    public phaseEnd: number | null,
    public status: ActionStatus,
    public actionPoints: number | null,
    public movement: ActionMovement | null,
    public attacks: ActionAttack[] | null,
    public parries: ActionParry[] | null,
    public maneuver: ActionManeuver | null,
    public fatigue: number | null,
    public description: string | null,
    public owner: string,
    public readonly createdAt: Date,
    public updatedAt: Date | null,
    public resolution: ActionResolution | null = null,
    public apRange: ManeuverActionPoints | null = null,
    public continuesActionId: string | null = null,
    public carriedAp: number | null = null,
    public spell: ActionSpell | null = null,
    public parryExclusions: ParryExclusion[] | null = null,
    public medical: ActionMedical | null = null,
    public useItem: ActionUseItem | null = null,
    public reaction: ActionReaction | null = null,
    public drawAndLoad: ActionDrawAndLoad | null = null,
    public aim: ActionAim | null = null,
    public otherAction: ActionOther | null = null,
    public strayShot: ActionStrayShot | null = null,
    public retroactive: boolean = false,
  ) {
    super(id);
  }

  /** AP and readiness computed for the response (see `refreshApState`); not stored. */
  apState?: ActionApState;

  /** Warnings of the declaration or resolution that did not need a confirmation (workspace spec 068); not stored. */
  warnings?: ActionWarning[];

  static create(
    gameId: string,
    actorId: string,
    round: number,
    actionType: ActionType,
    freeAction: boolean,
    phaseStart: number,
    maneuver: ActionManeuver | null,
    description: string | null,
    owner: string,
    resolution: ActionResolution = ActionResolution.normal(),
    apRange: ManeuverActionPoints | null = null,
  ) {
    const action = new Action(
      randomUUID(),
      gameId,
      actorId,
      round,
      actionType,
      freeAction,
      phaseStart,
      null,
      'declared',
      null,
      null,
      null,
      null,
      maneuver,
      null,
      description,
      owner,
      new Date(),
      null,
      resolution,
      apRange,
    );
    action.apply(new ActionCreatedEvent(action));
    return action;
  }

  static fromProps(props: ActionProps): Action {
    return new Action(
      props.id,
      props.gameId,
      props.actorId,
      props.round,
      props.actionType,
      props.freeAction,
      props.phaseStart,
      props.phaseEnd,
      props.status,
      props.actionPoints,
      props.movement,
      props.attacks,
      props.parries,
      props.maneuver,
      props.fatigue,
      props.description,
      props.owner,
      props.createdAt,
      props.updatedAt,
      props.resolution ?? null,
      props.apRange ?? null,
      props.continuesActionId ?? null,
      props.carriedAp ?? null,
      props.spell ?? null,
      props.parryExclusions ?? null,
      props.medical ?? null,
      props.useItem ?? null,
      props.reaction ?? null,
      props.drawAndLoad ?? null,
      props.aim ?? null,
      props.otherAction ?? null,
      props.strayShot ?? null,
      props.retroactive ?? false,
    );
  }

  /**
   * The continuation of an action still open when its round ends (spec 011, §5): same type, data and resolution, in
   * the new round from phase 1, with the AP the action had (`carriedAp`). A held action goes on held; any other, declared,
   * and it takes 1 AP of phase 1 when that phase starts.
   */
  static continuationOf(previous: Action, round: number, carriedAp: number): Action {
    const action = new Action(
      randomUUID(),
      previous.gameId,
      previous.actorId,
      round,
      previous.actionType,
      previous.freeAction,
      1,
      null,
      previous.status === 'held' ? 'held' : 'declared',
      carriedAp,
      previous.movement ? structuredClone(previous.movement) : null,
      previous.attacks ? structuredClone(previous.attacks) : null,
      previous.parries ? structuredClone(previous.parries) : null,
      previous.maneuver ? structuredClone(previous.maneuver) : null,
      null,
      previous.description,
      previous.owner,
      new Date(),
      null,
      previous.effectiveResolution(),
      previous.apRange ? { ...previous.apRange } : null,
      previous.id,
      carriedAp,
      previous.spell ? structuredClone(previous.spell) : null,
      null,
      previous.medical ? structuredClone(previous.medical) : null,
      previous.useItem ? structuredClone(previous.useItem) : null,
      previous.reaction ? { ...previous.reaction } : null,
      previous.drawAndLoad ? { ...previous.drawAndLoad } : null,
      previous.aim ? { ...previous.aim } : null,
      previous.otherAction ? { ...previous.otherAction } : null,
      previous.strayShot ? { ...previous.strayShot } : null,
    );
    action.apply(new ActionCreatedEvent(action));
    return action;
  }

  prepare() {
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack') {
      throw new Error('Action is not an attack');
    }
    if (this.status !== 'declared') {
      throw new Error('Action is not in a preparable state');
    }
  }

  /** The action spends an AP in the phase: it is not free, it started and it was not over before the phase. */
  spendsApInPhase(phase: number): boolean {
    if (this.freeAction || this.phaseStart > phase) {
      return false;
    }
    return this.phaseEnd === null || this.phaseEnd === undefined || this.phaseEnd >= phase;
  }

  /**
   * AP an actor spent in an action phase, from its actions of the round: 1 when an action spans the phase (an action
   * still in progress counts), 0 otherwise. One action phase gives one AP (§8.3 Action Phases).
   */
  static spentApInPhase(actions: Action[], phase: number): number {
    return actions.some(action => action.spendsApInPhase(phase)) ? 1 : 0;
  }

  /** As `spentApInPhase`, counting only the actions already completed in the phase. */
  static completedApInPhase(actions: Action[], phase: number): number {
    return actions.some(action => action.status === 'completed' && action.phaseEnd === phase && action.spendsApInPhase(phase)) ? 1 : 0;
  }

  // --- Action points: ledger, profile, readiness and declaration (spec 011) ---

  isAttack(): boolean {
    return this.actionType === 'melee_attack' || this.actionType === 'ranged_attack';
  }

  /** Stored before spec 011: without a resolution, its AP come from the phases it spans when the ledger has none. */
  isLegacy(): boolean {
    return this.resolution === null || this.resolution === undefined;
  }

  /** A free attack stored before spec 011: it is read as forced by the game master with the full AP (§6). */
  isLegacyFreeAttack(): boolean {
    return this.freeAction && this.isAttack();
  }

  /** The resolution, reading a legacy free attack as forced by the game master. */
  effectiveResolution(): ActionResolution {
    if (this.resolution) {
      return this.resolution;
    }
    return this.isLegacyFreeAttack() ? ActionResolution.forced('gm') : ActionResolution.normal();
  }

  isForced(): boolean {
    return this.effectiveResolution().mode === 'forced';
  }

  /** The attack takes the AP penalty: not an instantaneous or legacy free action, nor forced by an effect or a reaction. */
  takesApPenalty(): boolean {
    return !this.freeAction && !isApFreeReason(this.effectiveResolution().reason);
  }

  /** An attack of a reaction talent (workspace spec 076): its OB is not reduced by the parries of the round. */
  isReaction(): boolean {
    return !!this.reaction && this.effectiveResolution().reason === 'reaction';
  }

  /**
   * One of the instantaneous actions of the round that the free ones are counted from: not an attack, nor an action of
   * 0 AP by its profile (a draw with Quickdraw, workspace spec 076).
   */
  countsAsInstant(): boolean {
    // Workspace spec 081, decision 8: a dash takes the instantaneous action too.
    if (this.isDash()) return true;
    return this.freeAction && !this.isAttack() && !this.isFreeMovement() && !(this.apRange && this.apRange.max === 0);
  }

  /** A normal movement at dash pace (Core Law §8.2; workspace spec 081, decision 8). */
  isDash(): boolean {
    return this.actionType === 'movement' && !this.freeAction && this.movement?.modifiers?.pace === 'dash';
  }

  /**
   * Free movement (Core Law §8.2; workspace spec 080, decision 1): a movement made while taking other actions, up to run.
   * It never costs AP nor counts as the instantaneous action of the round.
   */
  isFreeMovement(): boolean {
    return this.actionType === 'movement' && this.freeAction;
  }

  /**
   * An open action that takes 1 AP of each new phase (spec 011, §5): declared, not instantaneous nor forced. Legacy
   * actions are left out: their ledger is filled from the phases they span.
   */
  carriesOnPhaseChange(): boolean {
    return this.status === 'declared' && !this.freeAction && !this.isForced() && !this.isLegacy();
  }

  /**
   * Takes 1 AP of `phase` for the open action when the phase starts (spec 011, §5): spent if the phase has free
   * capacity, else recorded as `lost` (the action does not advance). Nothing when the action already has an entry in
   * the phase, so it can run again. Returns the entry kind recorded, or undefined.
   */
  advanceToPhase(actorRound: ActorRound, phase: number): 'spent' | 'lost' | undefined {
    if (!this.carriesOnPhaseChange() || phase < this.phaseStart || actorRound.ledgerOf(this.id).some(entry => entry.phase === phase)) {
      return undefined;
    }
    const kind = actorRound.freeCapacity(phase) > 0 ? 'spent' : 'lost';
    actorRound.spend(phase, this.id, 1, kind, this.isConcentrable());
    this.actionPoints = this.apOf(actorRound, phase);
    this.updatedAt = new Date();
    return kind;
  }

  /**
   * What happens to the action when its round ends (spec 011, §5), with the open rounds option of the game:
   * - `none`: it is closed or under resolution, nothing to do;
   * - `expired`: an instantaneous action, or an open one without open rounds that is not multi-round;
   * - `carried`: it goes on in the next round (open rounds, a multi-round profile, or held).
   * An actor that cannot act any more is handled by the caller (the action is interrupted).
   */
  roundEndOutcome(openRounds: boolean): 'none' | 'expired' | 'carried' {
    if (this.status !== 'declared' && this.status !== 'held') {
      return 'none';
    }
    if (this.freeAction) {
      return 'expired';
    }
    if (this.status === 'held' || openRounds || this.apProfile().multiRound) {
      return 'carried';
    }
    return 'expired';
  }

  /**
   * Its AP count half while the actor concentrates on something else (workspace spec 077, decision A2.2). A movement
   * keeps its AP and halves its BMR instead (decision A2.3).
   */
  isConcentrable(): boolean {
    return this.actionType !== 'movement';
  }

  /** Over in its round: completed, interrupted, expired or carried to the next one. */
  isClosed(): boolean {
    return CLOSED_ACTION_STATUSES.includes(this.status);
  }

  /**
   * AP range of the action (spec 011, §3): the stored one (maneuver skill, standing up with Acrobatics) or its type's.
   * An instantaneous action can be resolved without AP.
   */
  apProfile(): ActionApProfile {
    let profile: ActionApProfile;
    if (this.actionType === 'other' && this.otherAction) {
      profile = ActionApProfile.fixed(this.otherAction.ap);
    } else if (this.apRange && this.actionType === 'maneuver') {
      profile = ActionApProfile.forManeuver(this.apRange);
    } else if (this.apRange) {
      profile = new ActionApProfile(this.apRange.min, this.apRange.max, ActionApProfile.forAction(this.actionType).penaltyPerMissing);
    } else {
      profile = ActionApProfile.forAction(this.actionType);
    }
    // Workspace spec 080 (Core Law §8.2): a free movement never takes AP
    if (this.isFreeMovement()) {
      return new ActionApProfile(0, 0, 0);
    }
    if (this.freeAction && !this.isAttack()) {
      return new ActionApProfile(0, profile.max, profile.penaltyPerMissing, profile.multiRound);
    }
    return profile;
  }

  /**
   * AP spent on the action: the ones carried from the previous round (a continuation) plus its `spent` and `instant`
   * entries in the ledger of its actor round. A legacy free attack
   * has the full AP of its profile. A legacy action without entries counts 1 AP per phase it spans (up to the current
   * phase while open), or its stored AP once resolved; an instantaneous legacy action, none.
   */
  apOf(actorRound: ActorRound | null | undefined, currentPhase?: number | null): number {
    if (this.isLegacyFreeAttack()) {
      return this.apProfile().max;
    }
    const carried = this.carriedAp ?? 0;
    if (actorRound && actorRound.ledgerOf(this.id).length > 0) {
      return carried + actorRound.spentByAction(this.id);
    }
    if (!this.isLegacy() || this.freeAction) {
      return carried;
    }
    if (this.actionPoints !== null && this.actionPoints !== undefined && this.status !== 'declared' && this.status !== 'held') {
      return this.actionPoints;
    }
    const end = Math.min(this.phaseEnd ?? currentPhase ?? this.phaseStart, ACTION_PHASES);
    return Math.max(0, end - this.phaseStart + 1);
  }

  /**
   * Readiness of the action (spec 011, §4) with the AP it has now and the capacity its actor has left from
   * `currentPhase` (null or past phase 4 outside the action phases: no capacity left).
   *
   * Below its minimum, the action is `blocked` while it can still get there and `unreachable` when it cannot. It can
   * get there with the capacity left in the round or, with `openRounds` (the game option, on by default) or a
   * multi-round profile, in the next round, where it goes on (§5). It is `unreachable` anyway when the actor cannot act
   * (dead, dying, unconscious or without AP this round): it will be interrupted.
   */
  readiness(actorRound: ActorRound | null | undefined, currentPhase: number | null | undefined, openRounds = true): ActionApState {
    const byStatus = this.readinessByStatus();
    const actionPoints = this.apOf(actorRound, currentPhase);
    if (byStatus === 'done' || byStatus === 'in-resolution') {
      return { actionPoints, readiness: byStatus, readinessPenalty: null };
    }
    const profile = this.apProfile();
    const resolution = this.effectiveResolution();
    if (resolution.mode === 'forced') {
      const penalty = isApFreeReason(resolution.reason) ? 0 : profile.penaltyFor(actionPoints);
      return { actionPoints, readiness: byStatus ?? (penalty === 0 ? 'optimal' : 'ready'), readinessPenalty: penalty };
    }
    // A free action (an instantaneous spell...) takes no AP penalty, as its resolution does not apply one.
    if (actionPoints >= profile.max || !this.takesApPenalty()) {
      return { actionPoints, readiness: byStatus ?? 'optimal', readinessPenalty: 0 };
    }
    if (profile.reachesMin(actionPoints)) {
      return { actionPoints, readiness: byStatus ?? 'ready', readinessPenalty: profile.penaltyFor(actionPoints) };
    }
    if (byStatus) {
      return { actionPoints, readiness: byStatus, readinessPenalty: null };
    }
    if (actorRound && !actorRound.canAct()) {
      return { actionPoints, readiness: 'unreachable', readinessPenalty: null };
    }
    if (openRounds || profile.multiRound) {
      return { actionPoints, readiness: 'blocked', readinessPenalty: null };
    }
    const phase = currentPhase ?? ACTION_PHASES + 1;
    // Workspace spec 077, decision A2.2: concentrating, the AP left count half for the action.
    const capacityLeft = actorRound && phase <= ACTION_PHASES ? actorRound.remainingCapacity(phase) : 0;
    const left = actorRound && this.isConcentrable() ? Math.floor(capacityLeft / actorRound.costMultiplier()) : capacityLeft;
    return { actionPoints, readiness: actionPoints + left >= profile.min ? 'blocked' : 'unreachable', readinessPenalty: null };
  }

  /** Readiness that only depends on the status: held, under resolution or done (undefined otherwise). */
  readinessByStatus(): ActionReadiness | undefined {
    if (this.isClosed()) {
      return 'done';
    }
    if (this.status === 'held') {
      return 'held';
    }
    if (IN_RESOLUTION_ACTION_STATUSES.includes(this.status)) {
      return 'in-resolution';
    }
    return undefined;
  }

  /** Computes the AP and readiness of the response, and keeps `actionPoints` in step with the ledger. */
  refreshApState(actorRound: ActorRound | null | undefined, currentPhase: number | null | undefined, openRounds = true): ActionApState {
    this.apState = this.readiness(actorRound, currentPhase, openRounds);
    if (actorRound) {
      this.actionPoints = this.apState.actionPoints;
    }
    return this.apState;
  }

  /**
   * A step that fixes the result (preparing an attack, resolving a maneuver or movement, completing a simple action)
   * needs the minimum AP of the action, unless it is forced (spec 011, §4).
   */
  checkResolvable(actorRound: ActorRound, currentPhase: number): void {
    if (this.isClosed()) {
      throw new ValidationError(`Action ${this.id} is already ${this.status}`, 'err-action-closed');
    }
    if (this.isForced()) {
      return;
    }
    const state = this.readiness(actorRound, currentPhase);
    if (state.readiness === 'blocked' || state.readiness === 'unreachable') {
      const min = this.apProfile().min;
      throw new ValidationError(
        `The action has ${state.actionPoints} action points, below the ${min} it needs`,
        'err-action-points-below-min',
      );
    }
  }

  /**
   * A legacy action without ledger entries gets them from the phases it spans up to `upToPhase`, before the ledger
   * changes for it. Returns whether the ledger changed.
   */
  fillLegacyLedger(actorRound: ActorRound, upToPhase: number): boolean {
    if (!this.isLegacy() || this.freeAction || actorRound.ledgerOf(this.id).length > 0 || upToPhase < this.phaseStart) {
      return false;
    }
    const before = actorRound.apLedger.length;
    actorRound.fillLedgerFromActions([this], upToPhase);
    return actorRound.apLedger.length !== before;
  }

  /**
   * Ends the action (completed, interrupted, or expired or carried at the end of the round): its AP and phases come
   * from the ledger; `phaseEnd` is the last phase it spent AP in, or when it spent none, the current phase (completed)
   * or its first one.
   */
  close(
    actorRound: ActorRound | null | undefined,
    currentPhase: number,
    status: 'completed' | 'interrupted' | 'expired' | 'carried' = 'completed',
  ): void {
    const entries = actorRound ? actorRound.ledgerOf(this.id).filter(entry => entry.kind !== 'lost') : [];
    this.actionPoints = this.apOf(actorRound, currentPhase);
    if (entries.length > 0) {
      this.phaseStart = Math.min(...entries.map(entry => entry.phase));
      this.phaseEnd = Math.max(...entries.map(entry => entry.phase));
    } else {
      this.phaseEnd = status === 'completed' ? Math.max(this.phaseStart, currentPhase) : this.phaseStart;
    }
    // Workspace spec 080, decision 3: a free movement spans every phase up to the one it is resolved in (its distance
    // too), so the actions it overlaps take its pace.
    if (status === 'completed' && this.isFreeMovement()) {
      this.phaseEnd = Math.max(this.phaseEnd ?? this.phaseStart, Math.min(currentPhase, ACTION_PHASES));
    }
    this.status = status;
    this.updatedAt = new Date();
  }

  /** `PATCH /spend-ap`: one more AP of the current phase on the open action (spec 011, §2). */
  spendExtraAp(actorRound: ActorRound, currentPhase: number): void {
    if (this.status !== 'declared') {
      throw new ValidationError(`Only a declared action can take more action points, not a ${this.status} one`, 'err-action-not-open');
    }
    if (this.freeAction) {
      throw new ValidationError('An instantaneous action takes no more action points', 'err-action-instant');
    }
    this.fillLegacyLedger(actorRound, currentPhase);
    actorRound.spend(currentPhase, this.id, 1, 'spent', this.isConcentrable());
    this.actionPoints = this.apOf(actorRound, currentPhase);
    this.updatedAt = new Date();
  }

  /** `PATCH /hold`: the game master holds an action that has its maximum AP, to trigger it later (spec 011, §4). */
  hold(actorRound: ActorRound, currentPhase: number): void {
    if (this.status !== 'declared') {
      throw new ValidationError(`Only a declared action can be held, not a ${this.status} one`, 'err-action-not-open');
    }
    const actionPoints = this.apOf(actorRound, currentPhase);
    if (actionPoints < this.apProfile().max) {
      throw new ValidationError(
        `An action is held with its maximum action points (${this.apProfile().max}), it has ${actionPoints}`,
        'err-action-hold-below-max',
      );
    }
    this.actionPoints = actionPoints;
    this.status = 'held';
    this.updatedAt = new Date();
  }

  /**
   * `PATCH /force` (spec 011, §6): the action is resolved out of its turn. A withdrawal or passing through needs an AP
   * already spent and takes the next free AP of the actor: of the current phase if it has one, else of the next phase
   * with capacity. An effect takes none and the game master keeps the ones spent.
   */
  force(actorRound: ActorRound, currentPhase: number, reason: ForceReason, note?: string): void {
    if (this.status !== 'declared' && this.status !== 'held') {
      throw new ValidationError(`Only an open action can be forced, not a ${this.status} one`, 'err-action-not-open');
    }
    if (reason === 'reaction' || reason === 'stray-shot') {
      throw new ValidationError(
        `A ${reason} is declared as a new forced attack (workspace specs 076, 079)`,
        'err-action-force-invalid-reason',
      );
    }
    const resolution = ActionResolution.forced(reason, note);
    if (resolution.apSource === 'next-phase') {
      if (this.apOf(actorRound, currentPhase) < 1) {
        throw new ValidationError(`A ${reason} needs an action point already spent on the action`, 'err-action-force-needs-ap');
      }
      this.fillLegacyLedger(actorRound, currentPhase);
      const phase = Action.nextFreePhase(actorRound, currentPhase);
      if (phase === undefined) {
        throw new ValidationError('The actor has no action points left this round', 'err-action-points-exceeded');
      }
      actorRound.spend(phase, this.id, 1, 'spent', this.isConcentrable());
    }
    this.resolution = resolution;
    this.actionPoints = this.apOf(actorRound, currentPhase);
    this.updatedAt = new Date();
  }

  /** First phase from `fromPhase` with free capacity. */
  private static nextFreePhase(actorRound: ActorRound, fromPhase: number): number | undefined {
    for (let phase = Math.max(1, fromPhase); phase <= ACTION_PHASES; phase++) {
      if (actorRound.freeCapacity(phase) > 0) {
        return phase;
      }
    }
    return undefined;
  }

  /**
   * Checks a new action of an actor against its round and says what it does to it (§8.1, §8.3, Table 8-1; spec 011,
   * §2 and §6).
   *
   * - A flatfooted actor declares nothing. An attack is never instantaneous.
   * - A normal action starts in the current phase, which must have capacity (lost to surprise, Hold Kind…).
   * - The first instantaneous action of the round takes 0 AP (the first two with Quick Action, but never a second spell or
   *   dodge); the next ones 1 AP of free capacity. An action of 0 AP by its profile (Quickdraw) takes none and is not
   *   counted (workspace spec 076, decisions B4-B5).
   * - Any other action takes 1 AP of free capacity of the phase, and interrupts the open action of the actor (its AP
   *   stay spent), except when it is a movement or the open action is a melee attack the actor parried with.
   * - A forced action (an effect, the game master) takes no AP and interrupts nothing; a withdrawal or passing through
   *   needs an action already under way.
   *
   * `actions` are the actor's actions of the round; `roundActions` every action of the round, to find its parries.
   */
  static checkDeclaration(
    actorRound: ActorRound,
    actions: Action[],
    request: DeclarationRequest,
    currentPhase: number,
    roundActions: Action[] = actions,
  ): DeclarationPlan {
    if (request.retroactive && request.forced) {
      throw new ValidationError('A forced action starts in the current phase', 'err-action-invalid-phase');
    }
    const plan = Action.planDeclaration(actorRound, actions, request, currentPhase, roundActions);
    if (request.retroactive) {
      Action.checkRetroactive(actorRound, request.phaseStart, plan, currentPhase);
    }
    return plan;
  }

  /**
   * Workspace spec 089: a declaration in a past phase changes nothing else of the round, so it cannot interrupt an open
   * action, and an action that takes AP needs one free in every phase it would have run through up to the current one.
   */
  private static checkRetroactive(actorRound: ActorRound, phaseStart: number, plan: DeclarationPlan, currentPhase: number): void {
    if (plan.interrupted.length > 0 || (plan.released ?? []).length > 0) {
      throw new ValidationError('The actor has an open action: resolve or cancel it first', 'err-action-retroactive-open-action');
    }
    if (plan.spend?.kind !== 'spent') {
      return;
    }
    for (let phase = phaseStart; phase <= currentPhase; phase++) {
      if (actorRound.freeCapacity(phase) < 1) {
        throw new ValidationError(`The actor has no action points left in phase ${phase}`, 'err-action-retroactive-no-ap');
      }
    }
  }

  private static planDeclaration(
    actorRound: ActorRound,
    actions: Action[],
    request: DeclarationRequest,
    currentPhase: number,
    roundActions: Action[],
  ): DeclarationPlan {
    const attack = request.actionType === 'melee_attack' || request.actionType === 'ranged_attack';
    if (request.freeAction && attack) {
      throw new ValidationError('An attack cannot be an instantaneous action', 'err-action-free-not-allowed');
    }
    if (request.forced) {
      if (ActionResolution.apSourceOf(request.forced) === 'next-phase') {
        throw new ValidationError(`A new action cannot be forced as a ${request.forced}`, 'err-action-force-invalid-reason');
      }
      if (request.forced === 'reaction' && !attack) {
        throw new ValidationError('A reaction is an attack (workspace spec 076)', 'err-reaction-invalid-action');
      }
      if (request.forced === 'stray-shot' && request.actionType !== 'ranged_attack') {
        throw new ValidationError('A stray shot is a ranged attack (workspace spec 079)', 'err-stray-shot-invalid');
      }
      return { spend: null, interrupted: [] };
    }
    if (attack && actorRound.isFearBlockingAttacks()) {
      throw new ValidationError('A routed or broken actor cannot attack (workspace spec 022)', 'err-action-fear', {
        state: actorRound.fearEffect()?.status ?? null,
      });
    }
    if (attack && actorRound.isAttackForbidden()) {
      throw new ValidationError('The actor cannot attack this round (workspace spec 034)', 'err-action-cannot-attack');
    }
    if (actorRound.hasEffect('flatfooted')) {
      throw new ValidationError('A flatfooted actor cannot declare actions this round', 'err-action-flatfooted');
    }
    // Workspace spec 077, decision A2.4: with two foci the actor only moves (at creeping pace, checked when it resolves).
    if (request.actionType !== 'movement' && actorRound.isDoubleConcentrating()) {
      throw new ValidationError('An actor concentrating on two things only moves at creeping pace', 'err-action-double-concentration');
    }
    const phase = request.phaseStart;
    if (
      !Number.isInteger(phase) ||
      phase < 1 ||
      phase > ACTION_PHASES ||
      (request.retroactive ? phase >= currentPhase : phase !== currentPhase)
    ) {
      throw new ValidationError(
        `An action is declared in the current phase (${currentPhase}), not in ${phase}`,
        'err-action-invalid-phase',
      );
    }
    if (actorRound.capacityOf(phase) === 0) {
      throw new ValidationError(`The actor has no action points in phase ${phase}`, 'err-action-surprised-phase');
    }
    // Workspace spec 068, decision 4: an action that takes AP interrupts a medical action, whose AP of the phase go back
    const medical = actions.filter(action => action.actionType === 'medical' && action.isInterruptible());
    const releasable = medical.filter(action =>
      actorRound.ledgerOf(action.id).some(entry => entry.phase === phase && entry.kind === 'spent'),
    );
    // Workspace spec 080, decision 1: a free movement is not one of the instantaneous actions either.
    if (request.zeroCost || (request.freeAction && request.actionType === 'movement')) {
      Action.checkFearDeclaration(actorRound, request, 0);
      return { spend: { phase, ap: 0, kind: 'instant' }, interrupted: [] };
    }
    if (request.freeAction) {
      const instants = actions.filter(action => action.countsAsInstant()).length;
      if (instants < Action.freeInstantsFor(actorRound, request.actionType)) {
        Action.checkFearDeclaration(actorRound, request, 0);
        return { spend: { phase, ap: 0, kind: 'instant' }, interrupted: [] };
      }
      Action.checkFearDeclaration(actorRound, request, 1);
      Action.checkDashTaken(actions, request);
      if (actorRound.freeCapacity(phase) + releasable.length < 1) {
        throw new ValidationError(`The actor has no action points left in phase ${phase}`, 'err-action-points-exceeded');
      }
      const released = actorRound.freeCapacity(phase) < 1 ? releasable.slice(0, 1) : [];
      return {
        spend: { phase, ap: 1, kind: 'instant' },
        interrupted: medical,
        ...(released.length > 0 ? { released: released.map(action => action.id) } : {}),
      };
    }
    Action.checkFearDeclaration(actorRound, request, 1);
    Action.checkDashTaken(actions, request);
    const canRelease = request.actionType !== 'movement';
    if (actorRound.freeCapacity(phase) + (canRelease ? releasable.length : 0) < 1) {
      throw new ValidationError(`The actor has no action points left in phase ${phase}`, 'err-action-points-exceeded');
    }
    const released = canRelease && actorRound.freeCapacity(phase) < 1 ? releasable.slice(0, 1).map(action => action.id) : [];
    const interrupted = request.actionType === 'movement' ? [] : actions.filter(action => action.isInterruptible());
    const parried = interrupted.find(action => Action.parriedWith(action, roundActions));
    if (parried) {
      throw new ValidationError(
        `The actor parried with the melee attack ${parried.id}: it has to complete it first`,
        'err-action-must-complete-parried',
      );
    }
    return { spend: { phase, ap: 1, kind: 'spent' }, interrupted, ...(released.length > 0 ? { released } : {}) };
  }

  /**
   * Instantaneous actions of the round at 0 AP (workspace spec 076, decision B5): 2 with Quick Action, except for a spell
   * or a dodge, which never take the second one; 1 otherwise.
   */
  static freeInstantsFor(actorRound: ActorRound, actionType: ActionType): number {
    const quick = ActorRoundTrait.tierOf(actorRound.traits, QUICK_ACTION) > 0;
    return quick && actionType !== 'cast_spell' && actionType !== 'dodge' ? QUICK_ACTION_FREE_INSTANTS : FREE_INSTANTS;
  }

  /** Workspace spec 081, decision 8: a dash takes every AP of the round, so nothing but movement comes after it. */
  private static checkDashTaken(actions: Action[], request: DeclarationRequest): void {
    if (request.actionType !== 'movement' && actions.some(action => action.isDash())) {
      throw new ValidationError('The actor dashed this round: its AP only go to movement', 'err-dash-requirements', {
        reason: 'dash-taken',
      });
    }
  }

  /**
   * What a fear state lets the actor declare (workspace spec 068, decision 14; `err-action-fear` with `details.state`):
   * routed and broken actors only move, dodge or take actions of 0 AP. The pace limits and the warnings of balk and
   * retreat are checked when the movement or the charge is resolved.
   */
  static checkFearDeclaration(actorRound: ActorRound, request: DeclarationRequest, ap: number): void {
    if (!actorRound.isFearBlockingAttacks()) {
      return;
    }
    const allowed = request.actionType === 'movement' || request.actionType === 'dodge' || (request.freeAction && ap === 0);
    if (!allowed) {
      const state = actorRound.fearEffect()?.status ?? null;
      throw new ValidationError(`A ${state} actor only moves, dodges or takes actions of 0 AP (workspace spec 068)`, 'err-action-fear', {
        state,
      });
    }
  }

  /**
   * A declaration that exerts the actor and reopens a completed pressure (workspace spec 068, decision 5): an attack or
   * a maneuver. A movement exerts above walking pace, checked when it is resolved.
   */
  static isExertion(actionType: ActionType): boolean {
    return actionType === 'melee_attack' || actionType === 'ranged_attack' || actionType === 'maneuver';
  }

  /**
   * An action with effort for the total penalties of -100 or worse (§9.8 Penalties; workspace spec 079, decision A3):
   * movement, attacks, spells, physical maneuvers, standing up, a full dodge, and dropping prone or mounting.
   */
  static isEffort(actionType: ActionType, otherKind?: OtherActionKind | null): boolean {
    const effort: ActionType[] = ['melee_attack', 'ranged_attack', 'maneuver', 'movement', 'cast_spell', 'stand_up', 'dodge'];
    return effort.includes(actionType) || (actionType === 'other' && (otherKind === 'drop-prone' || otherKind === 'mount-dismount'));
  }

  /** An open action that a new one interrupts: declared, not instantaneous, forced nor a movement (spec 011, §2). */
  isInterruptible(): boolean {
    return this.status === 'declared' && !this.freeAction && this.actionType !== 'movement' && !this.isForced();
  }

  /**
   * The actor already parried with this melee attack (§8.3): some foe's attack of the round, updated since the melee
   * attack was declared, has a parry of the actor that is not carried over.
   */
  static parriedWith(action: Action, roundActions: Action[]): boolean {
    if (action.actionType !== 'melee_attack') {
      return false;
    }
    const since = new Date(action.createdAt).getTime();
    return roundActions.some(
      other =>
        other.id !== action.id &&
        other.actorId !== action.actorId &&
        new Date(other.updatedAt ?? other.createdAt).getTime() >= since &&
        (other.parries || []).some(parry => parry.actorId === action.actorId && parry.parry > 0 && !parry.carriedOver),
    );
  }

  /** Records on the actor round the AP of the new action and closes the actions it interrupts. */
  applyDeclaration(actorRound: ActorRound, plan: DeclarationPlan, currentPhase: number): void {
    (plan.released ?? []).forEach(actionId => actorRound.releaseActionPhase(actionId, currentPhase));
    plan.interrupted.forEach(action => {
      action.fillLegacyLedger(actorRound, currentPhase - 1);
      action.close(actorRound, currentPhase, 'interrupted');
    });
    if (plan.spend) {
      actorRound.spend(plan.spend.phase, this.id, plan.spend.ap, plan.spend.kind, this.isConcentrable());
    }
    // Workspace spec 089: what the phases already started would have taken from it had it been declared on time
    if (this.retroactive) {
      for (let phase = this.phaseStart + 1; phase <= currentPhase; phase++) {
        this.advanceToPhase(actorRound, phase);
      }
    }
    this.actionPoints = this.apOf(actorRound, currentPhase);
  }

  /** The attack uses the OB of the actor's round: not a spell, a reaction or a stray shot (workspace spec 082). */
  spendsRoundBo(): boolean {
    return this.actionType !== 'cast_spell' && !this.isReaction() && !this.strayShot;
  }

  /**
   * Workspace spec 082, decision 8: a parry of the actor lowers the OB of its prepared attacks that have not rolled yet
   * to what it has left. An action that has rolled has its OB reserved (workspace spec 083) and does not change.
   */
  lowerAttacksBo(currentBoOf: (attackName: string) => number): { attackName: string; from: number; to: number }[] {
    if (!this.spendsRoundBo() || !['prepared', 'parry', 'pending_roll'].includes(this.status)) {
      return [];
    }
    if ((this.attacks ?? []).some(attack => attack.roll?.roll)) {
      return [];
    }
    return (this.attacks ?? []).flatMap(attack => {
      const from = attack.modifiers.bo ?? 0;
      const to = Math.max(0, currentBoOf(attack.attackName));
      if (to >= from) {
        return [];
      }
      attack.modifiers.bo = to;
      const line = attack.calculated?.rollModifiers?.find(modifier => modifier.key === 'bo');
      if (attack.calculated && line) {
        line.value = to;
        attack.calculated.rollTotal = attack.calculated.rollModifiers.reduce((sum, modifier) => sum + modifier.value, 0);
      }
      return [{ attackName: attack.attackName, from, to }];
    });
  }

  /**
   * What the actor can give now to its parries in this action (workspace spec 083): the OB it committed elsewhere since
   * the action was prepared no longer counts. One carried over is fixed, already paid. Returns whether anything changed.
   */
  refreshParryAvailable(actorRound: ActorRound): boolean {
    const available = actorRound.getAvailableParry();
    const breakdown = actorRound.getParryBreakdown();
    let changed = false;
    (this.parries ?? [])
      .filter(parry => parry.actorId === actorRound.actorId && !parry.carriedOver)
      .forEach(parry => {
        const value = parry.parryType === 'protect' ? Math.max(0, available + (parry.penalty || 0)) : available;
        changed = changed || value !== parry.parryAvailable;
        parry.parryAvailable = value;
        parry.breakdown = breakdown && (parry.parryType === 'protect' ? { ...breakdown, protectPenalty: parry.penalty } : breakdown);
      });
    return changed;
  }

  /**
   * Workspace spec 084: whether a parry not declared yet needs the maneuver depends on the foes parried by now, not by
   * when the attack was prepared. One already declared keeps what it had. Returns whether anything changed.
   */
  refreshParryManeuvers(actorId: string, actions: Action[]): boolean {
    let changed = false;
    (this.parries ?? [])
      .filter(parry => parry.actorId === actorId && parry.parryType === 'parry' && !parry.carriedOver && !parry.parry)
      .forEach(parry => {
        const foes = Action.parriedFoes(actorId, actions, this.actorId).size;
        if ((parry.parryManeuver?.foes ?? 0) !== foes) {
          parry.parryManeuver = foes > 0 ? { required: true, foes, result: null, passed: null } : null;
          changed = true;
        }
      });
    return changed;
  }

  /** The same, for an action that still waits for the parries: one already declared keeps what it had to choose from. */
  refreshOpenParries(actorRound: ActorRound, actions: Action[]): boolean {
    const declared = (this.parries ?? []).some(parry => parry.actorId === actorRound.actorId && parry.parry > 0);
    if (this.status !== 'parry' || declared) {
      return false;
    }
    const available = this.refreshParryAvailable(actorRound);
    return this.refreshParryManeuvers(actorRound.actorId, actions) || available;
  }

  /**
   * Parry and protect options of the action's melee attacks, one per defender and per protector of each target.
   * A defender who already parried this attacker in an earlier action of the round keeps that parry, fixed and
   * already paid (§9.6 Parrying). A protector gives OB less the Table 9-7c penalty for its position, offset by its
   * Protect skill without turning into a bonus; it can protect without the skill (§9.7 Protecting Others).
   *
   * Workspace spec 079, decision A2: a defender attacked from its flank or rear keeps the position and its Reverse Strike
   * (`reverseStrikes`, by actor id) for the `parry-positional` modifier, and one that already parried other foes this
   * round needs a Combat Training maneuver to parry this one (`parryManeuver`), unless it parries this attacker again.
   */
  processParryOptions(
    actorRounds: ActorRound[],
    actions: Action[],
    phase: number,
    reverseStrikes: Map<string, number> = new Map(),
    maneuverSkills: Map<string, number> = new Map(),
    attacker?: ActorRound,
  ) {
    if (!this.attacks || this.attacks.length === 0) {
      return;
    }
    this.parries = [];
    this.parryExclusions = [];
    const exclude = (actor: ActorRound, targetActorId: string, parryType: ParryType, reason: string, params?: ModifierParams) => {
      const listed = this.parryExclusions!.some(
        e => e.actorId === actor.actorId && e.targetActorId === targetActorId && e.parryType === parryType,
      );
      if (!listed) this.parryExclusions!.push({ actorId: actor.actorId, targetActorId, parryType, reason, ...(params ? { params } : {}) });
    };
    // Why an actor cannot parry or protect at all: an effect, its last action is not a melee attack, or the attacker is
    // of the race of its Violent Prejudice (workspace spec 119)
    const blocked = (actor: ActorRound, targetActorId: string, parryType: ParryType, hatedRace?: boolean): boolean => {
      if (racialTraitApplies(actor, VIOLENT_PREJUDICE, attacker, hatedRace)) {
        exclude(actor, targetActorId, parryType, 'parry-violent-prejudice');
        return true;
      }
      const effect = actor.parryForbiddenBy();
      if (effect) {
        exclude(actor, targetActorId, parryType, 'parry-forbidden', { effect });
        return true;
      }
      if (!Action.canParry(actor.actorId, actions, phase)) {
        const last = Action.lastApAction(actor.actorId, actions, phase);
        exclude(actor, targetActorId, parryType, 'parry-last-action', last ? { actionType: last.actionType } : undefined);
        return true;
      }
      return false;
    };
    for (const attack of this.attacks) {
      if (attack.type !== 'melee') {
        continue;
      }
      const attackTarget = actorRounds.find(t => t.actorId === attack.modifiers.targetId)!;
      const hasParry = this.parries.some(p => p.actorId === attackTarget.actorId && p.parryType === 'parry');
      const parriesBefore = this.parries.length;
      if (!hasParry && !blocked(attackTarget, attackTarget.actorId, 'parry', attack.modifiers.violentPrejudice)) {
        const carried = this.findCarriedOverParry(attackTarget.actorId, actions);
        if (carried) {
          this.parries.push(
            new ActionParry(
              randomUUID(),
              attackTarget.actorId,
              attackTarget.actorId,
              'parry',
              carried.parry,
              carried.parry,
              undefined,
              undefined,
              true,
              carried.full || undefined,
            ),
          );
        } else {
          // The penalties of the defender cap its parry.
          const maxBo = attackTarget.getAvailableParry();
          const breakdown = attackTarget.getParryBreakdown();
          if (maxBo > 0) {
            this.parries.push(
              new ActionParry(
                randomUUID(),
                attackTarget.actorId,
                attackTarget.actorId,
                'parry',
                maxBo,
                0,
                undefined,
                undefined,
                undefined,
                undefined,
                breakdown,
              ),
            );
          } else {
            exclude(
              attackTarget,
              attackTarget.actorId,
              'parry',
              'parry-no-ob',
              breakdown && { bo: breakdown.bo, penalty: breakdown.penalty },
            );
          }
        }
        const added = this.parries.length > parriesBefore ? this.parries[this.parries.length - 1] : undefined;
        if (added) {
          added.positional = Action.parryPositional(attack.modifiers.positionalTarget, reverseStrikes.get(attackTarget.actorId) ?? 0);
          const foes = added.carriedOver ? 0 : Action.parriedFoes(attackTarget.actorId, actions, this.actorId).size;
          added.parryManeuver = foes > 0 ? { required: true, foes, result: null, passed: null } : null;
          added.maneuverSkill = maneuverSkills.get(attackTarget.actorId);
        }
      }
      for (const protectorId of attack.protectors || []) {
        const protector = actorRounds.find(t => t.actorId === protectorId)!;
        const duplicated = this.parries.some(
          p => p.actorId === protectorId && p.targetActorId === attackTarget.actorId && p.parryType === 'protect',
        );
        if (duplicated || blocked(protector, attackTarget.actorId, 'protect', attack.modifiers.violentPrejudice)) {
          continue;
        }
        const position = attack.protectorPositions?.[protectorId] ?? 'other';
        const penalty = Action.protectPenalty(position, protector.defense.protect || 0);
        const protectValue = Math.max(0, protector.getAvailableParry() + penalty);
        const breakdown = protector.getParryBreakdown();
        if (protectValue > 0) {
          this.parries.push(
            new ActionParry(
              randomUUID(),
              protector.actorId,
              attackTarget.actorId,
              'protect',
              protectValue,
              0,
              penalty,
              position,
              undefined,
              undefined,
              breakdown && { ...breakdown, protectPenalty: penalty },
            ),
          );
        } else {
          exclude(
            protector,
            attackTarget.actorId,
            'protect',
            'parry-no-ob',
            breakdown && { bo: breakdown.bo, penalty: breakdown.penalty, protectPenalty: penalty },
          );
        }
      }
    }
  }

  /** §9.6 Parrying: the positional penalty of a parry against a flank (-30) or rear (-70) attacker; null in front. */
  static parryPositional(position: string | null | undefined, reverseStrike: number): ParryPositional | null {
    if (position !== 'flank' && position !== 'rear') {
      return null;
    }
    return { position, penalty: PARRY_POSITIONAL_PENALTIES[position], reverseStrike: Math.max(0, reverseStrike) };
  }

  /**
   * Foes the defender parried this round with any OB (workspace spec 079, decision A2), other than `exceptActorId`: the
   * actors of the actions not interrupted nor expired with a parry of the defender for itself whose maneuver, if any,
   * passed.
   */
  static parriedFoes(defenderId: string, actions: Action[], exceptActorId: string): Set<string> {
    const foes = new Set<string>();
    actions
      .filter(action => action.actorId !== exceptActorId && action.status !== 'interrupted' && action.status !== 'expired')
      .filter(action =>
        (action.parries || []).some(
          parry =>
            parry.actorId === defenderId &&
            parry.targetActorId === defenderId &&
            parry.parryType === 'parry' &&
            (parry.parry || 0) > 0 &&
            (!parry.parryManeuver || parry.parryManeuver.passed === true),
        ),
      )
      .forEach(action => foes.add(action.actorId));
    return foes;
  }

  /** Table 9-7c penalty by the protector's position, offset by its Protect skill but never a bonus. */
  static protectPenalty(position: ProtectPosition, protectSkill: number): number {
    return Math.min(0, PROTECT_PENALTIES[position] + protectSkill);
  }

  /**
   * The actor can parry in this phase (§9.6 Parrying, §8.3): the last action it spent AP on, up to this phase, is a
   * melee attack, still in progress or completed. Movement does not interrupt the melee, and free actions spend no
   * AP.
   */
  static canParry(actorId: string, actions: Action[], phase: number): boolean {
    return Action.lastApAction(actorId, actions, phase)?.actionType === 'melee_attack';
  }

  /** The last action the actor spent AP on up to this phase (movement and free actions left out). */
  static lastApAction(actorId: string, actions: Action[], phase: number): Action | undefined {
    const lastPhase = (action: Action) => Math.min(action.phaseEnd ?? phase, phase);
    return actions
      .filter(a => a.actorId === actorId && !a.freeAction && a.actionType !== 'movement' && a.phaseStart <= phase)
      .sort((a, b) => lastPhase(b) - lastPhase(a) || b.phaseStart - a.phaseStart)[0];
  }

  /**
   * OB the defender already gave to parry this attacker in an earlier, applied action of the round (undefined if none),
   * and whether it was all the OB it had available then (spec 040).
   */
  private findCarriedOverParry(defenderId: string, actions: Action[]): { parry: number; full: boolean } | undefined {
    return actions
      .filter(a => a.id !== this.id && a.actorId === this.actorId && a.round === this.round && a.status === 'completed')
      .flatMap(a => a.parries || [])
      .filter(p => p.actorId === defenderId && p.targetActorId === defenderId && p.parryType === 'parry' && (p.parry || 0) > 0)
      .map(p => ({ parry: p.parry, full: p.carriedOver ? !!p.fullParry : p.parry >= p.parryAvailable }))
      .reduce<{ parry: number; full: boolean } | undefined>((max, p) => (!max || p.parry > max.parry ? p : max), undefined);
  }

  hasPendingAttackRolls(): boolean {
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack') {
      throw new ValidationError('Action is not an attack');
    }
    if (!this.attacks || this.attacks.length === 0) throw new ValidationError('Action has no attacks declared');
    return this.attacks.some(a => !a.roll || !a.roll.roll);
  }

  hasPendingCriticalRolls(): boolean {
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack') {
      throw new ValidationError('Action is not an attack');
    }
    if (!this.attacks || this.attacks.length === 0) throw new ValidationError('Action has no attacks declared');
    return this.attacks.some(attack => attack.results?.criticals?.some(critical => !critical.result));
  }

  hasPendingFumbleRolls(): boolean {
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack') {
      throw new ValidationError('Action is not an attack');
    }
    if (!this.attacks || this.attacks.length === 0) throw new ValidationError('Action has no attacks declared');
    return this.attacks.some(attack => attack.results?.fumble && !attack.roll?.fumbleRoll);
  }

  /**
   * Prepared attacks wait for the parries, when there are any to declare, and then for their rolls. An attack that
   * needs a Shield maneuver goes through the parry step even if nobody parries (workspace spec 077, decision A1.1).
   */
  markPrepared(): void {
    const parries = !!this.parries && this.parries.length > 0;
    this.status = parries || this.hasPendingShieldManeuvers() ? 'parry' : 'pending_roll';
  }

  /** Some attack waits for the Shield maneuver of its defender (workspace spec 077, decision A1.2). */
  hasPendingShieldManeuvers(): boolean {
    return (this.attacks ?? []).some(attack => isShieldManeuverPending(attack.shieldManeuver));
  }

  /**
   * Recomputes the status of every attack and derives the action's: `pending_roll` while any attack waits for a
   * roll (attack, critical or fumble), `completed` when all are applied, `pending_apply` otherwise.
   */
  refreshAttackStatuses(): void {
    if (!this.attacks || this.attacks.length === 0) {
      return;
    }
    this.attacks.forEach(attack => (attack.status = ActionAttack.calculateStatus(attack)));
    const statuses = this.attacks.map(attack => attack.status);
    if (statuses.every(status => status === 'completed')) {
      this.status = 'completed';
    } else if (statuses.some(status => status !== 'pending_apply' && status !== 'completed')) {
      this.status = 'pending_roll';
    } else {
      this.status = 'pending_apply';
    }
  }

  completeAttacks(): void {
    this.attacks?.forEach(attack => (attack.status = 'completed'));
    this.status = 'completed';
  }

  getAttackByName(attackName: string): ActionAttack {
    if (!this.attacks) throw new ValidationError('Action has no attacks declared');
    const result = this.attacks.find(a => a.attackName === attackName);
    if (!result) throw new ValidationError(`Attack ${attackName} not found in action ${this.id}`);
    return result;
  }

  checkValidParryDeclaration() {
    //this.checkValidAttack('in_progress');
  }

  checkValidRollDeclaration() {
    //this.checkValidAttack('in_progress');
  }

  checkValidCriticalRollDeclaration(attackName: string, criticalKey: string, roll: number) {
    //this.checkValidAttack('in_progress');
    if (!attackName) throw new ValidationError('Attack name is required');
    if (!criticalKey) throw new ValidationError('Critical key is required');
    if (!roll || roll < 1 || roll > 100) throw new ValidationError('Critical roll must be between 1 and 100');
    const attack = this.attacks!.find(a => a.attackName === attackName);
    if (!attack) throw new ValidationError(`Attack ${attackName} not found in action ${this.id}`);
    if (!attack.roll || !attack.roll.roll) {
      throw new ValidationError(`Main roll not found in attack ${attackName} of action ${this.id}`);
    }
    if (!attack.results?.criticals?.some(critical => critical.key === criticalKey)) {
      throw new ValidationError(`Critical ${criticalKey} not found in attack ${attackName} of action ${this.id}`);
    }
  }

  checkValidApplyResults() {
    const spellAttack = this.actionType === 'cast_spell' && !!this.spell?.attack && (this.attacks?.length ?? 0) > 0;
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack' && !spellAttack) {
      throw new ValidationError('Action is not an attack');
    }
    if (this.status === 'completed') {
      throw new ValidationError('Attack already completed');
    }
    // Spec 034: an attack is applied once prepared and with all its rolls made.
    if (!this.attacks || this.attacks.length === 0) {
      throw new ValidationError('The attack is not prepared', 'err-attack-not-prepared');
    }
    const pending = ['pending_attack_roll', 'pending_fumble_roll', 'pending_critical_roll'];
    if (this.attacks.some(attack => pending.includes(attack.status))) {
      throw new ValidationError('The attack has rolls pending', 'err-attack-pending-rolls');
    }
  }

  /**
   * Fatigue of the action: the one of its activity per AP, times `activityPoints` and the multiplier of the game. A
   * free movement takes no AP but it still tires (Core Law §5.5): its caller counts the phases it spans (spec 080).
   */
  processFatigue(fatigueMultiplier: number | null, activityPoints: number | null = this.actionPoints): void {
    if (this.actionPoints === null || this.actionPoints === undefined) {
      throw new Error('Action does not have action points defined');
    }
    let value: number | null = null;
    switch (this.actionType) {
      case 'movement':
        value = this.getMovementFatigue();
        break;
      case 'melee_attack':
      case 'ranged_attack':
        value = this.getCombatFatigue();
        break;
    }
    if (value) {
      value = (activityPoints ?? this.actionPoints) * value;
    }
    if (value && fatigueMultiplier) {
      value = value * fatigueMultiplier;
    }
    this.fatigue = value;
  }

  /**
   * Fatigue of a movement (workspace spec 081, decision 6). A normal one adds what its pace, chosen or from the AP of
   * the round, takes over the pace the round had already reached (`previousPace`); a free one or a dash goes by phase
   * or AP, and climbing and swimming by their own interval.
   */
  processMovementFatigue(fatigueMultiplier: number | null, activityPoints: number, previousPace: Pace | undefined, pace: Pace): void {
    const skillId = this.movement?.modifiers.skillId;
    if (this.freeAction || this.isDash() || skillId === 'climbing' || skillId === 'swimming') {
      this.processFatigue(fatigueMultiplier, activityPoints);
      return;
    }
    const value = paceFatigue(previousPace, pace);
    this.fatigue = value > 0 ? value * (fatigueMultiplier || 1) : null;
  }

  private getCombatFatigue(): number | null {
    if (!this.attacks || this.attacks.length === 0) {
      throw new UnprocessableEntityError('Action does not have attack data');
    }
    // check every 6 rounds only for melee attacks
    return this.attacks.some(e => e.type === 'melee') ? 4.16 : null;
  }

  applyParrysToAttacks() {
    this.attacks?.forEach(attack => {
      const targetId = attack.modifiers.targetId;
      const totalParry = this.parries?.filter(p => p.targetActorId === targetId).reduce((sum, p) => sum + p.parry, 0) || 0;
      attack.modifiers.parry = totalParry;
    });
  }

  getProps(): ActionProps {
    return this.toProps();
  }

  toProps(): ActionProps {
    return {
      id: this.id,
      gameId: this.gameId,
      actorId: this.actorId,
      round: this.round,
      actionType: this.actionType,
      freeAction: this.freeAction,
      phaseStart: this.phaseStart,
      phaseEnd: this.phaseEnd,
      status: this.status,
      actionPoints: this.actionPoints,
      movement: this.movement,
      attacks: this.attacks,
      parries: this.parries,
      maneuver: this.maneuver,
      fatigue: this.fatigue,
      description: this.description,
      resolution: this.resolution,
      retroactive: this.retroactive,
      apRange: this.apRange,
      continuesActionId: this.continuesActionId,
      carriedAp: this.carriedAp,
      spell: this.spell,
      parryExclusions: this.parryExclusions,
      medical: this.medical,
      useItem: this.useItem,
      reaction: this.reaction,
      drawAndLoad: this.drawAndLoad,
      aim: this.aim,
      otherAction: this.otherAction,
      strayShot: this.strayShot,
      owner: this.owner,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  private getMovementFatigue(): number | null {
    if (this.movement?.modifiers.skillId) {
      switch (this.movement.modifiers.skillId) {
        case 'climbing':
        case 'swimming':
          // check every 5 min
          return 4.16;
        default:
          break;
      }
    }
    return this.getRunningFatigue();
  }

  private getRunningFatigue(): number | null {
    if (!this.movement || !this.movement.modifiers || !this.movement.modifiers.pace) {
      throw new Error('Action does not have movement data');
    }
    // Table 5-5, workspace spec 077, decision D6: 100 activity points per check, 12 rounds of 4 AP a minute.
    switch (this.movement.modifiers.pace) {
      case 'jog':
        // check every 5 min: 100 / 240 AP
        return 0.42;
      case 'run':
        // check every 1 min: 100 / 48 AP
        return 2.08;
      case 'sprint':
        // check every 2 rounds
        return 12.5;
      case 'dash':
        // check every round
        return 25;
    }
    return null;
  }

  private checkValidAttack(expectedStatus: string) {
    if (this.actionType !== 'melee_attack' && this.actionType !== 'ranged_attack') {
      throw new ValidationError('Action is not an attack');
    } else if (this.status !== expectedStatus) {
      throw new ValidationError('Attack is not in progress');
    } else if (!this.attacks || this.attacks.length === 0) {
      throw new ValidationError('Attack has no attacks declared');
    }
  }
}
