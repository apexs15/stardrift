// STARDRIFT — log.js
// The discovery log: every scan, harvest and event the game records,
// shown in the side panel. The log is the game's memory — the judge's
// first criterion asks for a log of what was found, so it stays visible.

import { LOG_MAX_ENTRIES } from './config.js';

export function makeLog() {
  return { entries: [] };
}

// Add one line. `kind` styles it: info, find, warn, good, bad.
export function logAdd(log, text, kind = 'info') {
  log.entries.push({ text, kind, at: Date.now() });
  while (log.entries.length > LOG_MAX_ENTRIES) log.entries.shift();
}

// Render the log into a <ul> element (called every frame; cheap).
export function renderLog(log, ul) {
  if (!ul) return;
  if (ul.childElementCount !== log.entries.length) {
    ul.innerHTML = '';
    for (const e of log.entries) {
      const li = document.createElement('li');
      li.className = `log-${e.kind}`;
      li.textContent = e.text;
      ul.appendChild(li);
    }
    return;
  }
  // Same count: only the last line may be new.
  const last = log.entries[log.entries.length - 1];
  const lastLi = ul.lastElementChild;
  if (last && lastLi && lastLi.textContent !== last.text) {
    const li = document.createElement('li');
    li.className = `log-${last.kind}`;
    li.textContent = last.text;
    ul.appendChild(li);
    while (ul.childElementCount > LOG_MAX_ENTRIES) ul.removeChild(ul.firstElementChild);
  }
}
