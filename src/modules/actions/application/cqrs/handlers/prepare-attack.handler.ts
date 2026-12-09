import { splitBoltOb } from '../../../domain/services/spell-talents.js';
import { checkStyleCriticalOption } from '../../../domain/services/style-critical-option.js';
import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  type ActorRoundRepository,
  ACTOR_ROUND_REPOSITORY,
} from '../../../../actor-rounds/application/ports/actor-round-repository.port.js';
import { type ActorSheet, ActorSheetService } from '../../../../actor-rounds/application/services/actor-sheet.service.js';
import { ActorRound } from '../../../../actor-rounds/domain/aggregates/actor-round.js';
import { type ActorRoundAttack, isBodyAttack } from '../../../../actor-rounds/domain/value-objects/actor-round-attack.vo.js';
import { type GameRepository, GAME_REPOSITORY } from '../../../../games/application/ports/game-repository.port.js';
import { NotFoundError, UnprocessableEntityError, ValidationError } from '../../../../shared/domain/errors/errors.js';
import { lethalityOf, STRATEGIC_GAME_PORT } from '../../../../strategic/application/ports/strategic-game.port.js';
import { StrategicGameApiClient } from '../../../../strategic/infrastructure/api-clients/api.strategic-game.adapter.js';
import { Action } from '../../../domain/aggregates/action.js';
import { heldWeaponIronGrip } from '../../../../actor-rounds/domain/services/combat-talents-119.js';
import { FEAR_BALK, FEAR_RETREAT, PASSIVE_FLAW } from '../../../../actor-rounds/domain/value-objects/actor-round-effect.vo.js';
import { ActorRoundTrait } from '../../../../actor-rounds/domain/value-objects/actor-round-trait.vo.js';
import type { ActionWarning } from '../../../domain/value-objects/action-medical.vo.js';
import { ActionUpdatedEvent } from '../../../domain/events/action.events.js';
import { ActionAttackCalculated } from '../../../domain/value-objects/action-attack-calculated.vo.js';
import {
  ActionAttackModifiers,
  type Cover,
  normalizeChargeSpeed,
  type PositionalTarget,
  type RestrictedQuarters,
} from '../../../domain/value-objects/action-attack-modifiers.vo.js';
import { ActionAttack } from '../../../domain/value-objects/action-attack.vo.js';
import { type ActionRepository, ACTION_REPOSITORY } from '../../ports/action-repository.port.js';
import type {
  CombatAttackCalculatedResult,
  CombatAttackPreparation,
  CombatAttackSituationalModifiers,
  CombatAttackSourceSkill,
  CombatContext,
  CombatPrepareAttackInput,
} from '../../services/combat/index.js';
import { COMBAT_SKILL_IDS, CombatModifierBag, CombatProcessor, sizeDifference, sourceAttackOf } from '../../services/combat/index.js';
import { PrepareAttackCommand, PrepareAttackCommandItem } from '../commands/prepare-attack.command.js';
import { type AttackTableModifiersPort, ATTACK_TABLE_MODIFIERS_PORT } from '../../ports/attack-table.port.js';
import { specialManeuverModifier } from '../../../domain/services/special-maneuvers.js';
import { type EffectivePace, effectiveActionPace, freeMovementPaceFor } from '../../../domain/services/free-movement-pace.js';
import { ManeuverBaseModifiersService } from '../../services/maneuver/maneuver-base-modifiers.service.js';
import { RoundBoCommitments } from '../../services/round-bo-commitments.js';
import { DOMAIN_EVENT_PUBLISHER, type DomainEventPublisher } from '../../../../shared/application/ports/domain-event-publisher.port.js';

/** An attack with the body (natural weapons, unarmed skills), which a disarmed actor can still make. */
@CommandHandler(PrepareAttackCommand)
export class PrepareAttackHandler implements ICommandHandler<PrepareAttackCommand, Action> {
  private readonly logger = new Logger(PrepareAttackHandler.name);

