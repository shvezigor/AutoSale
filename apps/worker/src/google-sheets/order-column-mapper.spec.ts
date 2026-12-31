import { expect, it, vi } from 'vitest';
import { proposeOrderFields } from './order-column-mapper.js';

const job = { tenantId: '11111111-1111-4111-8111-111111111111', operationId: 'demo',
  labels: ['Номер замовлення', 'Розрахунок'], expires: Date.now() + 60_000 };
const db = { $transaction: vi.fn(run => run({ $queryRaw: vi.fn() })) };
it('sends only headings as model input and accepts a nullable field per heading', async () => {
  const create = vi.fn().mockResolvedValue({ output_text: '{"fields":["order_id",null]}' });
  await expect(proposeOrderFields(db as never, { create } as never, 'test', job)).resolves.toEqual(['order_id', null]);
  expect(create.mock.calls[0]![1]).toMatchObject({ store: false, model: 'test', input: JSON.stringify(job.labels) });
});
it('drops expired jobs and refuses incomplete or unsupported suggestions', async () => {
  const create = vi.fn().mockResolvedValueOnce({ output_text: '{"fields":["order_id"]}' })
    .mockResolvedValueOnce({ output_text: '{"fields":["order_id","unsupported"]}' });
  const run = (expires = job.expires) => proposeOrderFields(db as never, { create } as never, 'test', { ...job, expires });
  await expect(run(0)).rejects.toThrow('Invalid order mapping job');
  await expect(run()).rejects.toThrow('Order mapping unavailable');
  await expect(run()).rejects.toThrow('Order mapping unavailable');
  expect(create).toHaveBeenCalledTimes(2);
});
