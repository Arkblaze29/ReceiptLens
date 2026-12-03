/** A FIFO async lock: `run` starts each task only after every earlier one has settled. */
export interface Lock {
  run<T>(task: () => Promise<T>): Promise<T>;
  /** Tasks queued but not started yet (tests use it to wait for an exact interleaving). */
  readonly waiting: number;
}

export function createLock(): Lock {
  let tail: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  return {
    get waiting() {
      return waiting;
    },
    run<T>(task: () => Promise<T>): Promise<T> {
      waiting++;
      const result = tail.then(() => {
        waiting--;
        return task();
      });
      tail = result.catch(() => {});
      return result;
    },
  };
}