  constructor(
    @Inject(GAME_REPOSITORY) private readonly gameRepository: GameRepository,
    @Inject(ACTOR_ROUND_REPOSITORY) private readonly actorRoundRepository: ActorRoundRepository,
    @Inject(ACTION_REPOSITORY) private readonly actionRepository: ActionRepository,
    private readonly sheets: ActorSheetService,
    @Inject(STRATEGIC_GAME_PORT) private readonly strategicGameClient: StrategicGameApiClient,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly eventPublisher: DomainEventPublisher,
    private readonly combatProcessor: CombatProcessor,
    @Inject(ATTACK_TABLE_MODIFIERS_PORT) private readonly attackTables: AttackTableModifiersPort,
  ) {}

  async execute(command: PrepareAttackCommand): Promise<Action> {
    this.logger.log(`Execute << ${JSON.stringify(command)}`);

    const action = await this.actionRepository.findById(command.actionId);
    if (!action) throw new NotFoundError('Action', command.actionId);
    if (action.actionType === 'cast_spell') this.checkSpellAttack(action, command);
    if (action.strayShot) PrepareAttackHandler.applyStrayShot(action, command);

    const game = await this.gameRepository.findById(action.gameId);
    if (!game) throw new NotFoundError('Game', action.gameId);

    const strategicGame = await this.strategicGameClient.findById(game.strategicGameId);
    if (!strategicGame) throw new NotFoundError('StrategicGame', game.strategicGameId);

    game.checkValidActionManagement();
    const currentPhase = game.getActionPhase();

    const actorRoundIds = this.getActorIds(action, command);
    const actors = await this.actorRoundRepository.findByGameAndRoundAndActors(game.id, game.round, actorRoundIds);
    if (actorRoundIds.length !== actors.length) throw new UnprocessableEntityError('Missing actors in the current round');

    // Workspace spec 083: preparing again gives back what the action had reserved; saved once it is prepared.
    const preparedAgain = (action.attacks ?? []).some(attack => !!attack.calculated);
    actors.forEach(actor => actor.releaseBoReservations(action.id));

    const sourceActorRound = actors.find(a => a.actorId === action.actorId)!;
    // The AP of the attack come from the ledger; below the minimum it cannot be prepared unless forced (spec 011, §4).
    action.checkResolvable(sourceActorRound, currentPhase);
    const warnings = [
      ...PrepareAttackHandler.chargeWarnings(command, sourceActorRound),
      ...PrepareAttackHandler.passiveWarnings(command, sourceActorRound),
    ];
    action.actionPoints = action.apOf(sourceActorRound, currentPhase);
    const actionAttacks = command.attacks.map(attack => this.mapAttacks(attack, action, sourceActorRound));
    actionAttacks.forEach(attack => PrepareAttackHandler.checkSpecialManeuvers(action, attack));

    const characters = await this.readSheets(actors);
    const sourceCharacter = characters.get(action.actorId);
    const skills = this.mapSkills(sourceCharacter);
    const gameLethality = lethalityOf(strategicGame);
    const attackNumber = command.attacks.length;
    const targets: Set<string> = new Set();
    command.attacks.forEach(a => targets.add(a.modifiers.targetId));
    const targetsNumber = targets.size;
    const kataAttacks = actionAttacks.map(attack => sourceAttackOf(action, sourceActorRound, attack.attackName)!);
    // Every action of the round: the foes of a target (workspace spec 079, decisions A1 and A2) are any actor's.
    const roundActions = await this.actionRepository
      .findByRsql(`gameId==${action.gameId};round==${game.round}`, 0, 1000)
      .then(res => res.content);

    // Workspace spec 080, decision 3: the free movement of the attacker made at the same time sets its pace.
    const movementPace = freeMovementPaceFor(roundActions, action, currentPhase);

    // One after the other: an attack covered by the target's shield takes one of its blocks for the next ones.
    const reservedShieldBlocks = new Map<string, number>();
    for (const [index, attack] of actionAttacks.entries()) {
      const targetId = attack.modifiers.targetId!;
      const ctx = await this.prepareAttack({
        action,
        attack,
        actors,
        sourceSkills: skills,
        targetSkills: this.mapSkills(characters.get(targetId)),
        roundActions,
        earlierAttacks: actionAttacks.slice(0, index),
        kataAttacks,
        reservedShieldBlocks: reservedShieldBlocks.get(targetId) || 0,
        attackNumber,
        targetsNumber,
        gameLethality,
        light: game.environment?.light ?? null,
        movementPace,
      });
      // Workspace spec 077, decision A1.2: an attack waiting for its Shield maneuver takes a block too (a failed roll spends it).
      const shieldUsed = ctx.attack!.calculated!.rollModifiers.some(
        modifier => modifier.key === 'shield' || modifier.key === 'shield-block',
      );
      if (shieldUsed || ctx.attack!.shieldManeuver) {
        reservedShieldBlocks.set(targetId, (reservedShieldBlocks.get(targetId) || 0) + 1);
      }
    }
    action.attacks = actionAttacks;

    const targetActors = actors.filter(a => a.actorId !== action.actorId);
    // Workspace spec 079, decision A2: the Reverse Strike of each defender offsets the positional penalty of its parry.
    const reverseStrikes = new Map(
      targetActors.map(actor => [
        actor.actorId,
        this.mapSkills(characters.get(actor.actorId)).find(s => s.skillId === 'reverse-strike')?.bonus ?? 0,
      ]),
    );
    // Workspace spec 084: the skill of the weapon each defender parries with, for its Combat Training maneuver.
    const maneuverSkills = new Map(
      targetActors.map(actor => [actor.actorId, PrepareAttackHandler.parryManeuverSkill(actor, characters.get(actor.actorId))]),
    );
    action.processParryOptions(targetActors, roundActions, currentPhase, reverseStrikes, maneuverSkills, sourceActorRound);
    action.markPrepared();

    action.updatedAt = new Date();
    const updated = await this.actionRepository.update(action);
    await this.eventPublisher.publish('action', new ActionUpdatedEvent(updated));
    if (preparedAgain) {
      await new RoundBoCommitments(this.actionRepository, this.actorRoundRepository, this.eventPublisher).release(
        action.gameId,
        game.round,
        [action.id],
      );
    }
    updated.refreshApState(sourceActorRound, currentPhase);
    updated.warnings = warnings;
    return updated;
  }

