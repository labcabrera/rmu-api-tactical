import { Body, Controller, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import {
  ApplySpellCommand,
  PreviewSpellQuery,
  ResolveSpellResistanceCommand,
  RollSpellCommand,
  RollSpellFailureCommand,
} from '../../application/cqrs/commands/spell.commands.js';
import type { SpellPreview } from '../../application/cqrs/handlers/spell.handlers.js';
import { Action } from '../../domain/aggregates/action.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { ActionDto } from './dto/action.dto.js';
import {
  ApplySpellDto,
  PreviewSpellDto,
  ResolveSpellResistanceDto,
  RollSpellDto,
  RollSpellFailureDto,
  SpellPreviewDto,
} from './dto/action-spell.dto.js';
import { ActionAccess, ActionAccessGuard } from './security/action-access.guard.js';

/** Resolution of `cast_spell` actions (spec 030): SCR, spell failure, resistance rolls and power points. */
@UseGuards(JwtAuthGuard, ActionAccessGuard)
@Controller('v1/actions')
@ApiErrors({ 400: 'Bad request, invalid data or step', 404: 'Action not found' })
export class SpellController {
  constructor(
    private commandBus: CommandBus,
    private queryBus: QueryBus,
  ) {}

  @ActionAccess('read')
  @Post(':id/spell/preview')
  @HttpCode(200)
  @ApiBody({ type: PreviewSpellDto })
  @ApiTags('Spells')
  @ApiOperation({
    operationId: 'previewSpell',
    summary: 'Preview a spell cast',
    description: 'Returns the modifiers the casting roll would have with some choices. Nothing is stored.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: SpellPreviewDto, description: 'The modifiers of the casting roll' })
  async preview(@Param('id') id: string, @Body() dto: PreviewSpellDto, @CurrentUser() user: AuthenticatedUser) {
    const preview = await this.queryBus.execute<PreviewSpellQuery, SpellPreview>(
      new PreviewSpellQuery(id, dto.options ?? {}, user.id, user.roles),
    );
    return SpellPreviewDto.fromPreview(preview);
  }

  @ActionAccess('act')
  @Patch(':id/spell/roll')
  @ApiBody({ type: RollSpellDto })
  @ApiTags('Spells')
  @ApiOperation({
    operationId: 'rollSpell',
    summary: 'Set the casting roll',
    description: 'Stores the casting roll of a spell with its choices and works out whether the cast succeeds.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  async roll(@Param('id') id: string, @Body() dto: RollSpellDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new RollSpellCommand(id, dto.options ?? {}, dto.roll, user.id, user.roles, {
      unmodified: dto.unmodified,
      dice: dto.dice,
      spasmRounds: dto.spasmRounds,
    });
    return ActionDto.fromEntity(await this.commandBus.execute<RollSpellCommand, Action>(command));
  }

  @ActionAccess('act')
  @Patch(':id/spell/failure-roll')
  @ApiBody({ type: RollSpellFailureDto })
  @ApiTags('Spells')
  @ApiOperation({
    operationId: 'rollSpellFailure',
    summary: 'Set the spell failure roll',
    description: 'Stores the failure roll of a cast whose casting roll failed, and applies its result.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  async failureRoll(@Param('id') id: string, @Body() dto: RollSpellFailureDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new RollSpellFailureCommand(id, dto.roll, dto.realm, user.id, user.roles);
    return ActionDto.fromEntity(await this.commandBus.execute<RollSpellFailureCommand, Action>(command));
  }

  @ActionAccess('act')
  @Patch(':id/spell/resistance-rolls')
  @ApiBody({ type: ResolveSpellResistanceDto })
  @ApiTags('Spells')
  @ApiOperation({
    operationId: 'resolveSpellResistance',
    summary: 'Resolve the resistance to a spell',
    description: 'Stores the resistance rolls of the targets of a successful cast.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  async resistanceRolls(@Param('id') id: string, @Body() dto: ResolveSpellResistanceDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new ResolveSpellResistanceCommand(id, dto.targets, user.id, user.roles);
    return ActionDto.fromEntity(await this.commandBus.execute<ResolveSpellResistanceCommand, Action>(command));
  }

  @ActionAccess('act')
  @Patch(':id/spell/apply')
  @ApiBody({ type: ApplySpellDto })
  @ApiTags('Spells')
  @ApiOperation({
    operationId: 'applySpell',
    summary: 'Apply a spell',
    description: 'Spends the power points of the cast and completes the action.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  async apply(@Param('id') id: string, @Body() dto: ApplySpellDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new ApplySpellCommand(id, dto.powerPoints, user.id, user.roles);
    return ActionDto.fromEntity(await this.commandBus.execute<ApplySpellCommand, Action>(command));
  }
}
