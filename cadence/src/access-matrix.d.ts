export type RoleId = 'organizer' | 'guest' | 'provider' | 'team';
export type CapabilityStatus = 'exists' | 'partial' | 'reusable' | 'absent' | 'denied' | 'to-build';
export type Capability = {
  id: string;
  label: string;
  organizer: CapabilityStatus;
  guest: CapabilityStatus;
  provider: CapabilityStatus;
  team: CapabilityStatus;
  note: string;
};
export const ROLE_IDS: RoleId[];
export const capabilities: Capability[];
export function allowed(role: RoleId, capabilityId: string): CapabilityStatus;
export function canSee(role: RoleId, capabilityId: string): boolean;
export function supportBrief(event?: { test: boolean; title?: string; date?: string; venue?: string; formatName?: string }): {
  source: string;
  transmitted: boolean;
  test: boolean;
  title: string;
  date: string;
  venue: string;
  format: string;
  note: string;
};
export const fixtureEvent: { test: true; label: string; title: string; date: string; venue: string; formatName: string };