  /**
   * A charge of a frightened attacker (workspace spec 068, decision 14): a retreating one cannot charge
   * (`err-action-fear`); a balking one is warned.
   */
  static chargeWarnings(command: PrepareAttackCommand, attacker: ActorRound): ActionWarning[] {
    const charging = command.attacks.some(attack => normalizeChargeSpeed(attack.modifiers.chargeSpeed) !== 'none');
    const fear = attacker.fearEffect()?.status;
    if (!charging || !fear) {
      return [];
    }
    if (fear === FEAR_RETREAT) {
      throw new ValidationError('A retreating actor cannot charge (workspace spec 068)', 'err-action-fear', { state: fear });
    }
    return fear === FEAR_BALK ? [{ code: 'fear-balk-charge', params: { state: fear }, requiresConfirm: false }] : [];
  }

  /** Workspace spec 119, decision D4: a passive actor keeps half its OB to parry; attacking with more is a warning. */
  static passiveWarnings(command: PrepareAttackCommand, attacker: ActorRound): ActionWarning[] {
    if (!attacker.hasEffect(PASSIVE_FLAW)) return [];
    const over = command.attacks.some(attack => {
      const weapon = attacker.attacks.find(each => each.attackName === attack.attackName);
      return weapon?.type === 'melee' && attack.modifiers.bo > Math.floor(weapon.baseBo / 2);
    });
    return over ? [{ code: 'passive-half-ob', requiresConfirm: false }] : [];
  }

