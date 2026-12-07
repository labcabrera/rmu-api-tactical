import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Min, MinLength, ValidateNested } from 'class-validator';
import type { InjurySource } from '../../../domain/value-objects/injury.vo.js';
import {
  ANTIDOTE_SOURCES,
  ANY_POISON,
  type AntidoteSource,
  type InjuryPoison,
  POISON_CATEGORIES,
  POISON_FORMS,
  POISON_SEVERITIES,
  type PoisonAntidote,
  type PoisonCategory,
  type PoisonData,
  type PoisonExposure,
  type PoisonForm,
  type PoisonRr,
  type PoisonSeverity,
  type PoisonStage,
} from '../../../domain/value-objects/poison.vo.js';

@ApiSchema({ description: 'A range of a value of a poison.' })
export class PoisonRangeDto {
  @ApiProperty({ description: 'Lowest value', example: 1 })
  @IsInt()
  min: number;

  @ApiProperty({ description: 'Highest value', example: 10 })
  @IsInt()
  max: number;
}

/** A poison: from the catalog (the client copies its `features.poison`) or described by the game master. */
@ApiSchema({ description: 'A poison, as the catalog describes it.' })
export class PoisonDataDto implements PoisonData {
  @ApiProperty({ required: false, description: 'Catalog item of the poison' })
  @IsOptional()
  @IsString()
  itemTypeId?: string;

  @ApiProperty({ description: 'Name', example: 'Sleeping draught' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ description: 'Category', type: String, enum: POISON_CATEGORIES })
  @IsIn(POISON_CATEGORIES)
  category: PoisonCategory;

  @ApiProperty({ description: 'Level of the poison', example: 5 })
  @IsInt()
  @Min(0)
  level: number;

  @ApiProperty({ description: 'Form it comes in', type: String, enum: POISON_FORMS, required: false })
  @IsOptional()
  @IsIn(POISON_FORMS)
  form?: PoisonForm;

  @ApiProperty({ description: 'Highest severity it reaches', type: String, enum: POISON_SEVERITIES, required: false, nullable: true })
  @IsOptional()
  @IsIn(POISON_SEVERITIES)
  maxSeverity?: PoisonSeverity | null;

  @ApiProperty({ type: PoisonRangeDto, required: false, nullable: true, description: 'Hits taken when the RR fails' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PoisonRangeDto)
  immediateHits?: PoisonRangeDto | null;

  @ApiProperty({ type: PoisonRangeDto, required: false, nullable: true, description: 'Onset of the mild stage, in rounds' })
  @IsOptional()
  @ValidateNested()
  @Type(() => PoisonRangeDto)
  onsetRounds?: PoisonRangeDto | null;
}

@ApiSchema({ description: 'A modifier of a poison resistance roll.' })
export class PoisonRrModifierDto {
  @ApiProperty({ description: 'Name of the modifier', example: 'half-dose' })
  @IsString()
  key: string;

  @ApiProperty({ description: 'Value of the modifier', example: 50 })
  @IsNumber()
  value: number;
}

/** `POST /v1/actor-rounds/:id/poisonings`. */
@ApiSchema({ description: 'The poison that reaches an actor.' })
export class CreatePoisoningDto {
  @ApiProperty({ type: PoisonDataDto })
  @ValidateNested()
  @Type(() => PoisonDataDto)
  poison: PoisonDataDto;
}

/** `POST /v1/actor-rounds/:id/poisonings/:exposureId/resolve`. */
@ApiSchema({ description: 'The resistance roll of a poison exposure.' })
export class ResolvePoisoningDto {
  @ApiProperty({ required: false, description: 'Open-ended roll; missing, the server rolls it' })
  @IsOptional()
  @IsNumber()
  roll?: number;

  @ApiProperty({ required: false, description: 'Poison RR bonus, for an actor without one in its sheet (NPCs)' })
  @IsOptional()
  @IsNumber()
  bonus?: number;

