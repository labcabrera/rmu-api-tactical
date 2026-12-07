import { Body, Controller, Delete, Get, HttpCode, Logger, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiBody, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { Page } from '../../../shared/application/pagination/page.js';
import { CatalogPagedQueryDto } from '../../../shared/interfaces/http/dto/paged-rsql-query.js';
import { CompleteActionCommand } from '../../application/cqrs/commands/complete-action.command.js';
import { CreateActionCommand } from '../../application/cqrs/commands/create-action.command.js';
import { DeleteActionCommand } from '../../application/cqrs/commands/delete-action.command.js';
import { ManageActionPointsCommand } from '../../application/cqrs/commands/manage-action-points.command.js';
import { UpdateActionCommand } from '../../application/cqrs/commands/update-action.command.js';
import { GetActionQuery } from '../../application/cqrs/queries/get-action.query.js';
import { GetActionsQuery } from '../../application/cqrs/queries/get-actions.query.js';
import { Action } from '../../domain/aggregates/action.js';
import { ActionDto, ActionPageDto } from './dto/action.dto.js';
import { CompleteActionDto } from './dto/complete-action.dto.js';
import { CreateActionDto } from './dto/create-action.dto.js';
import { ForceResolutionDto } from './dto/force-action.dto.js';
import { UpdateActionDto } from './dto/update-action.dto.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { ActionAccess, ActionAccessGuard } from './security/action-access.guard.js';
import { ApiCreated } from '../../../shared/interfaces/http/created-location.js';

@UseGuards(JwtAuthGuard, ActionAccessGuard)
@Controller('v1/actions')
export class ActionController {
  private readonly logger = new Logger(ActionController.name);

  constructor(
    private commandBus: CommandBus,
    private queryBus: QueryBus,
  ) {}

  @ActionAccess('read')
  @Get(':id')
  @ApiOkResponse({ type: ActionDto, description: 'The action' })
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'findActionById',
    summary: 'Get an action',
    description: 'Returns an action with its type, state, the action points spent in each phase and the detail of its resolution.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiErrors({ 404: 'Action not found' })
  async findById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const query = new GetActionQuery(id, user.id, user.roles);
    const entity = await this.queryBus.execute<GetActionQuery, Action>(query);
    this.logger.debug(`Action found: ${JSON.stringify(entity)}`);
    return ActionDto.fromEntity(entity);
  }

  @Get('')
  @ApiOkResponse({ type: ActionPageDto, description: 'A page of actions' })
  @ApiErrors()
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'findActions',
    summary: 'Search actions',
    description: 'Returns a page of actions filtered by an RSQL expression, usually the ones of a game and round (`gameId==…;round==…`).',
  })
  // rmu-mfe-tactical loads every action of a round in one page (size=1000).
  async find(@Query() dto: CatalogPagedQueryDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Finding actions with query: ${JSON.stringify(dto)}`);
    const query = new GetActionsQuery(dto.q, dto.page, dto.size, user.id, user.roles);
    const page = await this.queryBus.execute<GetActionsQuery, Page<Action>>(query);
    const mapped = page.content.map(action => ActionDto.fromEntity(action));
    return new Page<ActionDto>(mapped, page.pagination.page, page.pagination.size, page.pagination.totalElements);
  }

  @ActionAccess('declare')
  @Post('')
  @ApiBody({ type: CreateActionDto })
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'createAction',
    summary: 'Declare an action',
    description:
      'Declares an action of an actor in the phase in progress: an attack, a movement, a maneuver, a spell, medical care, the use of an item or another one. It spends the first action point and stays open until it is resolved.',
  })
  @ApiCreated(ActionDto, 'The action declared')
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async create(@Body() dto: CreateActionDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Creating action: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = CreateActionDto.toCommand(dto, user.id, user.roles);
    const entity = await this.commandBus.execute<CreateActionCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id')
  @ApiTags('Actions')
  @ApiOperation({ operationId: 'updateAction', summary: 'Update an action', description: 'Changes the description of an action.' })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action' })
  @ApiErrors()
  async updateSettings(@Param('id') id: string, @Body() dto: UpdateActionDto, @CurrentUser() user: AuthenticatedUser) {
    const command = UpdateActionDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<UpdateActionCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The action was deleted' })
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'deleteAction',
    summary: 'Delete an action',
    description: 'Deletes an action and gives back the action points it spent.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiErrors({ 404: 'Action not found' })
  async delete(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new DeleteActionCommand(id, user.id, user.roles);
    await this.commandBus.execute(command);
  }

  @ActionAccess('act')
  @Patch(':id/complete')
  @ApiBody({ type: CompleteActionDto })
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'completeAction',
    summary: 'Complete an action without rolls',
    description: 'Completes an action that needs no roll, such as standing up, dodging or drawing a weapon.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async complete(@Param('id') id: string, @Body() dto: CompleteActionDto, @CurrentUser() user: AuthenticatedUser) {
    const command = CompleteActionDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<CompleteActionCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/spend-ap')
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'spendActionPoint',
    summary: 'Spend an action point',
    description: 'Spends one more action point of the phase in progress on an open action.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'No AP left in the phase, or the action is not open' })
  async spendActionPoint(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new ManageActionPointsCommand(id, 'spend-ap', user.id, user.roles);
    const entity = await this.commandBus.execute<ManageActionPointsCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/hold')
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'holdAction',
    summary: 'Hold an action',
    description: 'Holds an action that already has its maximum action points, to trigger it later in the round.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'The action is not open or has fewer AP than its maximum' })
  async hold(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const command = new ManageActionPointsCommand(id, 'hold', user.id, user.roles);
    const entity = await this.commandBus.execute<ManageActionPointsCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }

  @ActionAccess('act')
  @Patch(':id/force')
  @ApiBody({ type: ForceResolutionDto })
  @ApiTags('Actions')
  @ApiOperation({
    operationId: 'forceAction',
    summary: 'Resolve an action out of turn',
    description:
      'Lets an open action be resolved before its turn, for the reason given: a withdrawal, an opponent passing through, an effect or a decision of the game master.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Bad request, invalid data' })
  async force(@Param('id') id: string, @Body() dto: ForceResolutionDto, @CurrentUser() user: AuthenticatedUser) {
    const command = ForceResolutionDto.toCommand(id, dto, user.id, user.roles);
    const entity = await this.commandBus.execute<ManageActionPointsCommand, Action>(command);
    return ActionDto.fromEntity(entity);
  }
}
