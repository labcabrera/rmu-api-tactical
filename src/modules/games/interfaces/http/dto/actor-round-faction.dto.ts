import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ActorRoundFaction } from '../../../../actor-rounds/domain/value-objects/actor-round-faction.vo.js';

@ApiSchema({ description: 'The faction of an actor in a round.' })
export class ActorRoundFactionDto {
  constructor(id = '', name = '') {
    this.id = id;
    this.name = name;
  }

  @ApiProperty({ description: 'Faction identifier', example: 'faction-001' })
  id: string;

  @ApiProperty({ description: 'Faction name', example: 'Goblins' })
  name: string;

  static fromEntity(entity: ActorRoundFaction): ActorRoundFactionDto {
    const dto = new ActorRoundFactionDto();
    dto.id = entity.id;
    dto.name = entity.name;
    return dto;
  }
}
