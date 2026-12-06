import { Body, Controller, Inject, Delete, HttpCode, Logger, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { Game } from '../../domain/aggregates/game.js';
import { AddGameFactionsDto } from './dto/add-game-factions.dto.js';
import type { Request } from 'express';
import { ValidationError } from '../../../shared/domain/errors/errors.js';
import { idList } from '../../../shared/interfaces/http/id-list.js';
import { DeleteGameFactionsCommand } from '../../application/cqrs/commands/delete-game-factions.command.js';
import { GameDto } from './dto/game.dto.js';
import { SetGameSidesDto } from './dto/game-side.dto.js';
import { SetGameSidesCommand } from '../../application/cqrs/commands/set-game-sides.command.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { GameAccess, GameAccessGuard } from './security/game-access.guard.js';
import { GAME_GUARD, type GameGuardPort } from '../../application/ports/game-guard.port.js';

@UseGuards(JwtAuthGuard, GameAccessGuard)
@Controller('v1/tactical-games')
export class GameFactionController {
  private readonly logger = new Logger(GameFactionController.name);

  constructor(
    private commandBus: CommandBus,
    @Inject(GAME_GUARD) private readonly gameGuard: GameGuardPort,
  ) {}

  @GameAccess('manage')
  @Post(':id/factions')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'addGameFactions',
    summary: 'Add factions to a game',
    description: 'Adds factions of the campaign to a game, with their characters.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async addFactions(@Param('id') id: string, @Body() dto: AddGameFactionsDto, @CurrentUser() user: AuthenticatedUser) {
    const command = AddGameFactionsDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<AddGameFactionsDto, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Delete(':id/factions')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'deleteGameFactions',
    summary: 'Remove factions from a game',
    description:
      'Takes factions and their actors out of a game. They are given in the `factions` query parameter; a request body with the same field is still read.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiQuery({
    name: 'factions',
    type: String,
    description: 'Identifiers of the factions to remove, separated by commas',
    examples: { two: { value: '7f3c2a9e-5b1d-4c8a-9e2f-1a6b3d4c5e7f,2b8e4d1a-6c3f-4a9b-8d2e-5f7a1c3b9e4d' } },
  })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors({ 400: 'No faction given' })
  async deleteFactions(
    @Param('id') id: string,
    @Query('factions') listed: string | string[] | undefined,
    @Req() request: Request,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // They used to come in a body, which a DELETE should not carry: clients that still send it keep working
    const body = (request.body ?? {}) as { factions?: unknown };
    const factions = idList(listed ?? body.factions);
    if (factions.length === 0) throw new ValidationError('factions is required');
    const command = new DeleteGameFactionsCommand(id, factions, user.id, user.roles);
    const entity = await this.commandBus.execute<DeleteGameFactionsCommand, Game>(command);
    return this.toDto(entity, user);
  }

  /**
   * Workspace spec 100: every side of the game at once, only while it is `created` (409 `err-sides-locked`). The
   * factions have to be an exact partition (`err-sides-invalid`) and a leader an actor of its side
   * (`err-side-leader-invalid`).
   */
  @GameAccess('manage')
  @Put(':id/sides')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'setGameSides',
    summary: 'Set the sides of a game',
    description:
      'Replaces every side of the game at once, only before its first round. Each faction has to be on exactly one side, and the leader of a side has to be one of its actors.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors({ 400: 'Invalid sides or leader', 409: 'The game already started, or version conflict' })
  async setSides(@Param('id') id: string, @Body() dto: SetGameSidesDto, @CurrentUser() user: AuthenticatedUser) {
    const command = SetGameSidesDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<SetGameSidesCommand, Game>(command);
    return this.toDto(entity, user);
  }

  /** The game with the `access` of the caller (workspace spec 072, contract 23). */
  private toDto(game: Game, user: AuthenticatedUser): GameDto {
    return GameDto.fromEntity(game, this.gameGuard.accessOf(game, user.id, user.roles));
  }
}
