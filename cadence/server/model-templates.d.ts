export type TemplateRef = {id:string;version:string;occasion:string};
export type TemplateOption = {occasion:string;formatId:string};
export type EventModel = {id:string;name:string;version:string;cover:string;group:string;style:string|null;occasionIds:string[];sections:{kind:string;page:string;name:string}[]};
export const occasionFormats: Readonly<Record<string,string>>;
export const generalEventFormats: readonly string[];
export function eventModel(id:unknown): EventModel | null;
export function templateOptions(id:unknown): TemplateOption[];
export function normalizeTemplate(input:unknown,formatId?:string): TemplateRef | null;
export function adaptTemplate<T extends {sections:{id:string;visible:boolean}[]}>(base:T,formatId:string,input:unknown,story?:string): (T & {template:TemplateRef;story:string}) | null;
