import { Body, Controller, Logger, Param, Patch, UseGuards } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { ApplyAttackCommand } from '../../application/cqrs/commands/apply-attack.command.js';
import { DeclareParryCommand } from '../../application/cqrs/commands/declare-parry.command.js';
import { PrepareAttackCommand } from '../../application/cqrs/commands/prepare-attack.command.js';
import { UpdateAttackRollCommand } from '../../application/cqrs/commands/update-attack-roll.command.js';
import { UpdateCriticalRollCommand } from '../../application/cqrs/commands/update-critical-roll.command.js';
import { UpdateFumbleRollCommand } from '../../application/cqrs/commands/update-fumble-roll.command.js';
import { Action } from '../../domain/aggregates/action.js';
import { ActionDto } from './dto/action.dto.js';
import { DeclareParryDto } from './dto/declare-parry.dto.js';
import { PrepareAttackDto } from './dto/prepare-attack.dto.js';
import { UpdateAttackRollDto } from './dto/update-attack-roll.dto.js';
import { UpdateCriticalRollDto } from './dto/update-critical-roll.dto.js';
import { UpdateFumbleRollDto } from './dto/update-fumble-roll.dto.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { ActionAccess, ActionAccessGuard } from './security/action-access.guard.js';

@UseGuards(JwtAuthGuard, ActionAccessGuard)
@Controller('v1/actions')
export class AttackController {
  private readonly logger = new Logger(AttackController.name);

  constructor(private commandBus: CommandBus) {}

  @ActionAccess('act')
  @Patch(':id/attack/prepare')
  @ApiBody({ type: PrepareAttackDto })
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'prepareAttack',
    summary: 'Prepare an attack',
    description:
      'Sets the targets of an attack and what modifies it: the weapon, the offensive bonus kept for parrying, the position, cover and other modifiers. The attack then waits for the parries of the defenders.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async prepareAttack(@Param('id') id: string, @Body() dto: PrepareAttackDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Preparing attack: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = PrepareAttackDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<PrepareAttackCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('participate')
  @Patch(':id/attack/parry')
  @ApiBody({ type: DeclareParryDto })
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'declareParry',
    summary: 'Declare the parries',
    description:
      'The defenders of an attack declare how much they parry and their shield maneuvers. A participant of the game declares for its own actors.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data; err-shield-maneuver-not-needed' })
  async declareParry(@Param('id') id: string, @Body() dto: DeclareParryDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Declaring parry: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = DeclareParryDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<DeclareParryCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/attack/roll')
  @ApiBody({ type: UpdateAttackRollDto })
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'updateAttackRoll',
    summary: 'Set the attack roll',
    description:
      'Stores the roll of an attack against a target and reads its result from the attack table: hits and, if any, the critical or fumble to roll.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data; err-shield-maneuver-required while a Shield maneuver is pending' })
  async updateAttackRoll(@Param('id') id: string, @Body() dto: UpdateAttackRollDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Updating attack roll: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = UpdateAttackRollDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateAttackRollCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/attack/critical-roll')
  @ApiBody({ type: UpdateCriticalRollDto })
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'updateCriticalRoll',
    summary: 'Set a critical roll',
    description: 'Stores the roll of a critical of an attack and reads its result from the critical table.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async updateCriticalRoll(@Param('id') id: string, @Body() dto: UpdateCriticalRollDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Updating critical roll: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = UpdateCriticalRollDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateCriticalRollCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/attack/fumble-roll')
  @ApiBody({ type: UpdateFumbleRollDto })
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'updateFumbleRoll',
    summary: 'Set a fumble roll',
    description: 'Stores the roll of a fumble of an attack and reads its result from the fumble table.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async updateFumbleRoll(@Param('id') id: string, @Body() dto: UpdateFumbleRollDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Updating fumble roll: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = UpdateFumbleRollDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateFumbleRollCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/attack/apply')
  @ApiTags('Attacks')
  @ApiOperation({
    operationId: 'applyAttack',
    summary: 'Apply an attack',
    description: 'Applies the results of an attack to its targets (hits, injuries and effects) and completes the action.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async applyAttack(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Applying attack ${id} for user ${user.id}`);
    const command = new ApplyAttackCommand(id, user.id, user.roles);
    const entity = await this.commandBus.execute<ApplyAttackCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }
}