  private async prepareAttack(input: CombatPrepareAttackInput): Promise<CombatContext> {
    let ctx: CombatContext = {
      action: input.action,
      attack: input.attack,
      actors: input.actors,
      sourceSkills: input.sourceSkills,
      targetSkills: input.targetSkills,
      roundActions: input.roundActions,
      earlierAttacks: input.earlierAttacks,
      kataAttacks: input.kataAttacks,
      reservedShieldBlocks: input.reservedShieldBlocks,
      attackNumber: input.attackNumber,
      targetsNumber: input.targetsNumber,
      gameLethality: input.gameLethality,
      light: input.light ?? null,
      sourceActor: input.actors.find(a => a.actorId === input.action.actorId),
      targetActor: input.actors.find(a => a.actorId === input.attack.modifiers.targetId),
      trace: [],
    };
    ctx.sourceAttack = sourceAttackOf(input.action, ctx.sourceActor, input.attack.attackName);
    if (!ctx.sourceActor || !ctx.targetActor || !ctx.sourceAttack) throw new UnprocessableEntityError('Attack not found on actor');
    ctx.sourceTraits = ctx.sourceActor.traits || [];
    ctx.targetTraits = ctx.targetActor.traits || [];

    const pace = effectiveActionPace(input.attack.modifiers.pace, input.movementPace ?? null);
    ctx.attackPreparation = this.mapAttackPreparation(ctx, pace);
    ctx.attackPreparation.modifiers.specialManeuverModifier = await this.readSpecialManeuverModifier(ctx);
    ctx = await this.combatProcessor.runPhase('prepare', ctx);

    ctx.attackCalculation = this.calculatePreparedAttack(ctx);
    ctx.attack!.status = ctx.attackCalculation.status;
    ctx.attack!.calculated = new ActionAttackCalculated(
      ctx.attackCalculation.calculated.rollModifiers,
      ctx.attackCalculation.calculated.rollTotal,
      undefined,
      ctx.attackCalculation.calculated.criticalAdjustment,
      ctx.attackCalculation.calculated.criticalModifiers,
      undefined,
      ctx.attackCalculation.calculated.fumble,
      ctx.skipped ?? [],
    );
    ctx.attack!.calculated.pace = pace;

    return ctx;
  }

  /**
   * The attack of a cast (spec 030, phase 4) follows a successful SCR of an attack spell and comes before the cast is
   * applied: a bolt strikes one target, or up to 1 + tier with Scope Skills (workspace spec 077, decision C6), and a ball
   * one attack per target in its area. A bolt with several targets splits its OB among them (P9): as `obSplit` says or
   * in equal parts, which become the OB of each attack.
   */
  private checkSpellAttack(action: Action, command: PrepareAttackCommand): void {
    const spell = action.spell;
    if (!spell?.attack || spell.result !== 'success') {
      throw new ValidationError('Only a successful cast of an attack spell makes attacks', 'err-spell-no-attack');
    }
    if (spell.powerPointsSpent !== null && spell.powerPointsSpent !== undefined) {
      throw new ValidationError('The cast is already applied', 'err-spell-invalid-step');
    }
    const maxTargets = spell.attack.maxTargets ?? 1;
    if (spell.attack.kind === 'bolt' && command.attacks.length > maxTargets) {
      throw new ValidationError(
        maxTargets > 1 ? `The bolt strikes up to ${maxTargets} targets` : 'A bolt strikes a single target',
        'err-spell-bolt-single-target',
        { maxTargets },
      );
    }
    const targets = command.attacks.map(attack => attack.modifiers.targetId);
    if (new Set(targets).size !== targets.length) {
      throw new ValidationError('A target takes a single attack of the spell', 'err-spell-invalid-target');
    }
    if (spell.attack.kind === 'bolt' && command.attacks.length > 1) {
      PrepareAttackHandler.splitBolt(spell.attack.bo, command);
    } else if (command.obSplit?.length) {
      throw new ValidationError('Only a bolt with several targets splits its OB', 'err-spell-ob-split-invalid');
    }
  }

