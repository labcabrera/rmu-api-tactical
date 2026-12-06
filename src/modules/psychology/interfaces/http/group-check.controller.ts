import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { GameAccess, GameAccessGuard } from '../../../games/interfaces/http/security/game-access.guard.js';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import { GetFrightLevelsQuery } from '../../application/cqrs/commands/fear-effect.commands.js';
import type { FrightLevels } from '../../application/cqrs/handlers/fear-effect.handlers.js';
import { FrightLevelsDto } from './dto/fear-effect.dto.js';
import { FearCheckCommand, MoraleCheckCommand, RallyCheckCommand } from '../../application/cqrs/commands/group-check.commands.js';
import type { GroupCheckResult } from '../../application/cqrs/group-check.result.js';
import { FearEaseCommand } from '../../application/cqrs/commands/fear-ease.command.js';
import type { FearEaseResult } from '../../application/cqrs/handlers/fear-ease.handler.js';
import { FearEaseDto, FearEaseResultDto } from './dto/fear-ease.dto.js';
import { FearCheckDto, GroupCheckResultDto, LeaderRollDto, MoraleCheckDto } from './dto/group-check.dto.js';

/** Fear, morale and rally checks of a group of a tactical game (workspace spec 022): game managers only; the fright levels for any reader. */
@UseGuards(JwtAuthGuard, GameAccessGuard)
@Controller('v1/tactical-games')
export class GroupCheckController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @GameAccess('manage')
  @Post(':id/fear-checks')
  @HttpCode(200)
  @ApiOkResponse({ type: GroupCheckResultDto, description: 'The result by actor' })
  @ApiTags('Fear, morale and resistance')
  @ApiOperation({
    operationId: 'fearCheck',
    summary: 'Check the fear of a group',
    description: 'Resolves the fear resistance roll of every actor of a group against a fright level, and applies the result to each one.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 400: 'Invalid group, leader or fright level', 404: 'Game or actor not found' })
  async fearCheck(@Param('id') id: string, @Body() dto: FearCheckDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.commandBus.execute<FearCheckCommand, GroupCheckResult>(new FearCheckCommand(id, dto, user.id, user.roles));
    return GroupCheckResultDto.from(result);
  }

  /** Workspace spec 100, decision 22: a side won the round, its standing members lose their balk and retreat. */
  @GameAccess('manage')
  @Post(':id/fear-ease')
  @HttpCode(200)
  @ApiOkResponse({ type: FearEaseResultDto, description: 'The actors whose fear was eased' })
  @ApiTags('Fear, morale and resistance')
  @ApiOperation({
    operationId: 'fearEase',
    summary: 'Ease the fear of a side',
    description: 'A side won the round: its standing members stop balking and retreating.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 400: 'Game not started', 404: 'Game or side not found' })
  async fearEase(@Param('id') id: string, @Body() dto: FearEaseDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new FearEaseCommand(id, dto.sideId, user.id, user.roles);
    return FearEaseResultDto.from(await this.commandBus.execute<FearEaseCommand, FearEaseResult>(command));
  }

  @GameAccess('manage')
  @Post(':id/morale-checks')
  @HttpCode(200)
  @ApiOkResponse({ type: GroupCheckResultDto, description: 'The result by actor' })
  @ApiTags('Fear, morale and resistance')
  @ApiOperation({
    operationId: 'moraleCheck',
    summary: 'Check the morale of a group',
    description: 'Resolves the morale roll of the leader of a group and applies its result to the followers.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 400: 'Invalid group or leader', 404: 'Game or actor not found' })
  async moraleCheck(@Param('id') id: string, @Body() dto: MoraleCheckDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new MoraleCheckCommand(id, dto, user.id, user.roles);
    return GroupCheckResultDto.from(await this.commandBus.execute<MoraleCheckCommand, GroupCheckResult>(command));
  }

  @GameAccess('manage')
  @Post(':id/rally-checks')
  @HttpCode(200)
  @ApiOkResponse({ type: GroupCheckResultDto, description: 'The result by actor' })
  @ApiTags('Fear, morale and resistance')
  @ApiOperation({
    operationId: 'rallyCheck',
    summary: 'Rally the followers of a leader',
    description: 'Resolves the roll of a leader to bring back the frightened members of its group.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 400: 'Invalid group or leader, or nobody afraid', 404: 'Game or actor not found' })
  async rallyCheck(@Param('id') id: string, @Body() dto: LeaderRollDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new RallyCheckCommand(id, dto, user.id, user.roles);
    return GroupCheckResultDto.from(await this.commandBus.execute<RallyCheckCommand, GroupCheckResult>(command));
  }

  @GameAccess('read')
  @Get(':id/fright-levels')
  @ApiOkResponse({ type: FrightLevelsDto, description: 'The fright levels and their thresholds' })
  @ApiTags('Fear, morale and resistance')
  @ApiOperation({
    operationId: 'getFrightLevels',
    summary: 'List the fright levels',
    description:
      'Returns the fright levels with their modifiers, and how many fallen allies raise each one. Any participant of the game reads it.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 404: 'Game not found' })
  async frightLevels(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const query = new GetFrightLevelsQuery(id, user.id, user.roles);
    return FrightLevelsDto.from(await this.queryBus.execute<GetFrightLevelsQuery, FrightLevels>(query));
  }
}
