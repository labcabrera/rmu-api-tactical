import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ActorRoundMovement } from '../../../domain/value-objects/actor-round-movement.vo.js';

@ApiSchema({ description: 'Movement of an actor in a round: its rate and what it has moved.' })
export class ActorRoundMovementDto {
  @ApiProperty({ description: 'Base movement rate', example: 6 })
  bmr: number;

  @ApiProperty({ description: 'Movement penalty', example: 0 })
  penalty: number;

  @ApiProperty({ description: 'Max pace', example: 'normal' })
  maxPace: string;

  @ApiProperty({ description: 'Base difficulty', example: 'normal' })
  baseDifficulty: string;

  @ApiProperty({ description: 'Armour and load penalty of the dodge, without Beast of Burden', example: -10 })
  dodgePenalty: number;

  static fromEntity(entity: ActorRoundMovement): ActorRoundMovementDto {
    const dto = new ActorRoundMovementDto();
    dto.bmr = entity.bmr;
    dto.penalty = entity.penalty;
    dto.maxPace = entity.maxPace;
    dto.baseDifficulty = entity.baseDifficulty;
    dto.dodgePenalty = ActorRoundMovement.dodgePenaltyOf(entity);
    return dto;
  }
}
