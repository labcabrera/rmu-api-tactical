import type { ActorRound } from '../aggregates/actor-round.js';
import {
  ActorRoundTrait,
  IRON_GRIP,
  REVERBERATIVE_STRENGTH,
  SHIELD_BANE,
  THE_SLAIN,
  VIOLENT_PREJUDICE,
} from '../value-objects/actor-round-trait.vo.js';

/**
 * Rules of the Character Companion talents and flaws of workspace spec 119. An NPC stat block keeps no specialization,
 * so the ones taken for a weapon type or a race only count for characters (decision D8).
 */
export const COMPANION_RULE = 'Character Companion';

/** Violent Prejudice: OB in melee against the race it was taken for. */
export const VIOLENT_PREJUDICE_BONUS = 10;
/** The Slain: added to the critical rolls inflicted by that race, whatever the tier. */
export const THE_SLAIN_BONUS = 10;
/** Shield Bane: breakage checks of a foe's shield. */
export const SHIELD_BANE_PENALTY = -10;
/** Gear Breaker: breakage checks of the actor's own equipment, also asked by a natural 55. */
export const GEAR_BREAKER_PENALTY = -20;
export const GEAR_BREAKER_ROLL = 55;
/** Iron Grip I: added to the defence against a disarm, and the maneuver that keeps a fumbled weapon. */
export const IRON_GRIP_DEFENSE = 25;
export const IRON_GRIP_MANEUVER = -50;
/** Passive: penalty to every action until worked up, the SD multiplier of its check and its bonus when hurt. */
export const PASSIVE_PENALTY = -15;
export const PASSIVE_SD_MULTIPLIER = 3;
export const PASSIVE_INJURED_BONUS = 30;
/** Total an Iron Grip maneuver and a Passive check have to go over. */
export const TALENT_CHECK_PIVOT = 100;
/** Pain Intolerant: rounds unconscious, one per 10 points of failure. */
export const PAIN_FAILURE_PER_ROUND = 10;

const SEVERITIES = ['A', 'B', 'C', 'D', 'E'];
const REVERBERATIVE_STEPS = 2;

type Combatant = Pick<ActorRound, 'actorType' | 'raceName' | 'traits'>;

const normalize = (name: string | null | undefined): string => (name ?? '').trim().toLowerCase();

/**
 * The racial trait of the holder applies to the foe (decision D9): a character is compared by its race; the race of an
 * NPC is not stored, so the game master ticks it.
 */
export const racialTraitApplies = (
  holder: Combatant | undefined,
  traitId: typeof VIOLENT_PREJUDICE | typeof THE_SLAIN,
  foe: Combatant | undefined,
  ticked: boolean | undefined,
): boolean => {
  const races = (holder?.traits ?? []).filter(trait => trait.traitId === traitId && !!trait.specialization);
  if (races.length === 0 || !foe) return false;
  if (foe.actorType === 'npc') return !!ticked;
  const race = normalize(foe.raceName);
  return !!race && races.some(trait => normalize(trait.specialization) === race);
};

/** Tier of a trait taken for the weapon type of the skill; one without specialization does not count (decision D8). */
const weaponTraitTier = (traits: ActorRoundTrait[] | undefined, traitId: string, skillId: string | null | undefined): number =>
  ActorRoundTrait.tierForSkill(
    (traits ?? []).filter(trait => !!trait.specialization),
    traitId,
    skillId,
  );

const skillOf = (actor: Pick<ActorRound, 'attacks'>, attackName: string) =>
  actor.attacks?.find(attack => attack.attackName === attackName)?.skillId;

/** Tier of Iron Grip with the weapon of one of the actor's attacks. */
export const ironGripOf = (actor: Pick<ActorRound, 'attacks' | 'traits'>, attackName: string): number =>
  weaponTraitTier(actor.traits, IRON_GRIP, skillOf(actor, attackName));

/** Tier of Iron Grip with the weapon a disarm would drop: the one in the main hand, else the off hand. */
export const heldWeaponIronGrip = (actor: Pick<ActorRound, 'attacks' | 'traits' | 'items'>): number => {
  const held = (slot: string) => (actor.items ?? []).find(item => item.kind === 'weapon' && item.slot === slot);
  const weapon = held('mainHand') ?? held('offHand');
  const attack = weapon && actor.attacks?.find(each => each.itemId === weapon.itemId);
  return attack ? weaponTraitTier(actor.traits, IRON_GRIP, attack.skillId) : 0;
};

/** The attack is made with a weapon of the Shield Bane of the attacker. */
export const hasShieldBane = (actor: Pick<ActorRound, 'attacks' | 'traits'>, attackName: string): boolean =>
  weaponTraitTier(actor.traits, SHIELD_BANE, skillOf(actor, attackName)) > 0;

/**
 * Severity of the Unbalancing critical Reverberative Strength adds to a melee attack (decision D1): two below the worst
 * of its criticals. Null below C.
 */
export const reverberativeSeverity = (traits: ActorRoundTrait[] | undefined, severities: string[] | undefined): string | null => {
  if (!ActorRoundTrait.tierOf(traits, REVERBERATIVE_STRENGTH)) return null;
  const worst = Math.max(-1, ...(severities ?? []).map(severity => SEVERITIES.indexOf(severity)));
  return SEVERITIES[worst - REVERBERATIVE_STEPS] ?? null;
};
