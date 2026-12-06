import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { UpdateGameCommand } from '../../../application/cqrs/commands/update-game.command.js';
import { GameEnvironmentDto } from './game-environment.dto.js';
import { UpdateEnvironmentFactionDto } from './environment-faction.dto.js';
import { PSYCHOLOGY_RULES, type PsychologyRules } from '../../../domain/value-objects/game-side.vo.js';

@ApiSchema({ description: 'Changes to a game. Only the fields sent change.' })
export class UpdateGameDto {
  // Every field is optional: a PATCH changes what it sends (rmu-mfe-tactical sends only imageUrl) [F-tactical-12].
  @ApiPropertyOptional({ type: String, description: 'Name of the game', example: 'Mordor Game 1' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ type: GameEnvironmentDto, description: 'Environment modifiers for the game' })
  @IsOptional()
  @ValidateNested()
  @Type(() => GameEnvironmentDto)
  environment?: GameEnvironmentDto;

  @ApiPropertyOptional({ type: String, description: 'Description of the game', example: 'Mordor Game 1 description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ type: String, description: 'Image URL for the game', required: false, example: 'https://example.com/image.png' })
  @IsString()
  @IsOptional()
  imageUrl: string | undefined;

  @ApiPropertyOptional({
    type: UpdateEnvironmentFactionDto,
    description: 'Renames the environment faction, only in a created game',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateEnvironmentFactionDto)
  environmentFaction?: UpdateEnvironmentFactionDto;

  @ApiPropertyOptional({
    type: String,
    enum: PSYCHOLOGY_RULES,
    description: 'Fear alerts by heads (book) or by levels (house); only in a created game (409 err-game-not-created)',
  })
  @IsOptional()
  @IsIn(PSYCHOLOGY_RULES)
  psychologyRules?: PsychologyRules;

  @ApiPropertyOptional({ description: 'Version the client read (from the GET); a different stored version is a 409', example: 3 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  version?: number;

  static toCommand(id: string, dto: UpdateGameDto, userId: string, roles: string[]) {
    const env = dto.environment ? GameEnvironmentDto.toEntity(dto.environment) : undefined;
    return new UpdateGameCommand(
      id,
      dto.name,
      env,
      dto.description,
      dto.imageUrl,
      userId,
      roles,
      dto.version,
      dto.environmentFaction?.name,
      dto.psychologyRules,
    );
  }
}
