import { LostLimbDto } from '../../../../actor-rounds/interfaces/http/dto/lost-limb.dto.js';
import { ItemConsumedDto, TemporaryModifierDto } from '../../../../actor-rounds/interfaces/http/dto/temporary-modifier.dto.js';
import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsIn, IsString, ValidateNested } from 'class-validator';
import type { CharacterCondition } from '../../../../actor-rounds/domain/value-objects/injury.vo.js';
import { InjuryDto } from '../../../../actor-rounds/interfaces/http/dto/actor-round-injury.dto.js';
import { HpBySourceDto, HpLogEntryDto } from '../../../../actor-rounds/interfaces/http/dto/hp-log-entry.dto.js';
import { type ActorFate, type AtRiskActor, CHARACTER_FATES } from '../../../domain/value-objects/tactical-game-outcome.vo.js';
import type {
  CharacterFate,
  TacticalGameOutcome,
  TacticalGameOutcomeCharacter,
  TacticalItemOutcome,
} from '../../../domain/value-objects/tactical-game-outcome.vo.js';

@ApiSchema({ description: 'Hits of a character at the start and at the end of a game.' })
export class OutcomeHpDto {
  @ApiProperty({ description: 'Hits at the start of the game' })
  start: number;

  @ApiProperty({ description: 'Hits at the end of the game' })
  end: number;

  @ApiProperty({ description: 'end - start' })
  delta: number;
}

@ApiSchema({ description: 'What a game leaves in a character: hits, fatigue, injuries, items and fate.' })
export class TacticalGameOutcomeCharacterDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  actorId: string;

  @ApiProperty({ description: 'Identifier of the character in the campaign' })
  characterId: string;

  @ApiProperty({ description: 'Name' })
  name: string;

  @ApiProperty({ type: OutcomeHpDto })
  hp: OutcomeHpDto;

  @ApiProperty({
    type: OutcomeHpDto,
    required: false,
    description: 'Fatigue penalty points (0-50) at the start and end of the game; missing keeps the fatigue',
  })
  fatigue?: OutcomeHpDto;

  @ApiProperty({ type: [HpLogEntryDto], description: 'Every change of the hits in the game, by round' })
  hpLog: HpLogEntryDto[];

  @ApiProperty({ type: HpBySourceDto, description: 'Totals of the hits log by kind and by attacker' })
  hpBySource: HpBySourceDto;

  @ApiProperty({ type: [InjuryDto], description: 'Final state of every injury of the actor' })
  injuries: InjuryDto[];

  @ApiProperty({ description: 'Injuries the character got in the game', type: [String] })
  injuriesAdded: string[];

  @ApiProperty({ description: 'Injuries the character had that changed in the game', type: [String] })
  injuriesUpdated: string[];

  @ApiProperty({ description: 'Injuries the character had that healed in the game', type: [String] })
  injuriesHealed: string[];

  @ApiProperty({ type: [Object], description: 'Dead, unconscious or permanently unconscious at the end' })
  conditions: CharacterCondition[];

  @ApiProperty({ type: [String], description: 'Conditions it brought that ended in the game' })
  conditionsResolved: string[];

  @ApiProperty({
    description: 'Fate of the actor: what happens to it after the game',
    type: String,
    enum: CHARACTER_FATES,
    required: false,
  })
  fate?: CharacterFate;

  @ApiProperty({ type: [Object], description: 'Modifiers the items of the character got in the game' })
  items: TacticalItemOutcome[];

  @ApiProperty({ type: [ItemConsumedDto], description: 'Units of strategic items spent in the game' })
  itemsConsumed: ItemConsumedDto[];

  @ApiProperty({ type: [TemporaryModifierDto], description: 'Temporary modifiers created in the game' })
  temporaryModifiers: TemporaryModifierDto[];

  @ApiProperty({ type: [LostLimbDto], description: 'Every limb lost at the end of the game' })
  lostLimbs: LostLimbDto[];

  @ApiProperty({ description: 'When the outcome was applied to the character', required: false })
  appliedAt?: string;

  @ApiProperty({ required: false, description: 'Error of the last attempt to apply it' })
  error?: string;

  static fromEntity(entity: TacticalGameOutcomeCharacter): TacticalGameOutcomeCharacterDto {
    return Object.assign(new TacticalGameOutcomeCharacterDto(), entity, {
      hp: Object.assign(new OutcomeHpDto(), entity.hp),
      fatigue: entity.fatigue ? Object.assign(new OutcomeHpDto(), entity.fatigue) : undefined,
      hpLog: (entity.hpLog || []).map(entry => HpLogEntryDto.fromEntity(entry)),
      hpBySource: HpBySourceDto.fromEntity(entity.hpBySource ?? { byKind: {}, byAttacker: [] }),
      injuries: (entity.injuries || []).map(injury => InjuryDto.fromEntity(injury)),
      conditionsResolved: entity.conditionsResolved || [],
      items: (entity.items || []).map(item => ({ ...item, modifiers: item.modifiers.map(modifier => ({ ...modifier })) })),
      itemsConsumed: (entity.itemsConsumed || []).map(each => ItemConsumedDto.fromEntity(each)),
      temporaryModifiers: (entity.temporaryModifiers || []).map(each => TemporaryModifierDto.fromEntity(each)),
      lostLimbs: (entity.lostLimbs || []).map(each => LostLimbDto.fromEntity(each)),
    });
  }
}

