import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ActorRoundDto } from '../../../../actor-rounds/interfaces/http/dto/actor-round.dto.js';
import { PoisonExposureDto } from '../../../../actor-rounds/interfaces/http/dto/poison.dto.js';
import { ResistanceModifierDto } from '../../../../psychology/interfaces/http/dto/resistance-roll.dto.js';
import type {
  CreatePoisoningResult,
  GiveAntidoteResult,
  ResolvePoisoningResult,
} from '../../../application/cqrs/handlers/poisoning.handlers.js';

@ApiSchema({ description: 'An actor round and the exposure it got.' })
export class PoisonExposureResultDto {
  @ApiProperty({ type: ActorRoundDto })
  actorRound: ActorRoundDto;

  @ApiProperty({ type: PoisonExposureDto })
  exposure: PoisonExposureDto;

  static from(result: CreatePoisoningResult): PoisonExposureResultDto {
    const dto = new PoisonExposureResultDto();
    dto.actorRound = ActorRoundDto.fromEntity(result.actorRound);
    dto.exposure = PoisonExposureDto.fromEntity(result.exposure);
    return dto;
  }
}

@ApiSchema({ description: 'Result of a poison resistance roll.' })
export class PoisonRrDto {
  @ApiProperty({ description: 'The roll' })
  roll: number;

  @ApiProperty({ description: 'Poison RR bonus used' })
  bonus: number;

  @ApiProperty({ description: 'Level of the poison' })
  attackLevel: number;

  @ApiProperty({ type: [ResistanceModifierDto], description: 'Every term of the total' })
  breakdown: ResistanceModifierDto[];

  @ApiProperty({ description: 'Total of the roll with its modifiers' })
  total: number;

  @ApiProperty({ description: 'Total needed to succeed' })
  required: number;

  @ApiProperty({ description: 'Whether the roll resisted' })
  resisted: boolean;

  @ApiProperty({ description: 'How much the roll failed by' })
  failure: number;

  @ApiProperty({ description: 'Severity', required: false, enum: ['mild', 'moderate', 'severe', 'extreme'] })
  severity?: string;
}

@ApiSchema({ description: 'An actor round and the result of the resistance roll.' })
export class ResolvePoisoningResultDto {
  @ApiProperty({ type: ActorRoundDto })
  actorRound: ActorRoundDto;

  @ApiProperty({ type: PoisonRrDto })
  rr: PoisonRrDto;

  @ApiProperty({ required: false, description: 'The poisoning injury, when the RR failed' })
  injuryId?: string;

  static from(result: ResolvePoisoningResult): ResolvePoisoningResultDto {
    const dto = new ResolvePoisoningResultDto();
    dto.actorRound = ActorRoundDto.fromEntity(result.actorRound);
    const { roll, breakdown, total, required, resisted, failure, severity } = result.result;
    dto.rr = { roll, bonus: result.bonus, attackLevel: result.attackLevel, breakdown, total, required, resisted, failure, severity };
    dto.injuryId = result.injury?.id;
    return dto;
  }
}

@ApiSchema({ description: 'What an antidote did.' })
export class AntidoteResultDto {
  @ApiProperty({ type: ActorRoundDto })
  actorRound: ActorRoundDto;

  @ApiProperty({ description: 'Identifier of the injury' })
  injuryId: string;

  @ApiProperty({ description: 'The antidote neutralized the poison' })
  neutralized: boolean;

  static from(result: GiveAntidoteResult): AntidoteResultDto {
    const dto = new AntidoteResultDto();
    dto.actorRound = ActorRoundDto.fromEntity(result.actorRound);
    dto.injuryId = result.injury.id;
    dto.neutralized = result.neutralized;
    return dto;
  }
}
