import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { DeclareFightingStyleCommand } from '../../../application/cqrs/commands/declare-fighting-style.command.js';
import {
  type ActiveStyleAbility,
  type ActorRoundActiveStyle,
  type ActorRoundFightingStyle,
  FIGHTING_STYLE_SKILLS,
  OPTIONAL_STYLE_ABILITIES,
} from '../../../domain/value-objects/actor-round-fighting-style.vo.js';

@ApiSchema({ description: 'An ability of a fighting style of an actor.' })
export class ActorRoundStyleAbilityDto {
  @ApiProperty({ description: 'Identifier of the ability', example: 'lightning-reflexes' })
  abilityId: string;

  @ApiProperty({ description: 'Times selected', example: 1 })
  times: number;
}

@ApiSchema({ description: 'A fighting style an actor knows.' })
export class ActorRoundFightingStyleDto {
  @ApiProperty({ description: 'Identifier of the skill', enum: FIGHTING_STYLE_SKILLS, example: 'combat-styles' })
  skillId: string;

  @ApiProperty({ description: 'Specialization of the style skill', example: 'fencing' })
  styleId: string;

  @ApiProperty({ description: 'Ranks in the skill', example: 4 })
  ranks: number;

  @ApiProperty({ description: 'Ranks not allocated to abilities', example: 2 })
  freeRanks: number;

  @ApiProperty({ description: 'Abilities of the style', type: [ActorRoundStyleAbilityDto] })
  abilities: ActorRoundStyleAbilityDto[];

  static fromEntity(entity: ActorRoundFightingStyle): ActorRoundFightingStyleDto {
    return Object.assign(new ActorRoundFightingStyleDto(), {
      skillId: entity.skillId,
      styleId: entity.styleId,
      ranks: entity.ranks,
      freeRanks: entity.freeRanks,
      abilities: entity.abilities.map(ability => ({ abilityId: ability.abilityId, times: ability.times })),
    });
  }
}

@ApiSchema({ description: 'An ability of the fighting style an actor is using.' })
export class ActiveStyleAbilityDto extends ActorRoundStyleAbilityDto {
  @ApiProperty({ description: 'The equipment it needs is there' })
  met: boolean;

  @ApiProperty({ type: [String], nullable: true, description: 'Attacks it works with; null when any' })
  attackNames: string[] | null;
}

@ApiSchema({ description: 'The fighting style an actor fights with in a round.' })
export class ActorRoundActiveStyleDto {
  @ApiProperty({ description: 'Identifier of the skill', enum: FIGHTING_STYLE_SKILLS, example: 'combat-styles' })
  skillId: string;

  @ApiProperty({ description: 'Specialization of the style skill', example: 'fencing' })
  styleId: string;

  @ApiProperty({ description: 'The equipment of the style is there: otherwise it gives nothing' })
  met: boolean;

  @ApiProperty({ type: [String], nullable: true, description: 'Attacks the style works with; null when any' })
  attackNames: string[] | null;

  @ApiProperty({ description: 'OB of the free ranks (+2 each, at most +10)', example: 4 })
  freeRanksBonus: number;

  @ApiProperty({ description: 'Abilities in use', type: [ActiveStyleAbilityDto] })
  abilities: ActiveStyleAbilityDto[];

  @ApiProperty({ type: [String], description: 'Requirements the game cannot check (mounted, leadership...)', example: ['mounted'] })
  warnings: string[];

  @ApiProperty({ type: [String], enum: OPTIONAL_STYLE_ABILITIES, description: 'Optional abilities used this round' })
  options: string[];

  static fromEntity(entity: ActorRoundActiveStyle): ActorRoundActiveStyleDto {
    return Object.assign(new ActorRoundActiveStyleDto(), {
      skillId: entity.skillId,
      styleId: entity.styleId,
      met: entity.met,
      attackNames: entity.attackNames ? [...entity.attackNames] : null,
      freeRanksBonus: entity.freeRanksBonus,
      abilities: entity.abilities.map((ability: ActiveStyleAbility) => ({
        abilityId: ability.abilityId,
        times: ability.times,
        met: ability.met,
        attackNames: ability.attackNames ? [...ability.attackNames] : null,
      })),
      warnings: [...entity.warnings],
      options: [...entity.options],
    });
  }
}

@ApiSchema({ description: 'The fighting style an actor declares.' })
export class DeclareFightingStyleDto {
  @ApiProperty({ enum: FIGHTING_STYLE_SKILLS, required: false, nullable: true, description: 'Style skill; none to fight without style' })
  @IsOptional()
  @IsIn(FIGHTING_STYLE_SKILLS)
  skillId?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    description: 'Specialization of the style skill; null for none',
    example: 'fencing',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  styleId?: string | null;

  @ApiProperty({ type: [String], enum: OPTIONAL_STYLE_ABILITIES, required: false, description: 'Optional abilities used this round' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(OPTIONAL_STYLE_ABILITIES, { each: true })
  options?: string[];

  static toCommand(id: string, dto: DeclareFightingStyleDto, userId: string, roles: string[]): DeclareFightingStyleCommand {
    return new DeclareFightingStyleCommand(id, dto.skillId || null, dto.styleId || null, dto.options || [], userId, roles);
  }
}
