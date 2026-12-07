// The serialized async write queue (PLAN §6.7): one job at a time, in enqueue order. A job that
// fails rejects its own promise with a typed code and never blocks the jobs behind it.
import { toAppError } from './driver';
import type { WriteQueue } from './types';

export class SerialWriteQueue implements WriteQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private count = 0;

  get pending(): number {
    return this.count;
  }

  enqueue<T>(job: () => Promise<T>): Promise<T> {
    this.count++;
    const run = this.tail.then(async () => {
      try {
        return await job();
      } catch (e) {
        throw toAppError(e);
      }
    });
    const settle = () => {
      this.count--;
    };
    this.tail = run.then(settle, settle);
    return run;
  }

  async drain(): Promise<void> {
    while (this.count > 0) await this.tail;
  }
}
