import { Body, Controller, Logger, Param, Patch, UseGuards } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { ResolveMedicalCommand, ResolveUseItemCommand } from '../../application/cqrs/commands/medical-action.commands.js';
import { Action } from '../../domain/aggregates/action.js';
import { ActionDto } from './dto/action.dto.js';
import { ResolveMedicalDto, ResolveUseItemDto } from './dto/resolve-medical.dto.js';
import { ActionAccess, ActionAccessGuard } from './security/action-access.guard.js';

/** Workspace spec 068: the resolution of `medical` and `use_item` actions. */
@UseGuards(JwtAuthGuard, ActionAccessGuard)
@Controller('v1/actions')
export class MedicalController {
  private readonly logger = new Logger(MedicalController.name);

  constructor(private commandBus: CommandBus) {}

  @ActionAccess('act')
  @Patch(':id/medical/resolve')
  @ApiBody({ type: ResolveMedicalDto })
  @ApiTags('Medical care and items')
  @ApiOperation({
    operationId: 'resolveMedical',
    summary: 'Resolve a round of medical care',
    description: 'Resolves the next round of a medical action. The first round rolls medicine, and the last one applies the treatment.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Not a medical action, AP below a round, or the round is already resolved', 404: 'Action not found' })
  async resolveMedical(@Param('id') id: string, @Body() dto: ResolveMedicalDto, @CurrentUser() user: AuthenticatedUser) {
    this.logger.debug(`Resolving medical action ${id}: ${JSON.stringify(dto)} for user ${user.id}`);
    const command = new ResolveMedicalCommand(
      id,
      dto.roll,
      dto.unmodifiedRoll,
      dto.heatHitsRoll,
      dto.heatCriticalRoll,
      dto.herbalismRoll,
      user.id,
      user.roles,
    );
    return ActionDto.fromEntity(await this.commandBus.execute<ResolveMedicalCommand, Action>(command));
  }

  @ActionAccess('act')
  @Patch(':id/use-item/resolve')
  @ApiBody({ type: ResolveUseItemDto })
  @ApiTags('Medical care and items')
  @ApiOperation({
    operationId: 'resolveUseItem',
    summary: 'Resolve the use of an item',
    description: 'Resolves the use of an item: a healing item heals its target.',
  })
  @ApiParam({ name: 'id', description: 'Identifier of the action' })
  @ApiOkResponse({ type: ActionDto, description: 'The action after the step' })
  @ApiErrors({ 400: 'Not a use_item action, or AP below its cost', 404: 'Action or item not found' })
  async resolveUseItem(@Param('id') id: string, @Body() dto: ResolveUseItemDto, @CurrentUser() user: AuthenticatedUser) {
    const command = new ResolveUseItemCommand(id, dto.roll, user.id, user.roles);
    return ActionDto.fromEntity(await this.commandBus.execute<ResolveUseItemCommand, Action>(command));
  }
}