  @ApiProperty({ type: [PoisonRrModifierDto], required: false, description: 'Modifiers of the game master (dose, size...)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PoisonRrModifierDto)
  modifiers?: PoisonRrModifierDto[];
}

/** `POST /v1/actor-rounds/:id/injuries/:injuryId/antidote`. */
@ApiSchema({ description: 'The antidote given.' })
export class GiveAntidoteDto {
  @ApiProperty({ type: String, enum: ANTIDOTE_SOURCES, description: 'item of the catalog, external (not tracked) or magic' })
  @IsIn(ANTIDOTE_SOURCES)
  source: AntidoteSource;

  @ApiProperty({ description: 'Name of the antidote', example: 'Herbal antidote' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ description: 'Identifier of the item type in the catalog', required: false })
  @IsOptional()
  @IsString()
  itemTypeId?: string;

  @ApiProperty({ type: [String], required: false, description: `Poison categories it cures, or ${ANY_POISON}` })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn([...POISON_CATEGORIES, ANY_POISON], { each: true })
  categories?: string[];

  @ApiProperty({ description: 'Level of the antidote', required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  level?: number;

  @ApiProperty({ required: false, nullable: true, description: 'Hours after the exposure it still works' })
  @IsOptional()
  @IsNumber()
  withinHours?: number | null;
}

@ApiSchema({ description: 'A stage of a poisoning: what it does while it lasts.' })
export class PoisonStageDto implements PoisonStage {
  @ApiProperty({ description: 'Severity the stage belongs to', type: String, enum: POISON_SEVERITIES })
  severity: PoisonSeverity;

  @ApiProperty({ description: 'Rounds from the exposure' })
  startsAt: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Rounds from the exposure; null until cured' })
  endsAt: number | null;

  @ApiProperty({ description: 'Penalty to actions' })
  penalty: number;

  @ApiProperty({ description: 'Hits lost each round' })
  hitsPerRound: number;

  @ApiProperty({ description: 'Round the loss of hits ends', type: Number, nullable: true })
  hitsUntil: number | null;

  @ApiProperty({
    description: 'Condition it causes',
    type: String,
    nullable: true,
    enum: ['unconscious', 'coma', 'paralyzed', 'incapacitated', 'dead'],
  })
  condition: PoisonStage['condition'];

  @ApiProperty({ description: 'Round the condition starts', type: Number, nullable: true })
  conditionAt: number | null;

  @ApiProperty({ description: 'Round the condition ends', type: Number, nullable: true })
  conditionUntil: number | null;

  @ApiProperty({ description: 'Whether it never heals' })
  permanent: boolean;

  @ApiProperty({ description: 'Whether the stage has started' })
  started: boolean;

  @ApiProperty({ description: 'Whether the stage has ended' })
  ended: boolean;

  @ApiProperty({ description: 'Whether the condition was applied', required: false })
  conditionApplied?: boolean;
}

@ApiSchema({ description: 'The poison behind a poisoning injury and how it progresses.' })
export class InjuryPoisonDto implements InjuryPoison {
  @ApiProperty({ description: 'Identifier of the item type in the catalog', required: false })
  itemTypeId?: string;

  @ApiProperty({ description: 'Name' })
  name: string;

  @ApiProperty({ description: 'Category', type: String, enum: POISON_CATEGORIES })
  category: PoisonCategory;

  @ApiProperty({ description: 'Level of the poison' })
  level: number;

  @ApiProperty({ description: 'Form it comes in', type: String, enum: POISON_FORMS, required: false })
  form?: PoisonForm;

  @ApiProperty({ type: Object, description: 'roll, bonus, total and failure of the RR' })
  rr: PoisonRr;

  @ApiProperty({ description: 'Severity', type: String, enum: POISON_SEVERITIES })
  severity: PoisonSeverity;

  @ApiProperty({ description: 'Stages of the poisoning', type: [PoisonStageDto] })
  stages: PoisonStageDto[];

  @ApiProperty({ description: 'Rounds since the exposure' })
  elapsedRounds: number;

  @ApiProperty({ description: 'Round the poison reached the actor' })
  exposedAt: string;

  @ApiProperty({ description: 'Whether an antidote stopped it', required: false })
  neutralized?: boolean;

  @ApiProperty({ description: 'Whether it ran its course', required: false })
  finished?: boolean;

  @ApiProperty({ description: 'Antidotes given', type: [Object], required: false })
  antidotes?: PoisonAntidote[];

  static fromEntity(entity: InjuryPoison): InjuryPoisonDto {
    return Object.assign(new InjuryPoisonDto(), structuredClone(entity));
  }
}

@ApiSchema({ description: 'A poison that reached an actor and waits for its resistance roll.' })
export class PoisonExposureDto implements PoisonExposure {
  @ApiProperty({ description: 'Identifier' })
  id: string;

  @ApiProperty({ type: PoisonDataDto })
  poison: PoisonData;

  @ApiProperty({ description: 'How the poison reached the actor', type: Object })
  source: InjurySource;

  @ApiProperty({ description: 'When it was created' })
  createdAt: string;

  static fromEntity(entity: PoisonExposure): PoisonExposureDto {
    return Object.assign(new PoisonExposureDto(), structuredClone(entity));
  }
}