  /** Workspace spec 077, P9: the OB of each target of a bolt (`obSplit`, or equal parts). */
  private static splitBolt(bo: number, command: PrepareAttackCommand): void {
    const split = command.obSplit;
    if (split?.length) {
      const sum = split.reduce((total, value) => total + value, 0);
      if (split.length !== command.attacks.length || split.some(value => !Number.isInteger(value) || value < 0) || sum > Math.max(0, bo)) {
        throw new ValidationError(
          `The OB of the bolt (${bo}) is split in one whole part from 0 per target, adding up to it at most`,
          'err-spell-ob-split-invalid',
          { bo, targets: command.attacks.length },
        );
      }
    }
    const shares = splitBoltOb(bo, command.attacks.length, split);
    command.attacks.forEach((attack, index) => (attack.modifiers.bo = shares[index]));
  }

  private getActorIds(action: Action, command: PrepareAttackCommand): string[] {
    const targetIds = command.attacks.map(a => a.modifiers.targetId);
    const protectors = command.attacks.flatMap(a => a.protectors || []);
    // Workspace spec 079, A6: the combatants giving cover must be actors of the round too.
    const meleeCover = command.attacks.flatMap(a => a.modifiers.special?.meleeCoverActorIds || []);
    return Array.from(new Set([...targetIds, ...protectors, ...meleeCover, action.actorId]));
  }

  /**
   * Workspace spec 079, decision A6 (§9.7 Firing into Melee): the attack of a stray shot is a single attack with the
   * weapon that missed against the combatant chosen, at OB 0, without cover nor combatants in the way, as a normal attack.
   */
  static applyStrayShot(action: Action, command: PrepareAttackCommand): void {
    const stray = action.strayShot!;
    const attack = command.attacks[0];
    if (command.attacks.length !== 1 || attack.attackName !== stray.attackName || attack.modifiers.targetId !== stray.targetActorId) {
      throw new ValidationError(
        `A stray shot is one attack with ${stray.attackName} against ${stray.targetActorId}`,
        'err-stray-shot-invalid',
        { attackName: stray.attackName, targetActorId: stray.targetActorId },
      );
    }
    attack.modifiers.bo = 0;
    attack.modifiers.cover = 'none';
    attack.modifiers.special = { attackMode: 'normal' };
    attack.protectors = null;
  }

  /**
   * Workspace spec 079, decisions A6-A7: a disarm or subdual is a weapon attack, not a spell's; a disarm needs the
   * defender's roll; only a ranged or thrown attack has combatants in the way, never the target or the attacker
   * (`err-attack-mode-invalid`, `err-disarm-defense-roll-required`, `err-melee-cover-invalid`).
   */
  static checkSpecialManeuvers(action: Action, attack: ActionAttack): void {
    const modifiers = attack.modifiers;
    const mode = modifiers.attackMode ?? 'normal';
    if (mode !== 'normal' && action.actionType === 'cast_spell') {
      throw new ValidationError(`A spell attack cannot ${mode}`, 'err-attack-mode-invalid', { attackMode: mode });
    }
    if (mode === 'disarm' && (modifiers.disarmDefenseRoll === undefined || modifiers.disarmDefenseRoll === null)) {
      throw new ValidationError("A disarm needs the total of the defender's roll", 'err-disarm-defense-roll-required');
    }
    const cover = modifiers.meleeCoverActorIds ?? [];
    if (cover.length > 0 && attack.type === 'melee') {
      throw new ValidationError('Only a ranged attack is fired into a melee', 'err-melee-cover-invalid', { reason: 'melee' });
    }
    if (cover.some(actorId => actorId === modifiers.targetId || actorId === action.actorId)) {
      throw new ValidationError('The combatants in the way are neither the target nor the attacker', 'err-melee-cover-invalid', {
        reason: 'self',
      });
    }
  }

