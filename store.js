// Where games live: the shared Firebase database once published, this browser everywhere else.
// Each game is { rev, state }. A write must carry the next rev, so two people never overwrite each other.
import { grow } from './game.js';

const DATABASE = location.hostname.endsWith('.github.io') ? 'https://findeano-5274d-default-rtdb.firebaseio.com/feverlines' : '';
export const isLocal = !DATABASE;

async function get(path) {
  const r = await fetch(`${DATABASE}/${path}.json`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Read failed: ${r.status}`);
  return r.json();
}

const local = id => JSON.parse(localStorage.getItem(`feverlines-${id}`));

export const readRev = async id => (DATABASE ? get(`${id}/rev`) : local(id)?.rev ?? null);

export async function read(id) {
  const saved = DATABASE ? await get(id) : local(id);
  return saved && { rev: saved.rev, state: grow(JSON.parse(saved.state)) };
}

// True when saved, false when the database refused it: someone else wrote first, or its rules do not allow it.
export async function write(id, rev, state) {
  const body = JSON.stringify({ rev, state: JSON.stringify(state) });
  if (!DATABASE) {
    if ((local(id)?.rev ?? 0) !== rev - 1) return false;
    localStorage.setItem(`feverlines-${id}`, body);
    return true;
  }
  const r = await fetch(`${DATABASE}/${id}.json`, { method: 'PUT', body });
  if (r.status === 401 || r.status === 403) return false;
  if (!r.ok) throw new Error(`Write failed: ${r.status}`);
  return true;
}
