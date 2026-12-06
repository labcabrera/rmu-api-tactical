import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ActorRoundDefense } from '../../../domain/value-objects/actor-round-defense.vo.js';
import { ActorRoundShieldDto } from './actor-round-shield.dto.js';

@ApiSchema({ description: 'Defensive bonus of an actor in a round and what makes it up.' })
export class ActorRoundDefenseDto {
  @ApiProperty({ description: 'Defensive bonus' })
  bd: number;

  @ApiProperty({ type: Number, description: 'Armor type if all items have the same AT' })
  at: number | null;

  @ApiProperty({ type: Number, description: 'Armor type of the head' })
  headAt: number | null;

  @ApiProperty({ type: Number, description: 'Armor type of the body' })
  bodyAt: number | null;

  @ApiProperty({ type: Number, description: 'Armor type of the arms' })
  armsAt: number | null;

  @ApiProperty({ type: Number, description: 'Armor type of the legs' })
  legsAt: number | null;

  @ApiProperty({ description: 'Shield info', required: false })
  shield: ActorRoundShieldDto | null;

  @ApiProperty({ description: 'Protect value', required: false, example: 0 })
  protect: number;

  static fromEntity(entity: ActorRoundDefense): ActorRoundDefenseDto {
    const dto = new ActorRoundDefenseDto();
    dto.bd = entity.bd;
    dto.at = entity.at;
    dto.headAt = entity.headAt;
    dto.bodyAt = entity.bodyAt;
    dto.armsAt = entity.armsAt;
    dto.legsAt = entity.legsAt;
    dto.shield = entity.shield ? ActorRoundShieldDto.fromEntity(entity.shield) : null;
    dto.protect = entity.protect || 0;
    return dto;
  }
}