  /**
   * Workspace spec 079, decision A7: the disarm or subdual modifier of the weapon's attack table (Tables 9-7a and 9-7e),
   * only for those modes. A table where the maneuver does not apply (balls, bolts) rejects it (`err-attack-mode-invalid`).
   */
  private async readSpecialManeuverModifier(ctx: CombatContext): Promise<number | null> {
    const mode = ctx.attack!.modifiers.attackMode ?? 'normal';
    if (mode === 'normal') {
      return null;
    }
    const table = ctx.sourceAttack!.attackTable;
    const modifiers = await this.attackTables.modifiers(table);
    // Workspace spec 119: Iron Grip II cannot be disarmed
    if (mode === 'disarm' && heldWeaponIronGrip(ctx.targetActor!) >= 2) {
      throw new ValidationError(`${ctx.targetActor!.actorName} cannot be disarmed (Iron Grip)`, 'err-disarm-iron-grip');
    }
    const value = specialManeuverModifier(mode === 'disarm' ? modifiers.disarm : modifiers.subdual, ctx.attack!.type);
    if (value === null) {
      throw new ValidationError(`The attack table ${table} does not allow to ${mode}`, 'err-attack-mode-invalid', {
        attackMode: mode,
        attackTable: table,
      });
    }
    return value;
  }

  /**
   * Sheets of the actors, by actor id: the source's skills, and the targets' defensive skills. A character's is its
   * strategic sheet, an NPC's its stat block (spec 055).
   */
  private async readSheets(actors: ActorRound[]): Promise<Map<string, ActorSheet>> {
    const sheets = new Map<string, ActorSheet>();
    const found = await Promise.all(actors.map(actor => this.sheets.find(actor)));
    found.forEach((sheet, index) => sheet && sheets.set(actors[index].actorId, sheet));
    return sheets;
  }

  /** Combat skills of a sheet, with their ranks (0 for older sheets and stat blocks without them). */
  /** Combat Training (§9.6): the skill of the weapon the actor parries with, as any other maneuver reads it. */
  private static parryManeuverSkill(actor: ActorRound, character: ActorSheet | undefined): number {
    const attackName = actor.getParryBreakdown()?.attackName;
    const skill = actor.attacks.find(attack => attack.attackName === attackName)?.skillId;
    if (!skill || !character) {
      return 0;
    }
    const [skillId, specialization] = skill.split('@');
    return ManeuverBaseModifiersService.skillBonus(character, skillId, specialization ?? null).bonus;
  }

  private mapSkills(character: ActorSheet | undefined): CombatAttackSourceSkill[] {
    return (
      character?.skills
        ?.filter(skill => this.isCombatSkill(skill.skillId))
        .map(skill => ({ skillId: skill.skillId, bonus: skill.totalBonus, ranks: skill.ranks ?? 0 })) || []
    );
  }

  private isCombatSkill(skillId: string): boolean {
    return COMBAT_SKILL_IDS.includes(skillId);
  }

