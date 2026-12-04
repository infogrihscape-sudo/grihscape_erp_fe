/**
 * projectAccess.ts — "can this user do X on THIS project?"
 *
 * A permission with scope ALL works on every project. With scope ASSIGNED it works
 * only where the user sits in one of the given team slots (default: any slot).
 */
import { can, canAll } from '../config/permissions.js';
import type { User } from '../types/user.js';

export type TeamSlot = 'pm' | 'architect' | 'jr_architect' | 'site_engineer' | 'construction_head';

const SLOT_FIELD: Record<TeamSlot, string> = {
  pm: 'projectManager',
  architect: 'projectArchitect',
  jr_architect: 'juniorArchitect',
  site_engineer: 'siteEngineer',
  construction_head: 'constructionHead',
};

type U = Pick<User, 'id' | 'permissions'> | null | undefined;
/** Anything with a project team assignment ({ assignment: { projectManager: { id } … } }). */
type ProjectLike = { assignment?: Record<string, { id?: string } | null | undefined> | null } | null | undefined;

/** Slots the user holds on the project. */
export function slotsOf(project: ProjectLike, userId?: string): TeamSlot[] {
  if (!userId || !project?.assignment) return [];
  return (Object.keys(SLOT_FIELD) as TeamSlot[]).filter(s => project.assignment![SLOT_FIELD[s]]?.id === userId);
}

export function inSlot(project: ProjectLike, userId: string | undefined, slots: TeamSlot[]): boolean {
  return slotsOf(project, userId).some(s => slots.includes(s));
}

/** Permission check for an action on a specific project. */
export function canOnProject(user: U, key: string, project: ProjectLike, slots?: TeamSlot[]): boolean {
  if (!can(user, key)) return false;
  if (canAll(user, key)) return true;
  const mine = slotsOf(project, user?.id);
  return slots ? mine.some(s => slots.includes(s)) : mine.length > 0;
}
