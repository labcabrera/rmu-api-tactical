import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { DeclareDefenseModeCommand } from '../../../application/cqrs/commands/declare-defense-mode.command.js';
import { ActorRoundDefenseMode, DEFENSE_LEVELS } from '../../../domain/value-objects/actor-round-defense-mode.vo.js';
import type { DefenseLevel } from '../../../domain/value-objects/actor-round-defense-mode.vo.js';

@ApiSchema({ description: 'How an actor defends in a round: dodge and shield block.' })
export class ActorRoundDefenseModeDto {
  @ApiProperty({ type: String, description: 'Dodge declared this round', enum: DEFENSE_LEVELS, example: 'none' })
  dodge: DefenseLevel;

  @ApiProperty({ type: String, description: 'Shield block declared this round', enum: DEFENSE_LEVELS, example: 'passive' })
  block: DefenseLevel;

  @ApiProperty({
    description: 'The full dodge was declared with Adrenal Defense, without the 4 AP dodge action',
    required: false,
  })
  adrenal?: boolean;

  static fromEntity(entity: ActorRoundDefenseMode): ActorRoundDefenseModeDto {
    const dto = new ActorRoundDefenseModeDto();
    dto.dodge = entity.dodge;
    dto.block = entity.block;
    if (entity.adrenal) dto.adrenal = true;
    return dto;
  }
}

@ApiSchema({ description: 'The dodge and shield block an actor declares.' })
export class DeclareDefenseModeDto {
  @ApiProperty({
    type: String,
    description: 'Dodge (full only with a 4 AP dodge action, or with Adrenal Defense); kept when missing',
    enum: DEFENSE_LEVELS,
    required: false,
  })
  @IsOptional()
  @IsIn(DEFENSE_LEVELS)
  dodge?: DefenseLevel;

  @ApiProperty({
    type: String,
    description: 'Shield block (full only with a 4 AP dodge action); kept when missing',
    enum: DEFENSE_LEVELS,
    required: false,
  })
  @IsOptional()
  @IsIn(DEFENSE_LEVELS)
  block?: DefenseLevel;

  static toCommand(id: string, dto: DeclareDefenseModeDto, userId: string, roles: string[]): DeclareDefenseModeCommand {
    return new DeclareDefenseModeCommand(id, dto.dodge, dto.block, userId, roles);
  }
}
