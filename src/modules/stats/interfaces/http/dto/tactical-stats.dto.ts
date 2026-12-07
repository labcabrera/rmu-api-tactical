import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { CollectionStatsDto } from './collection-stats.dto.js';

@ApiSchema({ description: 'Counts of the API for the administration.' })
export class TacticalStatsDto {
  @ApiProperty({ description: 'Tactical games by status', type: CollectionStatsDto })
  games: CollectionStatsDto;
}
