import { Body, Controller, Inject, Delete, Get, Req, HttpCode, Logger, Param, Patch, Post, Query, Sse, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { type Observable, takeUntil, timer } from 'rxjs';
import type { Request } from 'express';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { Page } from '../../../shared/application/pagination/page.js';
import { ApplyGameCommand } from '../../application/cqrs/commands/apply-game.command.js';
import { CreateGameCommand } from '../../application/cqrs/commands/create-game.command.js';
import { FinishGameCommand } from '../../application/cqrs/commands/finish-game.command.js';
import { GetFinishPreviewQuery } from '../../application/cqrs/queries/get-finish-preview.query.js';
import type { FinishPreview } from '../../domain/services/tactical-game-outcome.calculator.js';
import { DeleteGameCommand } from '../../application/cqrs/commands/delete-game.command.js';
import { RandomizeInitiativesCommand } from '../../application/cqrs/commands/randomize-initiatives.command.js';
import { StartPhaseCommand } from '../../application/cqrs/commands/start-phase.command.js';
import { StartRoundCommand } from '../../application/cqrs/commands/start-round.command.js';
import { UpdateGameCommand } from '../../application/cqrs/commands/update-game.command.js';
import { GetGameQuery } from '../../application/cqrs/queries/get-game.query.js';
import { GetGamesQuery } from '../../application/cqrs/queries/get-games.query.js';
import { Game } from '../../domain/aggregates/game.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { GameDto, GamePageDto } from './dto/game.dto.js';
import { AtRiskActorDto, FinishGameDto, FinishPreviewDto, TacticalGameOutcomeCharacterDto } from './dto/tactical-game-outcome.dto.js';
import { GamePagedQueryDto } from './dto/game-paged-query.dto.js';
import { UpdateGameDto } from './dto/update-game.dto.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { GameAccess, GameAccessGuard } from './security/game-access.guard.js';
import { GAME_GUARD, type GameGuardPort } from '../../application/ports/game-guard.port.js';
import { GAME_NOTIFIER, type GameNotifier, type GameStreamMessage } from '../../../shared/application/ports/game-notifier.port.js';
import { tokenLifetimeMs } from '../../../shared/interfaces/http/token-lifetime.js';
import { ApiCreated } from '../../../shared/interfaces/http/created-location.js';

@UseGuards(JwtAuthGuard, GameAccessGuard)
@Controller('v1/tactical-games')
export class GameController {
  private readonly logger = new Logger(GameController.name);

  constructor(
    private commandBus: CommandBus,
    private queryBus: QueryBus,
    @Inject(GAME_GUARD) private readonly gameGuard: GameGuardPort,
    @Inject(GAME_NOTIFIER) private readonly notifier: GameNotifier,
  ) {}

  /**
   * Workspace spec 111: the live stream of a game. Only notices travel on it; the client reads the game, its actions and
   * its actor rounds again through their endpoints. It ends when the game is deleted and when the token it was opened
   * with expires: the client opens it again with a fresh one.
   */
  @GameAccess('stream')
  @SkipThrottle()
  @Sse(':id/events')
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'streamGameEvents',
    summary: 'Stream the notices of a game',
    description:
      'A server-sent stream that tells a client something changed in the game, so it reads it again. The events are `ready`, `ping` (heartbeat) and one per change: `game.updated`, `game.phase-started`, `game.round-started`, `game.initiatives-rolled`, `game.finished`, `game.deleted`, `action.declared`, `action.updated`, `action.resolved`, `action.deleted` and `actor-round.updated`. Their data is `{gameId, at, by, client, entity, summary}` and carries no state. The stream ends when the game is deleted and when the token it was opened with expires.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({
    description: 'The stream of notices',
    content: { 'text/event-stream': { schema: { type: 'string', description: 'Server-sent events' } } },
  })
  @ApiErrors({ 404: 'Game not found' })
  events(@Param('id') id: string, @Req() request: Request): Observable<GameStreamMessage> {
    return this.notifier.stream(id).pipe(takeUntil(timer(tokenLifetimeMs(request.headers.authorization))));
  }

  @GameAccess('read')
  @Get(':id')
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'findGameById',
    summary: 'Get a game',
    description:
      'Returns a tactical game with its factions, actors and sides, the round and phase in progress and, once finished, its outcome. `access` tells what the caller may do in it.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 404: 'Game not found' })
  async findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Find game << ${id}`);
    const query = new GetGameQuery(id, user.id, user.roles);
    const entity = await this.queryBus.execute<GetGameQuery, Game>(query);
    return this.toDto(entity, user);
  }

  @Get('')
  @ApiOkResponse({ type: GamePageDto, description: 'A page of games' })
  @ApiErrors()
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'findGames',
    summary: 'Search games',
    description: 'Returns a page of the tactical games the caller takes part in, filtered by an RSQL expression and sorted.',
  })
  async find(@Query() dto: GamePagedQueryDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Find games << ${JSON.stringify(dto)}`);
    const query = new GetGamesQuery(dto.q, dto.page, dto.size, user.id, user.roles, dto.sort);
    const page = await this.queryBus.execute<GetGamesQuery, Page<Game>>(query);
    const mapped = page.content.map(game => this.toDto(game, user));
    return new Page<GameDto>(mapped, page.pagination.page, page.pagination.size, page.pagination.totalElements);
  }

  @GameAccess('create')
  @Post('')
  @ApiBody({ type: CreateGameDto })
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'createGame',
    summary: 'Create a game',
    description:
      'Creates a tactical game for a campaign, with its factions, actors and environment. The game starts as `created` and is played from its first round. Only a game master of the campaign creates it.',
  })
  @ApiCreated(GameDto, 'The game created')
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async create(@Body() dto: CreateGameDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Create game << ${JSON.stringify(dto)}`);
    const command = CreateGameDto.toCommand(dto, user.id, user.roles);
    const entity = await this.commandBus.execute<CreateGameCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Patch(':id')
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'updateGame',
    summary: 'Update a game',
    description:
      'Changes the name, description, image and environment of a game. Some settings, such as the fear rules, can only change before the first round.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async updateSettings(@Param('id') id: string, @Body() dto: UpdateGameDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Update game << ${JSON.stringify(dto)}`);
    const command = UpdateGameDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateGameCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('delete')
  @Delete(':id')
  @HttpCode(204)
  @ApiErrors()
  @ApiNoContentResponse({ description: 'The game was deleted' })
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'deleteGame',
    summary: 'Delete a game',
    description:
      'Deletes a game with its rounds and actions. The characters keep the state they had before the game unless its outcome was applied.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  async delete(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Delete game << ${id}`);
    const command = new DeleteGameCommand(id, user.id, user.roles);
    await this.commandBus.execute(command);
  }

  @GameAccess('manage')
  @Post(':id/rounds/start')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'startRound',
    summary: 'Start the next round',
    description:
      'Closes the round in progress and starts the next one: each actor gets a new round with what carries over (effects, injuries, actions that go on). The first round takes the game to `in_progress`.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async startRound(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Start round for game << ${id}`);
    const command = new StartRoundCommand(id, user.id, user.roles);
    const entity = await this.commandBus.execute<StartRoundCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Post(':id/phases/start')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'startPhase',
    summary: 'Start the next phase',
    description: 'Moves the round to its next phase, where the actors spend their action points of that phase.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async startPhase(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Start phase for game << ${id}`);
    const command = new StartPhaseCommand(id, user.id, user.roles);
    const entity = await this.commandBus.execute<StartPhaseCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Post(':id/initiatives/randomize')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'randomizeInitiatives',
    summary: 'Roll the missing initiatives',
    description: 'Rolls the initiative of every actor that has not declared it in the round in progress.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors()
  async randomizeInitiatives(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Randomize initiatives for game << ${id}`);
    const command = new RandomizeInitiativesCommand(id, user.id, user.roles);
    const entity = await this.commandBus.execute<RandomizeInitiativesCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('read')
  @Get(':id/finish-preview')
  @ApiOkResponse({ type: FinishPreviewDto, description: 'The outcome by character and the actors at risk' })
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'getFinishPreview',
    summary: 'Preview the end of a game',
    description:
      'Returns the outcome the game would finish with for each character, and the actors whose fate has to be decided first because they are dying or missing.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiErrors({ 404: 'Game not found' })
  async finishPreview(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const preview = await this.queryBus.execute<GetFinishPreviewQuery, FinishPreview>(new GetFinishPreviewQuery(id, user.id, user.roles));
    const dto = new FinishPreviewDto();
    dto.gameId = id;
    dto.characters = preview.characters.map(character => TacticalGameOutcomeCharacterDto.fromEntity(character));
    dto.atRisk = preview.atRisk.map(actor => AtRiskActorDto.fromEntity(actor));
    return dto;
  }

  @GameAccess('manage')
  @Post(':id/finish')
  @HttpCode(200)
  @ApiBody({ type: FinishGameDto })
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'finishGame',
    summary: 'Finish a game',
    description:
      'Ends a game in progress and stores its outcome: the hits, injuries, fatigue and items each character leaves with. The fate of every actor at risk has to be given.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, as the caller sees it' })
  @ApiErrors({ 400: 'err-finish-fate-required (details.atRisk), err-game-not-in-progress', 409: 'err-game-finished' })
  async finish(@Param('id') id: string, @Body() dto: FinishGameDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new FinishGameCommand(id, dto.fates || [], user.id, user.roles);
    const entity = await this.commandBus.execute<FinishGameCommand, Game>(command);
    return this.toDto(entity, user);
  }

  @GameAccess('manage')
  @Post(':id/apply')
  @HttpCode(200)
  @ApiTags('Games')
  @ApiOperation({
    operationId: 'applyGame',
    summary: 'Apply the outcome of a game',
    description:
      'Takes the outcome of a finished game to the characters of the campaign. Each character records when it was applied or the error it gave, so the operation can be repeated for the ones that failed.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the game' })
  @ApiOkResponse({ type: GameDto, description: 'The game, with the result by character in its outcome' })
  @ApiErrors({ 400: 'err-game-not-finished', 409: 'err-outcome-already-applied' })
  async applyOutcome(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new ApplyGameCommand(id, user.id, user.roles);
    const entity = await this.commandBus.execute<ApplyGameCommand, Game>(command);
    return this.toDto(entity, user);
  }

  /** The game with the `access` of the caller (workspace spec 072, contract 23). */
  private toDto(game: Game, user: AuthenticatedUser): GameDto {
    return GameDto.fromEntity(game, this.gameGuard.accessOf(game, user.id, user.roles));
  }
}
