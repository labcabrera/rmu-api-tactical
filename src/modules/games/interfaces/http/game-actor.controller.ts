import { Body, Controller, Inject, Delete, HttpCode, Logger, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { AddGameActorsCommand } from '../../application/cqrs/commands/add-game-actors.command.js';
import { DeleteGameActorsCommand } from '../../application/cqrs/commands/delete-game-actors.command.js';
import { Game } from '../../domain/aggregates/game.js';
import { AddGameActorsDto } from './dto/add-game-actors.dto.js';
import type { Request } from 'express';
import { ValidationError } from '../../../shared/domain/errors/errors.js';
import { idList } from '../../../shared/interfaces/http/id-list.js';
import { GameDto } from './dto/game.dto.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { GameAccess, GameAccessGuard } from './security/game-access.guard.js';
import { GAME_GUARD, type GameGuardPort } from '../../application/ports/game-guard.port.js';

@UseGuards(JwtAuthGuard, GameAccessGuard)
@Controller('v1/tactical-games')
export class GameActorController {
  private readonly logger = new Logger(GameActorController.name);

  constructor(
    private commandBus: CommandBus,
    @Inject(GAME_GUARD) private readonly gameGuard: GameGuardPort,
  ) {}

  @GameAccess('manage')
  @Post(':id/actors')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'addActors',
    summary: 'Add actors to a game',
    description: 'Adds characters and NPCs to a game. NPCs join only before the first round, one actor per specimen.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async addActors(@Param('id') id: string, @Body() dto: AddGameActorsDto, @CurrentUser() user: AuthenticatedUser) {
    const command = AddGameActorsDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<AddGameActorsCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Delete(':id/actors')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'deleteGameActors',
    summary: 'Remove actors from a game',
    description:
      'Takes actors out of a game. They are given in the `actors` query parameter; a request body with the same field is still read.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiQuery({
    name: 'actors',
    type: String,
    description: 'Identifiers of the actors to remove, separated by commas',
    examples: { two: { value: '7f3c2a9e-5b1d-4c8a-9e2f-1a6b3d4c5e7f,2b8e4d1a-6c3f-4a9b-8d2e-5f7a1c3b9e4d' } },
  })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors({ 400: 'No actor given' })
  async deleteActors(
    @Param('id') id: string,
    @Query('actors') listed: string | string[] | undefined,
    @Req() request: Request,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // They used to come in a body, which a DELETE should not carry: clients that still send it keep working
    const body = (request.body ?? {}) as { actors?: unknown };
    const actors = idList(listed ?? body.actors);
    if (actors.length === 0) throw new ValidationError('actors is required');
    const command = new DeleteGameActorsCommand(id, actors, user.id, user.roles);
    const entity = await this.commandBus.execute<DeleteGameActorsCommand, Game>(command);
    return this.toDto(entity, user);
  }

  /** The game with the `access` of the caller (workspace spec 072, contract 23). */
  private toDto(game: Game, user: AuthenticatedUser): GameDto {
    return GameDto.fromEntity(game, this.gameGuard.accessOf(game, user.id, user.roles));
  }
}
