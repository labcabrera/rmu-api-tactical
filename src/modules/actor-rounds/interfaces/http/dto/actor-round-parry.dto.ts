import { ApiSchema } from '@nestjs/swagger';
import { ActorRoundParry } from '../../../infrastructure/persistence/models/actor-round-childs.model.js';

@ApiSchema({ description: 'A parry an actor has declared in a round.' })
export class ActorRoundParryDto {
  attackName: string;
  parryValue: number;

  static fromEntity(entity: ActorRoundParry): ActorRoundParryDto {
    const dto = new ActorRoundParryDto();
    dto.attackName = entity.attackName;
    dto.parryValue = entity.parryValue;
    return dto;
  }
}
