import { Controller, Get, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard.js';
import { ApiErrors } from '../../../shared/interfaces/http/api-errors.decorator.js';
import type { AuthenticatedUser } from '../../../shared/interfaces/http/authenticated-request.js';
import { CurrentUser } from '../../../shared/interfaces/http/current-user.decorator.js';
import { GetStatsQuery } from '../../application/cqrs/queries/get-stats.query.js';
import type { TacticalStats } from '../../domain/tactical-stats.js';
import { TacticalStatsDto } from './dto/tactical-stats.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/stats')
export class StatsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiTags('Stats')
  @ApiOperation({
    operationId: 'getStats',
    summary: 'Get the counts of the API',
    description: 'Returns counts of games, rounds and actions for the administration. Only administrators read it.',
  })
  @ApiOkResponse({ type: TacticalStatsDto, description: 'The counts' })
  @ApiErrors({ 403: 'Not an administrator' })
  get(@CurrentUser() user: AuthenticatedUser): Promise<TacticalStats> {
    return this.queryBus.execute<GetStatsQuery, TacticalStats>(new GetStatsQuery(user.roles));
  }
}
