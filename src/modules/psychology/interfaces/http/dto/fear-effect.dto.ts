import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ActorRoundDto } from '../../../../actor-rounds/interfaces/http/dto/actor-round.dto.js';
import type { FearEffectResult, FrightLevels } from '../../../application/cqrs/handlers/fear-effect.handlers.js';
import type { FailureSeverity, FearState } from '../../../domain/value-objects/psychology-tables.vo.js';

@ApiSchema({ description: 'What frightened an actor.' })
export class FearEffectSourceDto {
  @ApiProperty({ required: false, description: 'Actor of the game that frightened' })
  @IsOptional()
  @IsString()
  actorId?: string;

  @ApiProperty({ required: false, description: 'Name of what frightened' })
  @IsOptional()
  @IsString()
  name?: string;
}

/** Workspace spec 068, decision 15: the result of an individual fear RR. */
@ApiSchema({ description: 'The fear result to apply to an actor.' })
export class ApplyFearEffectDto {
  @ApiProperty({ type: String, enum: ['mild', 'moderate', 'severe', 'extreme'], description: 'Failure severity of the RR' })
  @IsIn(['mild', 'moderate', 'severe', 'extreme'])
  severity: FailureSeverity;

  @ApiProperty({ type: FearEffectSourceDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => FearEffectSourceDto)
  source?: FearEffectSourceDto;
}

@ApiSchema({ description: 'The fear state an actor is left in.' })
export class FearEffectResultDto {
  @ApiProperty({ description: 'Fear state of the actor', type: String, enum: ['balk', 'retreat', 'routed', 'broken'] })
  fearState: FearState;

  @ApiProperty({ description: 'The fear effect the actor ends with (the worst state)' })
  effect: { id: string; status: string };

  @ApiProperty({ description: 'The actor already had that state or a worse one' })
  unchanged: boolean;

  @ApiProperty({ type: ActorRoundDto })
  actorRound: ActorRoundDto;

  static from(result: FearEffectResult): FearEffectResultDto {
    return {
      fearState: result.fearState,
      effect: { id: result.effect.id, status: result.effect.status },
      unchanged: result.unchanged,
      actorRound: ActorRoundDto.fromEntity(result.actorRound),
    };
  }
}

@ApiSchema({ description: 'A fright level.' })
export class FrightLevelDto {
  @ApiProperty({ description: 'Name of the fright level' })
  key: string;

  @ApiProperty({ description: 'Position of the level, from the mildest' })
  level: number;
}

@ApiSchema({ description: 'The share of fallen allies that raises a fright level.' })
export class FallenThresholdDto {
  @ApiProperty({ description: 'Share of fallen allies (0-1)' })
  minShare: number;

  @ApiProperty({ description: 'The share must be above minShare (true) or at least minShare (false)' })
  exclusive: boolean;

  @ApiProperty({ description: 'Fright level' })
  frightLevel: number;
}

/** Workspace spec 068 (S12 b): the fright levels of Table 14-3a for any participant. */
@ApiSchema({ description: 'The fright levels and what triggers them.' })
export class FrightLevelsDto {
  @ApiProperty({ description: 'The fright levels, from the mildest', type: [FrightLevelDto] })
  frightLevels: FrightLevelDto[];

  @ApiProperty({ description: 'Modifier of each fright level to the roll', type: [FrightLevelDto] })
  frightLevelModifiers: FrightLevelDto[];

  @ApiProperty({ description: 'Share of fallen allies that raises each level', type: [FallenThresholdDto] })
  fallenThresholds: FallenThresholdDto[];

  static from(levels: FrightLevels): FrightLevelsDto {
    return { ...levels };
  }
}