  /** The data the prepare plugins read. The modifier lists start empty: every modifier comes from a plugin. */
  private mapAttackPreparation(ctx: CombatContext, pace: EffectivePace | undefined): CombatAttackPreparation {
    const attack = ctx.attack!;
    const action = ctx.action;
    const attackModifiers = attack.modifiers;
    const actorRoundSource = ctx.sourceActor!;
    const actorRoundTarget = ctx.targetActor!;
    const attackInfo = ctx.sourceAttack!;

    // From the ledger: a legacy free attack has its full AP and an attack forced by an effect takes no AP penalty.
    const actionPoints = action.actionPoints ?? 0;

    const situationalModifiers: CombatAttackSituationalModifiers = {
      cover: (attackModifiers.cover || 'none') as Cover,
      restrictedQuarters: (attackModifiers.restrictedQuarters || 'none') as RestrictedQuarters,
      positionalSource: attackModifiers.positionalSource || 'none',
      positionalTarget: (attackModifiers.positionalTarget || 'none') as PositionalTarget,
      disabledDB: attackModifiers.disabledDB || false,
      disabledShield: attackModifiers.disabledShield || false,
      disabledParry: attackModifiers.disabledParry || false,
      sizeDifference: sizeDifference(ctx),
      higherGround: attackModifiers.higherGround || false,
      sourceStatus: this.mapEffectStatuses(actorRoundSource),
      targetStatus: this.mapEffectStatuses(actorRoundTarget),
    };

    return {
      gameId: action.gameId,
      actionId: action.id,
      sourceId: action.actorId,
      targetId: attackModifiers.targetId!,
      criticalAdjustment: undefined,
      modifiers: {
        attackType: attack.type,
        bo: attackModifiers.bo || 0,
        bd: actorRoundTarget.defense.bd || 0,
        range: attackModifiers.range,
        pace: pace?.pace,
        paceMovementId: pace?.movementId,
        calledShotPenalty: attackModifiers.calledShotPenalty || 0,
        customBonus: attackModifiers.customBonus || 0,
        attackTable: attackInfo.attackTable,
        attackSize: attackInfo.attackSize,
        fumbleTable: attackInfo.fumbleTable,
        fumble: attackInfo.fumble,
        actionPoints,
        calledShot: attackModifiers.calledShot,
        armor: {
          at: actorRoundTarget.defense.at,
          headAt: actorRoundTarget.defense.headAt,
          bodyAt: actorRoundTarget.defense.bodyAt,
          armsAt: actorRoundTarget.defense.armsAt,
          legsAt: actorRoundTarget.defense.legsAt,
        },
        rollModifiers: [],
        criticalModifiers: [],
        situationalModifiers,
        sourceSkills: ctx.sourceSkills || [],
      },
    };
  }

  private calculatePreparedAttack(ctx: CombatContext): CombatAttackCalculatedResult {
    const preparation = ctx.attackPreparation!;
    const rollModifiers = preparation.modifiers.rollModifiers;
    const criticalModifiers = preparation.modifiers.criticalModifiers;
    const criticalAdjustment = CombatModifierBag.from(criticalModifiers).sum() + (preparation.criticalAdjustment || 0);

    return {
      calculated: {
        rollModifiers,
        criticalModifiers,
        rollTotal: CombatModifierBag.from(rollModifiers).sum(),
        criticalAdjustment: criticalAdjustment || undefined,
        fumble: preparation.modifiers.fumble,
      },
      results: undefined,
      status: 'pending_attack_roll',
    };
  }

  /** Statuses of the actor's active effects; the statuses declared in the attack modifiers are read by the plugins. */
  private mapEffectStatuses(actorRound: ActorRound): string[] {
    return actorRound.activeEffects().map(effect => effect.status);
  }