@ApiSchema({ description: 'The outcome of a finished game, by character.' })
export class TacticalGameOutcomeDto {
  @ApiProperty({ description: 'When the game finished' })
  finishedAt: string;

  @ApiProperty({ required: false, description: 'When every character was applied to the strategic model' })
  appliedAt?: string;

  @ApiProperty({ description: 'Outcome by character', type: [TacticalGameOutcomeCharacterDto] })
  characters: TacticalGameOutcomeCharacterDto[];

  static fromEntity(entity: TacticalGameOutcome): TacticalGameOutcomeDto {
    const dto = new TacticalGameOutcomeDto();
    dto.finishedAt = entity.finishedAt;
    dto.appliedAt = entity.appliedAt;
    dto.characters = (entity.characters || []).map(character => TacticalGameOutcomeCharacterDto.fromEntity(character));
    return dto;
  }
}

@ApiSchema({ description: 'An actor whose fate has to be decided before the game finishes.' })
export class AtRiskActorDto {
  @ApiProperty({ description: 'Identifier of the actor' })
  actorId: string;

  @ApiProperty({ description: 'Identifier of the character in the campaign' })
  characterId: string;

  @ApiProperty({ description: 'Name' })
  name: string;

  @ApiProperty({ description: 'Hits per round of its injuries' })
  bleeding: number;

  @ApiProperty({ required: false, description: 'Rounds left of its dying effect' })
  dyingRounds?: number;

  static fromEntity(entity: AtRiskActor): AtRiskActorDto {
    return Object.assign(new AtRiskActorDto(), entity);
  }
}

/** `GET /v1/tactical-games/:id/finish-preview`: the data of the finish dialog. */
@ApiSchema({ description: 'What a game would finish with.' })
export class FinishPreviewDto {
  @ApiProperty({ description: 'Identifier of the game' })
  gameId: string;

  @ApiProperty({ type: [TacticalGameOutcomeCharacterDto], description: 'The outcome the game would finish with (no fates)' })
  characters: TacticalGameOutcomeCharacterDto[];

  @ApiProperty({ type: [AtRiskActorDto], description: 'Characters that need a fate' })
  atRisk: AtRiskActorDto[];
}

@ApiSchema({ description: 'The fate decided for an actor at risk.' })
export class ActorFateDto implements ActorFate {
  @ApiProperty({ description: 'Identifier of the actor' })
  @IsString()
  actorId: string;

  @ApiProperty({ description: 'Fate decided for the actor', type: String, enum: CHARACTER_FATES })
  @IsIn(CHARACTER_FATES)
  fate: CharacterFate;
}

@ApiSchema({ description: 'Data to finish a game.' })
export class FinishGameDto {
  @ApiProperty({ type: [ActorFateDto], description: 'Fate of each character at risk (bleeding or dying)' })
  @IsArray()
  @ArrayUnique((fate: ActorFateDto) => fate.actorId)
  @ValidateNested({ each: true })
  @Type(() => ActorFateDto)
  fates: ActorFateDto[] = [];
}
