import { getDevice } from './device.mjs';

const { id } = getDevice();
const storageKey = 'aethexflow.aethi.runs.v2:' + id;
const legacyGuest = 'aethexflow.aethi.runs.v1:guest';
const acceptedNames = new Set(['Arrange data', 'Caption review', 'Contact cleanup']);

function read(raw) {
  try {
    const entries = JSON.parse(raw || '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter(item => item && acceptedNames.has(item.name) &&
      ['Completed', 'Failed', 'Cancelled'].includes(item.status) && Number.isSafeInteger(item.time))
      .map(({ name, status, time }) => ({ name, status, time })).slice(0, 30);
  } catch { return []; }
}

let items = [];
try {
  const current = localStorage.getItem(storageKey);
  items = current === null ? read(sessionStorage.getItem(legacyGuest)) : read(current);
  if (current === null && items.length) localStorage.setItem(storageKey, JSON.stringify(items));
} catch { /* Storage can be unavailable in private or embedded contexts. */ }

export function listRuns() { return items; }

function publish(next) {
  items = next;
  window.dispatchEvent(new Event('aethi-runs-changed'));
}

function save(next) {
  try { localStorage.setItem(storageKey, JSON.stringify(next)); }
  catch { /* Keep history in memory if browser storage is unavailable. */ }
  publish(next);
}

window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) publish(read(event.newValue));
});

export function recordRun(name, status) {
  if (acceptedNames.has(name) && ['Completed', 'Failed', 'Cancelled'].includes(status)) {
    save([{ name, status, time: Date.now() }, ...items].slice(0, 30));
  }
}

export function clearRuns() { save([]); }