  private mapAttacks(commandAttack: PrepareAttackCommandItem, action: Action, source: ActorRound): ActionAttack {
    const attack = sourceAttackOf(action, source, commandAttack.attackName);
    if (!attack) {
      throw new UnprocessableEntityError(`Attack ${commandAttack.attackName} not found on actor`);
    }
    // Spec 019, decision 8: the item of the attack broke in the game.
    if (attack.broken) {
      throw new ValidationError(`The item of attack ${attack.attackName} is broken`, 'err-attack-item-broken');
    }
    // Spec 034: a disarmed actor (or one with a useless arm) only attacks with its body until the game master says so.
    if (source.isDisarmed() && !isBodyAttack(attack)) {
      throw new ValidationError(`The actor is disarmed: it cannot attack with ${attack.attackName}`, 'err-attack-disarmed');
    }
    const reaction = action.isReaction() ? action.reaction! : null;
    if (reaction) {
      PrepareAttackHandler.checkReactionWeapon(reaction.traitId, attack, source);
    }
    // Workspace spec 076, decision B1: a reaction is not limited by the OB given to parries; a fixed OB is not limited.
    const maxBo = reaction ? source.getBoIgnoringParries(attack.attackName) : attack.currentBo;
    // Workspace spec 082, decision 7 (§9.6): with no OB there is no attack, and an attack at 0 only adds its penalties.
    const fixedOb = !!reaction && reaction.obOverride !== null;
    if (action.actionType !== 'cast_spell' && !action.strayShot && !fixedOb && (commandAttack.modifiers.bo <= 0 || maxBo <= 0)) {
      throw new ValidationError(`The attack ${attack.attackName} has no OB`, 'err-attack-no-ob', { attackName: attack.attackName });
    }
    if ((!reaction || reaction.obOverride === null) && commandAttack.modifiers.bo > maxBo) {
      throw new ValidationError(`BO cannot be higher than current BO (${maxBo})`);
    }
    const parry = 0;
    // A foe can be surprised and stunned at once (§9.5): both bonuses apply.
    const surprisedFoe = commandAttack.modifiers.surprisedFoe || false;
    const stunnedFoe = commandAttack.modifiers.stunnedFoe || false;
    const modifiers = new ActionAttackModifiers(
      commandAttack.modifiers.targetId,
      commandAttack.modifiers.bo,
      parry,
      commandAttack.modifiers.calledShot || 'none',
      commandAttack.modifiers.calledShotPenalty || 0,
      commandAttack.modifiers.positionalSource || 'none',
      commandAttack.modifiers.positionalTarget || 'none',
      commandAttack.modifiers.restrictedQuarters || 'none',
      commandAttack.modifiers.cover || 'none',
      commandAttack.modifiers.disabledDB,
      commandAttack.modifiers.disabledShield,
      commandAttack.modifiers.disabledParry,
      commandAttack.modifiers.pace,
      commandAttack.modifiers.restrictedParry,
      commandAttack.modifiers.higherGround,
      stunnedFoe,
      surprisedFoe,
      commandAttack.modifiers.proneSource,
      commandAttack.modifiers.proneTarget,
      commandAttack.modifiers.attackerInMelee,
      commandAttack.modifiers.offHand,
      commandAttack.modifiers.ambush,
      commandAttack.modifiers.range,
      commandAttack.modifiers.customBonus,
      normalizeChargeSpeed(commandAttack.modifiers.chargeSpeed),
      commandAttack.modifiers.styleCriticalOption,
    );
    const special = commandAttack.modifiers.special;
    modifiers.attackMode = special?.attackMode ?? 'normal';
    if (modifiers.attackMode === 'disarm') {
      modifiers.disarmDefenseRoll = special?.disarmDefenseRoll ?? null;
      modifiers.disarmTwoHanded = special?.disarmTwoHanded ?? false;
    }
    if (modifiers.attackMode === 'subdual') {
      modifiers.subdualBonus = special?.subdualBonus ?? null;
      modifiers.unfamiliarAnatomy = special?.unfamiliarAnatomy ?? false;
    }
    modifiers.meleeCoverActorIds = [...new Set(special?.meleeCoverActorIds ?? [])];
    if (special?.extraJoints) modifiers.extraJoints = true;
    if (special?.violentPrejudice) modifiers.violentPrejudice = true;
    if (special?.theSlain) modifiers.theSlain = true;
    if (modifiers.styleCriticalOption) {
      checkStyleCriticalOption(source.activeStyle, commandAttack.attackName, modifiers.styleCriticalOption);
    }
    const actionAttack = new ActionAttack(
      commandAttack.attackName,
      attack.type,
      modifiers,
      undefined,
      undefined,
      undefined,
      'pending_attack_roll',
      commandAttack.protectors,
      commandAttack.protectorPositions,
    );
    if (reaction) {
      actionAttack.reaction = { traitId: reaction.traitId, triggerActionId: reaction.triggerActionId, obOverride: reaction.obOverride };
    }
    return actionAttack;
  }

  /**
   * Workspace spec 076, decision B1: a reaction attacks with a weapon of the specialization its talent was taken for
   * (`err-reaction-weapon-mismatch`).
   */
  static checkReactionWeapon(traitId: string, attack: ActorRoundAttack, source: ActorRound): void {
    if (ActorRoundTrait.tierForSkill(source.traits, traitId, attack.skillId) === 0) {
      throw new ValidationError(
        `The ${traitId} of the actor was not taken for the weapon of ${attack.attackName}`,
        'err-reaction-weapon-mismatch',
        { traitId, attackName: attack.attackName },
      );
    }
  }
}
