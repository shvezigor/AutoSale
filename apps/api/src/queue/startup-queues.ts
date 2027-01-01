import { Queue, type QueueOptions } from 'bullmq';

// These producers are constructed during dynamic module registration. Allow
// their connection callbacks to run before synchronous Nest/Swagger startup.
export class StartupQueues {
  private readonly queues: Queue[] = [];

  create(name: string, options: QueueOptions): Queue {
    const queue = new Queue(name, options);
    this.queues.push(queue);
    return queue;
  }

  async ready(timeoutMs = 30_000): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        Promise.all(this.queues.map(queue => queue.waitUntilReady())),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Queue startup timed out')), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
