import { runtime } from '../server/runtime.js';

let _restoreTriggered = false;

export function triggerRestore() {
  const env = runtime.getStore()?.env || {};
  const project = env.FULLSTACK_PROJECT_REF || '';
  const url = env.FULLSTACK_RESTORE_API_URL || '';
  if (_restoreTriggered || !project || !url) return;
  _restoreTriggered = true;
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_ref: project }),
  }).catch(() => {});
  setTimeout(() => {
    _restoreTriggered = false;
  }, 60000);
}
