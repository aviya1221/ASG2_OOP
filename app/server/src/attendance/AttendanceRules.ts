/** Faces may exceed the confirmations by this share before the photo is checked again. */
export const EXTRA_FACES_PERCENT = 5;

/**
 * The check when the time to confirm ends (docs/features/F1-attendance-strategy.md). The confirmations
 * count everyone present only when they match the faces in the class photo:
 * - more confirmations than faces, even by one, means someone confirmed without being in the hall;
 * - more than 5% more faces than confirmations means the count is in doubt. The teacher's phone first
 *   checks the photo again, in case something that is not a face was counted.
 * Either way, every student who confirmed must pick their own number in the photo.
 * The same rule is in the database: public.counts_match.
 */
export class AttendanceRules {
  needsNumbers(confirmations: number, faces: number): boolean {
    // With no confirmation there is no one to pick a number.
    return confirmations > faces || (confirmations > 0 && this.tooManyFaces(confirmations, faces));
  }

  tooManyFaces(confirmations: number, faces: number): boolean {
    return faces * 100 > confirmations * (100 + EXTRA_FACES_PERCENT);
  }
}
