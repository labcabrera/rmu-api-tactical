import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional } from 'class-validator';
import type { BodySide } from '../../../domain/value-objects/injury.vo.js';
import { ALERT_OUTCOMES, type AlertOutcome } from '../../../domain/value-objects/actor-round-alert.vo.js';

/**
 * Body of the alert resolution: the outcome of a Mental Focus maneuver (workspace spec 077, decision A2.4), or the
 * confirmation of a death-threshold alert (workspace spec 079, decision A3).
 */
@ApiSchema({ description: 'How an alert handled by hand ended.' })
export class ResolveAlertDto {
  @ApiPropertyOptional({
    enum: ALERT_OUTCOMES,
    description:
      'passed/failed of a Mental Focus maneuver (failed breaks every concentration of the actor); confirmed of a ' +
      'death-threshold alert (the actor dies) or of a limb-loss alert (the limb is lost); without it the alert is ' +
      'dismissed',
  })
  @IsOptional()
  @IsIn(ALERT_OUTCOMES)
  outcome?: AlertOutcome;

  @ApiPropertyOptional({
    enum: ['left', 'right'],
    description: 'Confirmed limb-loss alert: the side of the limb when its injury has none',
  })
  @IsOptional()
  @IsIn(['left', 'right'])
  side?: BodySide;

  @ApiPropertyOptional({ type: Number, description: 'Roll of an iron-grip or passive-check alert: over 100 with its bonus it passes' })
  @IsOptional()
  @IsNumber()
  roll?: number;

  @ApiPropertyOptional({ type: Number, description: 'Bonus of that roll, instead of the one of the alert' })
  @IsOptional()
  @IsNumber()
  bonus?: number;
}
