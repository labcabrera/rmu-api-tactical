import { ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsString, ValidateNested } from 'class-validator';
import { ActorRoundPenaltyModifier } from '../../../domain/value-objects/actor-round-penalty-modifier.vo.js';
import { ActorRoundPenalty } from '../../../domain/value-objects/actor-round-penalty.vo.js';

export class ActorRoundPenaltyModifierDto {
  @IsString()
  id: string;

  @IsString()
  source: string;

  @IsNumber()
  value: number;

  static fromEntity(entity: ActorRoundPenaltyModifier): ActorRoundPenaltyModifierDto {
    const dto = new ActorRoundPenaltyModifierDto();
    dto.id = entity.id;
    dto.source = entity.source;
    dto.value = entity.value;
    return dto;
  }
}

@ApiSchema({ description: 'A penalty of an actor in a round.' })
export class ActorRoundPenaltyDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActorRoundPenaltyModifierDto)
  modifiers: ActorRoundPenaltyModifierDto[];

  static fromEntity(entity: ActorRoundPenalty): ActorRoundPenaltyDto {
    const dto = new ActorRoundPenaltyDto();
    dto.modifiers = entity.modifiers.map(m => ActorRoundPenaltyModifierDto.fromEntity(m));
    return dto;
  }
}
