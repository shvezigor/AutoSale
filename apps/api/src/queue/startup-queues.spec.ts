import { afterEach, describe, expect, it, vi } from 'vitest';
import { StartupQueues } from './startup-queues.js';

vi.mock('bullmq', () => ({
  Queue: class { waitUntilReady = vi.fn(() => Promise.resolve()); },
}));

describe('API producer startup', () => {
  afterEach(() => vi.useRealTimers());

  it('waits for every early producer before Nest bootstrap', async () => {
    const queues = new StartupQueues();
    const first = queues.create('delivery', { connection: {} });
    const last = queues.create('instagram', { connection: {} });
    let release!: () => void;
    vi.mocked(last.waitUntilReady).mockReturnValue(new Promise<never>(resolve => {
      release = () => resolve(undefined as never);
    }));
    const done = vi.fn();
    const pending = queues.ready().then(done);
    await Promise.resolve();
    expect(first.waitUntilReady).toHaveBeenCalledOnce();
    expect(last.waitUntilReady).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
    release();
    await pending;
    expect(done).toHaveBeenCalledOnce();
  });

  it('rejects a stalled connection without an unbounded boot', async () => {
    vi.useFakeTimers();
    const queues = new StartupQueues();
    const queue = queues.create('delivery', { connection: {} });
    vi.mocked(queue.waitUntilReady).mockReturnValue(new Promise<never>(() => {}));
    const failure = expect(queues.ready(50)).rejects.toThrow('Queue startup timed out');
    await vi.advanceTimersByTimeAsync(50);
    await failure;
    expect(vi.getTimerCount()).toBe(0);
  });
});
