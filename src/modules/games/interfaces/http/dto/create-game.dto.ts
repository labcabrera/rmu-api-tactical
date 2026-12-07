import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { LIGHT_TYPES, type LightType } from '../../../../actions/domain/value-objects/light-type.vo.js';
import { FOG_LEVELS, type FogLevel } from '../../../../actions/domain/value-objects/fog-level.vo.js';
import { GameExtremeTemperatureDto } from './game-environment.dto.js';
import { CreateGameCommand, CreateGameCommandActor } from '../../../application/cqrs/commands/create-game.command.js';
import type { ActorType } from '../../../domain/value-objects/actor-type.vo.js';
import { CreateEnvironmentFactionDto, GameNpcRequestDto } from './environment-faction.dto.js';
import { PSYCHOLOGY_RULES, type PsychologyRules } from '../../../domain/value-objects/game-side.vo.js';

@ApiSchema({ description: 'An actor to add to a game.' })
export class CreateGameActorDto {
  constructor(id: string, type: ActorType, faction: string | undefined) {
    this.id = id;
    this.type = type;
    this.faction = faction;
  }

  @ApiProperty({ description: 'Character id; an NPC id is one specimen of it (`npcs` is preferred)', example: 'actor-123' })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiProperty({ type: String, description: 'Actor type', example: 'character' })
  @IsString()
  @IsNotEmpty()
  type: ActorType;

  @ApiProperty({ type: String, description: 'Faction. Only for NPCs. For characters faction are not required', example: 'neutral' })
  @IsString()
  @IsOptional()
  faction: string | undefined;

  static toCommand(dto: CreateGameActorDto): CreateGameCommandActor {
    return new CreateGameCommandActor(dto.id, dto.type, dto.faction);
  }
}

@ApiSchema({ description: 'Environment of a new game: light, fog and temperature.' })
export class CreateGameEnvironmentDto {
  @ApiProperty({ type: Number, description: 'Temperature fatigue modifier', required: false, example: -5 })
  @IsNumber()
  @IsOptional()
  temperatureFatigueModifier: number | undefined;

  @ApiProperty({ type: Number, description: 'Altitude fatigue modifier', required: false, example: -10 })
  @IsNumber()
  @IsOptional()
  altitudeFatigueModifier: number | undefined;

  @ApiProperty({ type: String, enum: LIGHT_TYPES, description: 'Ambient light', required: false, nullable: true })
  @IsOptional()
  @IsIn([...LIGHT_TYPES, null])
  light?: LightType | null;

  @ApiPropertyOptional({ type: String, enum: FOG_LEVELS, nullable: true, description: 'Fog' })
  @IsOptional()
  @IsIn([...FOG_LEVELS, null])
  fog?: FogLevel | null;

  @ApiPropertyOptional({ type: GameExtremeTemperatureDto, nullable: true, description: 'Extreme temperature' })
  @IsOptional()
  @ValidateNested()
  @Type(() => GameExtremeTemperatureDto)
  extremeTemperature?: GameExtremeTemperatureDto | null;
}

@ApiSchema({ description: 'Data to create a game.' })
export class CreateGameDto {
  constructor(
    strategicGameId: string,
    name: string,
    factions: string[],
    actors: CreateGameActorDto[] = [],
    environment: CreateGameEnvironmentDto | undefined,
    description: string | undefined,
  ) {
    this.strategicGameId = strategicGameId;
    this.name = name;
    this.factions = factions;
    this.actors = actors;
    this.environment = environment;
    this.description = description;
  }

  @ApiProperty({ description: 'Name of the game', example: 'strategic-game-452' })
  @IsString()
  @IsNotEmpty()
  strategicGameId: string;

  @ApiProperty({ description: 'Name of the game', example: 'Mordor Game 1' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'List of factions (characters or NPCs)', example: ['faction-001', 'faction-002'] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  factions: string[];

  @ApiProperty({ description: 'List of factions (characters or NPCs)', type: [CreateGameActorDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateGameActorDto)
  actors: CreateGameActorDto[];

  @ApiProperty({
    description: 'Environment configuration for the game',
    required: false,
    type: CreateGameEnvironmentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateGameEnvironmentDto)
  environment: CreateGameEnvironmentDto | undefined;

  // Optional, as in the model and the OpenAPI [F-tactical-12].
  @ApiProperty({ type: String, description: 'Description of the game', required: false, example: 'Tactical battle in Mordor' })
  @IsString()
  @IsOptional()
  description: string | undefined;

  @ApiProperty({ type: String, description: 'Image URL for the game', required: false, example: 'https://example.com/image.png' })
  @IsString()
  @IsOptional()
  imageUrl: string | undefined;

  @ApiPropertyOptional({ description: 'The NPCs of the strategic factions become actors too', default: true })
  @IsOptional()
  @IsBoolean()
  includeFactionNpcs?: boolean;

  @ApiPropertyOptional({ description: 'NPCs for the factions of the game, one actor per specimen', type: [GameNpcRequestDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GameNpcRequestDto)
  npcs?: GameNpcRequestDto[];

  @ApiPropertyOptional({ description: 'The environment faction and its NPCs', type: CreateEnvironmentFactionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateEnvironmentFactionDto)
  environmentFaction?: CreateEnvironmentFactionDto;

  @ApiPropertyOptional({
    type: String,
    enum: PSYCHOLOGY_RULES,
    description: 'Fear alerts by heads (book) or by levels (house, the default of new games)',
  })
  @IsOptional()
  @IsIn(PSYCHOLOGY_RULES)
  psychologyRules?: PsychologyRules;

  static toCommand(dto: CreateGameDto, userId: string, roles: string[]) {
    const actors: CreateGameCommandActor[] | undefined = dto.actors
      ? dto.actors.map(actor => new CreateGameCommandActor(actor.id, actor.type, actor.faction))
      : [];
    const environment = dto.environment
      ? {
          temperatureFatigueModifier: dto.environment.temperatureFatigueModifier,
          altitudeFatigueModifier: dto.environment.altitudeFatigueModifier,
          light: dto.environment.light ?? undefined,
          fog: dto.environment.fog ?? undefined,
          extremeTemperature: GameExtremeTemperatureDto.toEntity(dto.environment.extremeTemperature) ?? undefined,
        }
      : undefined;
    return new CreateGameCommand(
      dto.strategicGameId,
      dto.name,
      dto.factions,
      actors,
      environment,
      dto.description,
      dto.imageUrl,
      userId,
      roles,
      dto.includeFactionNpcs,
      (dto.npcs || []).map(npc => ({ npcId: npc.npcId, factionId: npc.factionId, count: npc.count, name: npc.name })),
      dto.environmentFaction
        ? {
            name: dto.environmentFaction.name,
            npcs: dto.environmentFaction.npcs.map(npc => ({ npcId: npc.npcId, count: npc.count, name: npc.name })),
          }
        : undefined,
      dto.psychologyRules,
    );
  }
}
