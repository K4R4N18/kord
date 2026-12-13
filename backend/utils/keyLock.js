/**
 * Small in-process lock, keyed by a string.
 * The API runs as one Node process, so this stops two requests that read the same
 * document and then write it from both creating duplicates (for example two DMs).
 */
const chains = new Map(); // key -> promise that settles when the current task ends

function withLock(key, task) {
  const previous = chains.get(key) || Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  chains.set(key, tail);
  tail.then(() => {
    if (chains.get(key) === tail) chains.delete(key);
  });
  return run;
}

module.exports = { withLock };
