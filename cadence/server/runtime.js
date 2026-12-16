import { AsyncLocalStorage } from 'node:async_hooks';

export const runtime = new AsyncLocalStorage();
