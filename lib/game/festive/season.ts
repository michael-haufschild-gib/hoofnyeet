/** What the whole game can be dressed up for. */
export type Season = 'christmas' | 'none';

/** The one switch. Set it to 'none' when the holidays are over: snow, hats,
 * lights, tunes and attractions all go, and none of their files load. */
export const SEASON: Season = 'christmas';

/** Everything seasonal asks here first. */
export function isFestive(season: Season = SEASON) {
  return season === 'christmas';
}
