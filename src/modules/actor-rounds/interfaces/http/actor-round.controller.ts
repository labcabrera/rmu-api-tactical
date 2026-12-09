import { Body, Controller, Delete, Get, HttpCode, Logger, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { Page } from '../../../shared/application/pagination/page.js';
import { PagedQueryDto } from '../../../shared/interfaces/http/dto/paged-rsql-query.js';
import { AddEffectsCommand } from '../../application/cqrs/commands/add-effects.command.js';
import { AddFatigueCommand } from '../../application/cqrs/commands/add-fatigue.command.js';
import { AdjustHpCommand } from '../../application/cqrs/commands/adjust-hp.command.js';
import {
  DeleteTemporaryModifierCommand,
  DropItemsCommand,
  LoosenTourniquetCommand,
} from '../../application/cqrs/commands/combat-healing.commands.js';
import { DeleteInjuryCommand } from '../../application/cqrs/commands/delete-injury.command.js';
import { StabilizeEffectCommand } from '../../application/cqrs/commands/stabilize-effect.command.js';
import { TreatInjuryCommand } from '../../application/cqrs/commands/treat-injury.command.js';
import { UpdateInjuryCommand } from '../../application/cqrs/commands/update-injury.command.js';
import type { StabilizeEffectResult } from '../../application/cqrs/handlers/stabilize-effect.handler.js';
import type { TreatInjuryResult } from '../../application/cqrs/handlers/treat-injury.handler.js';
import { DeclareDefenseModeCommand } from '../../application/cqrs/commands/declare-defense-mode.command.js';
import { DeclareInitiativeCommand } from '../../application/cqrs/commands/declare-initiative.command.js';
import { DeleteEffectCommand } from '../../application/cqrs/commands/delete-effect.command.js';
import { ResolveAlertCommand } from '../../application/cqrs/commands/resolve-alert.command.js';
import { ResolveEnduranceCheckCommand } from '../../application/cqrs/commands/resolve-endurance-check.command.js';
import { GetActorRoundQuery } from '../../application/cqrs/queries/get-actor-round.query.js';
import { GetActorsRoundsQuery } from '../../application/cqrs/queries/get-actor-rounds.query.js';
import { ActorRound } from '../../domain/aggregates/actor-round.js';
import { DeclareDefenseModeDto } from './dto/actor-round-defense-mode.dto.js';
import { DeclareFightingStyleDto } from './dto/actor-round-fighting-style.dto.js';
import { DeclareFightingStyleCommand } from '../../application/cqrs/commands/declare-fighting-style.command.js';
import { ActorRoundDto, CharacterRoundPageDto } from './dto/actor-round.dto.js';
import { AddEffectDto } from './dto/add-effect.dto.js';
import { ResolveAlertDto } from './dto/resolve-alert.dto.js';
import { ResolveHazardDto } from './dto/actor-round-hazard.dto.js';
import { ResolveCriticalAlertDto } from './dto/resolve-critical-alert.dto.js';
import { ResolveCriticalAlertCommand } from '../../application/cqrs/commands/resolve-critical-alert.command.js';
import { ResolveHazardCommand } from '../../application/cqrs/commands/resolve-hazard.command.js';
import { AddFatigueAccumulatorDto } from './dto/add-fatigue-accumulator.dto.js';
import { AddHpDto } from './dto/add-hp.dto.js';
import { UseHerbDto, UseHerbResultDto } from './dto/use-herb.dto.js';
import { UseHerbCommand } from '../../application/cqrs/commands/use-herb.command.js';
import type { UseHerbResult } from '../../application/cqrs/handlers/use-herb.handler.js';
import { DeclareInitiativeDto } from './dto/declare-initiative.dto.js';
import { LowerInitiativeDto } from './dto/lower-initiative.dto.js';
import type { LowerInitiativeCommand } from '../../application/cqrs/commands/lower-initiative.command.js';
import { ResolveEnduranceCheckDto } from './dto/resolve-endurance-check.dto.js';
import { ResolveBreakageCheckDto } from './dto/resolve-breakage-check.dto.js';
import { ResolveBreakageCheckCommand } from '../../application/cqrs/commands/resolve-breakage-check.command.js';
import {
  AmputateLimbDto,
  AmputationResultDto,
  MedicalResultDto,
  MedicalRollDto,
  ReviveActorDto,
  ReviveResultDto,
  TreatInjuryDto,
  UpdateInjuryDto,
} from './dto/treat-injury.dto.js';
import { AmputateLimbCommand, ReviveActorCommand } from '../../application/cqrs/commands/limb-and-life.commands.js';
import type { AmputateLimbResult, ReviveActorResult } from '../../application/cqrs/handlers/limb-and-life.handlers.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { ActorRoundAccess, ActorRoundAccessGuard } from './security/actor-round-access.guard.js';
import { EnvironmentProtectionDto, StartBreathDto } from './dto/actor-round-breath.dto.js';
import {
  SetEnvironmentProtectionCommand,
  StartBreathCommand,
  StopBreathCommand,
} from '../../application/cqrs/commands/environment.commands.js';
import { ApiCreated } from '../../../shared/interfaces/http/created-location.js';

@UseGuards(JwtAuthGuard, ActorRoundAccessGuard)
@Controller('v1/actor-rounds')
export class ActorRoundController {
  private readonly logger = new Logger(ActorRoundController.name);

  constructor(
    private commandBus: CommandBus,
    private queryBus: QueryBus,
  ) {}

  @ActorRoundAccess('read')
  @Get(':id')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'findActorRoundById',
    summary: 'Get an actor round',
    description: 'Returns the state of an actor in a round: initiative, action points, hits, fatigue, effects, injuries, alerts and items.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const query = new GetActorRoundQuery(id, user.id, user.roles);
    const entity = await this.queryBus.execute<GetActorRoundQuery, ActorRound>(query);
    this.logger.debug(`Actor round found: ${JSON.stringify(entity)}`);
    return ActorRoundDto.fromEntity(entity);
  }

  @Get('')
  @ApiOkResponse({ type: CharacterRoundPageDto, description: 'A page of actor rounds' })
  @ApiErrors()
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'findActorRounds',
    summary: 'Search actor rounds',
    description:
      'Returns a page of actor rounds filtered by an RSQL expression, usually the ones of a game and round (`gameId==…;round==…`).',
  })
  async find(@Query() dto: PagedQueryDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Finding actor rounds with query: ${JSON.stringify(dto)}`);
    const query = new GetActorsRoundsQuery(dto.q, dto.page, dto.size, user.id, user.roles);
    const page = await this.queryBus.execute<GetActorsRoundsQuery, Page<ActorRound>>(query);
    const mapped = page.content.map(actorRound => ActorRoundDto.fromEntity(actorRound));
    return new Page<ActorRoundDto>(mapped, page.pagination.page, page.pagination.size, page.pagination.totalElements);
  }

  @ActorRoundAccess('act')
  @Patch(':id/initiative')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'declareInitiative',
    summary: 'Declare the initiative',
    description: 'Stores the initiative roll of the actor for the round and works out its total.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async declareInitiative(@Param('id') id: string, @Body() dto: DeclareInitiativeDto, @CurrentUser() user: AuthenticatedUser) {
    const command = DeclareInitiativeDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<DeclareInitiativeCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Patch(':id/initiative/lower')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'lowerInitiative',
    summary: 'Lower the initiative',
    description: 'Lowers the total initiative of the actor for the rest of the round, to act after others.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async lowerInitiative(@Param('id') id: string, @Body() dto: LowerInitiativeDto, @CurrentUser() user: AuthenticatedUser) {
    const command = LowerInitiativeDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<LowerInitiativeCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Patch(':id/defense-mode')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'declareDefenseMode',
    summary: 'Declare the defense of the round',
    description: 'Declares whether the actor dodges and blocks with its shield in the round.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async declareDefenseMode(@Param('id') id: string, @Body() dto: DeclareDefenseModeDto, @CurrentUser() user: AuthenticatedUser) {
    const command = DeclareDefenseModeDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<DeclareDefenseModeCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Patch(':id/fighting-style')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'declareFightingStyle',
    summary: 'Declare the fighting style',
    description:
      'Sets the fighting style the actor fights with, or none. It is checked against the equipment of the actor and kept in the next rounds until it changes.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'The actor has no ranks in the style, or an invalid option', 404: 'Actor round not found' })
  async declareFightingStyle(@Param('id') id: string, @Body() dto: DeclareFightingStyleDto, @CurrentUser() user: AuthenticatedUser) {
    const command = DeclareFightingStyleDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<DeclareFightingStyleCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Patch(':id/hp')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'addHp',
    summary: 'Change the hits',
    description: 'Takes hits from the actor (`dmg` above 0) or heals them (`dmg` below 0), up to its maximum.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async addHp(@Param('id') id: string, @Body() dto: AddHpDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new AdjustHpCommand(id, dto.dmg, user.id, user.roles);
    const entity = await this.commandBus.execute<AdjustHpCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/herbs')
  @HttpCode(200)
  @ApiOkResponse({ type: UseHerbResultDto, description: 'The actor round and what the herb did' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'useHerb',
    summary: 'Use a herb',
    description:
      'The actor uses a herb its character carries: it heals hits and removes rounds of stun. The herb is read from the campaign, and no dose is spent there.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'Not a herb of the character, or herb-without-effect', 404: 'Actor round or item not found' })
  async useHerb(@Param('id') id: string, @Body() dto: UseHerbDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new UseHerbCommand(id, dto.itemId, dto.roll, user.id, user.roles);
    return UseHerbResultDto.from(await this.commandBus.execute<UseHerbCommand, UseHerbResult>(command));
  }

  @ActorRoundAccess('act')
  @Patch(':id/fatigue-accumulator')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'addFatigueAccumulator',
    summary: 'Change the fatigue',
    description: 'Adds to or subtracts from the fatigue the actor accumulates.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async addFatigueAccumulator(@Param('id') id: string, @Body() dto: AddFatigueAccumulatorDto, @CurrentUser() user: AuthenticatedUser) {
    const command = AddFatigueAccumulatorDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<AddFatigueCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Patch(':id/endurance-check')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'resolveEnduranceCheck',
    summary: 'Resolve an endurance check',
    description: 'Resolves an endurance roll of the actor and applies the fatigue and the hits of its result.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async resolveEnduranceCheck(@Param('id') id: string, @Body() dto: ResolveEnduranceCheckDto, @CurrentUser() user: AuthenticatedUser) {
    const command = ResolveEnduranceCheckDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<ResolveEnduranceCheckCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/breakage-checks')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round, with the result in `lastBreakageCheck`' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'resolveBreakageCheck',
    summary: 'Resolve a breakage check',
    description: 'Resolves the breakage check of an item of the actor, usually asked by an alert, and closes that alert.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round, item or alert not found' })
  async resolveBreakageCheck(@Param('id') id: string, @Body() dto: ResolveBreakageCheckDto, @CurrentUser() user: AuthenticatedUser) {
    const command = ResolveBreakageCheckDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<ResolveBreakageCheckCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/effects')
  @ApiCreated(ActorRoundDto, 'The actor round with the effect', created => `actor-rounds/${created.params.id}`)
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'addEffect',
    summary: 'Add an effect',
    description: 'Adds an effect to the actor, such as stun, bleeding or a penalty, with its value and how long it lasts.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 404: 'Actor round not found' })
  async addEffect(@Param('id') id: string, @Body() dto: AddEffectDto, @CurrentUser() user: AuthenticatedUser) {
    const command = AddEffectDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<AddEffectsCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Delete(':id/effects/:effectId')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({ operationId: 'deleteEffect', summary: 'Remove an effect', description: 'Removes an effect from the actor.' })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'effectId', description: 'Identifier of the effect' })
  @ApiErrors({ 404: 'Actor round not found' })
  async deleteEffect(@Param('id') id: string, @Param('effectId') effectId: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new DeleteEffectCommand(id, effectId, user.id, user.roles);
    const entity = await this.commandBus.execute<DeleteEffectCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/alerts/:alertId/resolve')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'resolveAlert',
    summary: 'Resolve an alert by hand',
    description:
      'Closes an alert that is handled outside the API, with its outcome when it has one. An alert that is resolved with a roll has its own operation.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'alertId', description: 'Identifier of the alert' })
  @ApiErrors({ 404: 'Actor round or alert not found', 400: 'The alert is resolved with its roll' })
  async resolveAlert(
    @Param('id') id: string,
    @Param('alertId') alertId: string,
    @Body() dto: ResolveAlertDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const command = new ResolveAlertCommand(id, alertId, user.id, user.roles, dto?.outcome, dto?.side, dto?.roll, dto?.bonus);
    const entity = await this.commandBus.execute<ResolveAlertCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/alerts/:alertId/critical-roll')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round, with the critical in `lastCriticalRoll`' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'rollCriticalAlert',
    summary: 'Roll the critical of an alert',
    description:
      'Rolls the critical an alert asks for, applies it as the critical of an attack (hits, injuries and effects) and closes the alert. It covers the criticals of fumbles (which need `criticalType`), movements and maneuvers, cauterization and hazards.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'alertId', description: 'Identifier of the alert' })
  @ApiErrors({ 400: 'err-alert-not-resolvable or validation', 404: 'Actor round or alert not found', 409: 'err-game-finished' })
  async rollCriticalAlert(
    @Param('id') id: string,
    @Param('alertId') alertId: string,
    @Body() dto: ResolveCriticalAlertDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const command = new ResolveCriticalAlertCommand(id, alertId, dto.roll, dto.criticalType, user.id, user.roles);
    const entity = await this.commandBus.execute<ResolveCriticalAlertCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('manage')
  @Post(':id/hazards')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round, with the hazard last in `hazards`' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'resolveHazard',
    summary: 'Resolve a fall or a falling object',
    description:
      'Resolves a fall of the actor or an object that falls on it, as an attack whose strength is the distance fallen. The criticals it causes are left as alerts to roll. Only a game master resolves it.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({
    400: 'err-hazard-invalid-distance, err-fall-control-invalid or validation',
    403: 'Not a manager of the game',
    404: 'Actor round not found',
    409: 'err-game-finished',
  })
  async resolveHazard(@Param('id') id: string, @Body() dto: ResolveHazardDto, @CurrentUser() user: AuthenticatedUser) {
    const command = ResolveHazardDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<ResolveHazardCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('manage')
  @Post(':id/breath')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round, with the breath held' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'startBreath',
    summary: 'Start holding the breath',
    description:
      'The actor starts holding its breath in this round. Once its limit passes, each round raises an alert with an endurance maneuver; failing it starts the suffocation. Only a game master starts it.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({
    400: 'err-breath-already-held, err-breath-dead or validation',
    403: 'Not a manager of the game',
    404: 'Actor round not found',
    409: 'err-game-finished',
  })
  async startBreath(@Param('id') id: string, @Body() dto: StartBreathDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new StartBreathCommand(
      id,
      dto.prepared ?? true,
      dto.underwater ?? false,
      dto.constitutionBonus,
      dto.note?.trim() || null,
      user.id,
      user.roles,
      dto.inactive ?? false,
      dto.meditation ?? false,
    );
    return ActorRoundDto.fromEntity(await this.commandBus.execute<StartBreathCommand, ActorRound>(command));
  }

  @ActorRoundAccess('manage')
  @Delete(':id/breath')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round, breathing again' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'stopBreath',
    summary: 'Stop holding the breath',
    description: 'The actor breathes again: the held breath, its pending checks and the suffocation end.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'err-breath-not-held', 403: 'Not a manager of the game', 404: 'Actor round not found', 409: 'err-game-finished' })
  async stopBreath(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new StopBreathCommand(id, user.id, user.roles);
    return ActorRoundDto.fromEntity(await this.commandBus.execute<StopBreathCommand, ActorRound>(command));
  }

  @ActorRoundAccess('manage')
  @Patch(':id/environment-protection')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'setEnvironmentProtection',
    summary: 'Set the protection from the environment',
    description: 'Marks whether the actor is protected from the extreme temperature of the environment of the game.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 403: 'Not a manager of the game', 404: 'Actor round not found', 409: 'err-game-finished' })
  async setEnvironmentProtection(@Param('id') id: string, @Body() dto: EnvironmentProtectionDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new SetEnvironmentProtectionCommand(id, dto.protected, user.id, user.roles);
    return ActorRoundDto.fromEntity(await this.commandBus.execute<SetEnvironmentProtectionCommand, ActorRound>(command));
  }

  @ActorRoundAccess('act')
  @Post(':id/injuries/:injuryId/treatments')
  @HttpCode(200)
  @ApiOkResponse({ type: MedicalResultDto, description: 'The actor round and the result of the treatment' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'treatInjury',
    summary: 'Treat an injury',
    description:
      'A healer treats an injury of the actor with a medicine roll. The result says whether the treatment works and what it changes in the injury.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'injuryId', description: 'Identifier of the injury' })
  @ApiErrors({ 404: 'Actor round or injury not found' })
  async treatInjury(
    @Param('id') id: string,
    @Param('injuryId') injuryId: string,
    @Body() dto: TreatInjuryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const command = new TreatInjuryCommand(
      id,
      injuryId,
      dto.procedure,
      { healerActorId: dto.healerActorId, healer: dto.healer },
      dto.roll,
      dto.difficulty,
      user.id,
      user.roles,
      {
        unmodifiedRoll: dto.unmodifiedRoll,
        heatHitsRoll: dto.heatHitsRoll,
        heatCriticalRoll: dto.heatCriticalRoll,
        castSupport: dto.castSupport,
        salveModifier: dto.salveModifier,
      },
    );
    const result = await this.commandBus.execute<TreatInjuryCommand, TreatInjuryResult>(command);
    return MedicalResultDto.fromTreatment(result);
  }

  @ActorRoundAccess('act')
  @Patch(':id/injuries/:injuryId')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor health')
  @ApiOperation({ operationId: 'updateInjury', summary: 'Update an injury', description: 'Corrects an injury of the actor by hand.' })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'injuryId', description: 'Identifier of the injury' })
  @ApiErrors({ 404: 'Actor round or injury not found' })
  async updateInjury(
    @Param('id') id: string,
    @Param('injuryId') injuryId: string,
    @Body() dto: UpdateInjuryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const command = new UpdateInjuryCommand(id, injuryId, { ...dto }, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateInjuryCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Delete(':id/injuries/:injuryId')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor health')
  @ApiOperation({ operationId: 'deleteInjury', summary: 'Remove an injury', description: 'Removes an injury from the actor.' })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'injuryId', description: 'Identifier of the injury' })
  @ApiErrors({ 404: 'Actor round or injury not found' })
  async deleteInjury(@Param('id') id: string, @Param('injuryId') injuryId: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new DeleteInjuryCommand(id, injuryId, user.id, user.roles);
    const entity = await this.commandBus.execute<DeleteInjuryCommand, ActorRound>(command);
    return ActorRoundDto.fromEntity(entity);
  }

  @ActorRoundAccess('act')
  @Post(':id/effects/:effectId/stabilize')
  @HttpCode(200)
  @ApiOkResponse({ type: MedicalResultDto, description: 'The actor round and the result of the roll' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'stabilizeEffect',
    summary: 'Stabilize a dying actor',
    description: 'A healer stabilizes a dying actor with a medicine roll against the effect that is killing it.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'effectId', description: 'Identifier of the effect' })
  @ApiErrors({ 404: 'Actor round or effect not found' })
  async stabilize(
    @Param('id') id: string,
    @Param('effectId') effectId: string,
    @Body() dto: MedicalRollDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const command = new StabilizeEffectCommand(
      id,
      effectId,
      { healerActorId: dto.healerActorId, healer: dto.healer },
      dto.roll,
      dto.difficulty,
      user.id,
      user.roles,
    );
    const result = await this.commandBus.execute<StabilizeEffectCommand, StabilizeEffectResult>(command);
    return MedicalResultDto.fromStabilize(result);
  }

  @ActorRoundAccess('act')
  @Post(':id/amputations')
  @HttpCode(200)
  @ApiOkResponse({ type: AmputationResultDto, description: 'The actor round and the result of the amputation' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'amputateLimb',
    summary: 'Amputate a limb',
    description:
      'Emergency amputation of an arm or a leg with a medicine roll. The limb is lost whatever the result; a failure leaves a critical to roll as an alert, and an absolute failure leaves the actor dying.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'err-limb-already-lost or validation', 404: 'Actor round or injury not found', 409: 'err-game-finished' })
  async amputate(@Param('id') id: string, @Body() dto: AmputateLimbDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new AmputateLimbCommand(
      id,
      dto.location,
      dto.side,
      dto.injuryId,
      { healerActorId: dto.healerActorId, healer: dto.healer },
      dto.roll,
      dto.difficulty,
      dto.systemShockRoll,
      user.id,
      user.roles,
    );
    return AmputationResultDto.fromAmputation(await this.commandBus.execute<AmputateLimbCommand, AmputateLimbResult>(command));
  }

  @ActorRoundAccess('act')
  @Post(':id/revive')
  @HttpCode(200)
  @ApiOkResponse({ type: ReviveResultDto, description: 'The actor round and the result of the attempt' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'reviveActor',
    summary: 'Revive a dead actor',
    description:
      'A healer tries to bring back a dead actor with a medicine roll, by respiratory or cardiac resuscitation or by defibrillation. A success leaves the actor unconscious. It is refused when too long has passed since the death or the damage is beyond recovery.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'err-revive-* or validation', 404: 'Actor round not found', 409: 'err-game-finished' })
  async revive(@Param('id') id: string, @Body() dto: ReviveActorDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new ReviveActorCommand(
      id,
      dto.method,
      { healerActorId: dto.healerActorId, healer: dto.healer },
      dto.roll,
      dto.defibrillationDifficulty,
      dto.dangerousSource ?? false,
      dto.shockHitsRoll,
      user.id,
      user.roles,
    );
    return ReviveResultDto.fromRevive(await this.commandBus.execute<ReviveActorCommand, ReviveActorResult>(command));
  }

  @ActorRoundAccess('act')
  @Post(':id/injuries/:injuryId/tourniquet/loosen')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor health')
  @ApiOperation({
    operationId: 'loosenTourniquet',
    summary: 'Loosen a tourniquet',
    description: 'Loosens the tourniquet of an injury, at no cost in action points: it bleeds this round and is tight again from the next.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'injuryId', description: 'Identifier of the injury' })
  @ApiErrors({ 400: 'The injury has no tourniquet', 404: 'Actor round or injury not found' })
  async loosenTourniquet(@Param('id') id: string, @Param('injuryId') injuryId: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new LoosenTourniquetCommand(id, injuryId, user.id, user.roles);
    return ActorRoundDto.fromEntity(await this.commandBus.execute<LoosenTourniquetCommand, ActorRound>(command));
  }

  @ActorRoundAccess('act')
  @Post(':id/drop-items')
  @HttpCode(200)
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'dropItems',
    summary: 'Drop what the actor holds',
    description: 'An actor broken by fear drops what it holds in its hands, at no cost in action points.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiErrors({ 400: 'The actor is not broken (err-action-fear)', 404: 'Actor round not found' })
  async dropItems(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new DropItemsCommand(id, user.id, user.roles);
    return ActorRoundDto.fromEntity(await this.commandBus.execute<DropItemsCommand, ActorRound>(command));
  }

  @ActorRoundAccess('act')
  @Delete(':id/temporary-modifiers/:modifierId')
  @ApiOkResponse({ type: ActorRoundDto, description: 'The actor round after the change' })
  @ApiTags('Actor rounds')
  @ApiOperation({
    operationId: 'deleteTemporaryModifier',
    summary: 'Remove a temporary modifier',
    description: 'Removes a temporary modifier of the actor before it runs out.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the actor round' })
  @ApiParam({ name: 'modifierId', description: 'Identifier of the temporary modifier' })
  @ApiErrors({ 404: 'Actor round or modifier not found' })
  async deleteTemporaryModifier(@Param('id') id: string, @Param('modifierId') modifierId: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new DeleteTemporaryModifierCommand(id, modifierId, user.id, user.roles);
    return ActorRoundDto.fromEntity(await this.commandBus.execute<DeleteTemporaryModifierCommand, ActorRound>(command));
  }
}
