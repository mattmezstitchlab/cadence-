export type PreviewFeature = 'planning' | 'prestataires' | 'invites' | 'seating' | 'budget' | 'tasks' | 'playlist' | 'day' | 'site' | 'offline';
export function isPreviewFeature(value: string | null): value is PreviewFeature;
export function isRootLanding(pathname: string, search: string, hash: string): boolean;
export function eventStartHref(connected: boolean, formatId?: string): string;
export function accountHref(formatId?: string, destination?: string | null): string;
export function postAuthHref(formatId?: string | null, destination?: string | null): string;
export function validEventIntent(value: string | null | undefined, formatIds: readonly string[]): string | undefined;

export function galleryRoute(intent?:import('./model-filter').Intent):string;
export function galleryIntent(hash:string):import('./model-filter').Intent|null;
export function galleryHref(connected:boolean,intent?:import('./model-filter').Intent):string;

export function galleryModelId(hash:string):string|null;
export function modelHref(connected:boolean,id:string):string;
