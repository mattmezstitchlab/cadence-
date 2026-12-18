import type { Tab } from './model';
// Adapter from the AIME ONE instrument ids to existing CADENCE screens.
// No other engine, events, or permissions are created by selecting a module.
export const eventCapabilities = [
  { id: 'site', label: 'Studio', tab: 'site' },
  { id: 'schedule', label: 'Planning', tab: 'planning' },
  { id: 'agenda', label: 'Agenda', tab: 'agenda' },
  { id: 'attendees', label: 'Invités', tab: 'invites' },
  { id: 'providers', label: 'Prestataires', tab: 'prestataires' },
  { id: 'budget', label: 'Budget', tab: 'budget' },
  { id: 'tasks', label: 'Tâches', tab: 'taches' },
] as const satisfies readonly { id: string; label: string; tab: Tab }[];
