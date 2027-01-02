// Time in the museum is the time between actions in ELYIO. A longer silence
// (lunch, a closed phone, the next day) is not counted at all.
export const MAX_IDLE_MS = 20 * 60 * 1000;
/** After this much silence, opening ELYIO again is another visit. */
export const NEW_VISIT_AFTER_MS = 12 * 60 * 60 * 1000;

interface TimedVisit {
  screen: string;
  lastActivityAt: number | null;
  activeMs: number;
}

const gap = (since: number | null, now: number) => {
  const ms = since == null ? 0 : now - since;
  return ms > 0 && ms <= MAX_IDLE_MS ? ms : 0;
};
// Looking at the recap or sharing it is not time spent with the art.
const counts = (screen: string) => screen !== "recap" && screen !== "journey";

export function activity(visit: TimedVisit, now = Date.now()) {
  return { lastActivityAt: now, activeMs: visit.activeMs + (counts(visit.screen) ? gap(visit.lastActivityAt, now) : 0) };
}

export function activeDuration(visit: TimedVisit, now: number): number {
  return visit.activeMs + (counts(visit.screen) ? gap(visit.lastActivityAt, now) : 0);
}

export const isStaleVisit = (visit: { visitStarted: boolean; lastActivityAt: number | null }) =>
  visit.visitStarted && visit.lastActivityAt != null && Date.now() - visit.lastActivityAt > NEW_VISIT_AFTER_MS;
