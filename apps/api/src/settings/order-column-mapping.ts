import { createHash, randomUUID } from 'node:crypto';
import { orderFields, orderFieldsSchema, type OrderField } from '@autosale/contracts';
import { Queue, QueueEvents } from 'bullmq';

const synonyms: Partial<Record<OrderField, string[]>> = {
  order_id: ['№ замовлення','номер замовлення','код замовлення','id замовлення','номер заказа','order number','order no','order #'],
  customer_name: ['піб','піб клієнта','одержувач','отримувач','покупець','клієнт','ім’я','ім’я клієнта','фіо','фио','клиент','customer','buyer','recipient','name'],
  customer_phone: ['телефон','телефон клієнта','мобільний','номер телефону','тел','phone','mobile','телефон покупця',
    'номер для зв’язку','контактний телефон','контактний номер','телефон отримувача','телефон одержувача','contact number'],
  product_name: ['назва товару','товар','найменування','товари','продукт','наименование','product','item'],
  color: ['колір','колір товару','колір виробу','відтінок','забарвлення','цвет','цвет товара','colour','product color','product colour','item color','item colour','shade'],
  size: ['розмір','розмір товару','розмір виробу','розмір одягу','розмір взуття','размер','размер товара','product size','item size','clothing size','shoe size'],
  unit_price: ['ціна','ціна за одиницю','вартість одиниці','ціна за шт','ціна за штуку','ціна товару','ціна за од','ціна грн','ціна за шт грн','цена','цена за единицу','price','price per unit','unit cost'],
  line_total: ['сума позиції','сума за позицію','вартість позиції','сума рядка','сума по товару','сума за товар','сума за рядок','сумма позиции','line amount','item total','line subtotal'],
  total_amount: ['загальна сума','сума','сума замовлення','вартість замовлення','всього до сплати','разом до сплати','разом','підсумок','итого','сумма заказа','загальна сума грн','order total','total','grand total'],
  currency: ['валюта','валюта замовлення','валюта платежу','код валюти','currency code'],
  payment_method: ['спосіб оплати','метод оплати','вид оплати','форма оплати','як оплачено','способ оплаты','тип оплати','payment type'],
  payment_status: ['статус оплати','стан оплати','статус платежу','статус оплаты','payment state','paid status'],
  tracking_number: ['ттн','№ ттн','ттн №','номер ттн','номер накладної','номер експрес накладної','трек номер','номер відстеження','ttn','tracking no','tracking code','waybill number'],
  quantity: ['шт','кількість','к-сть','количество','qty','count'],
  status: ['статус','статус замовлення','стан'], channel: ['джерело','канал','канал продажу','source'],
  delivery_city: ['місто','місто доставки','город','city'],
  delivery_branch: ['відділення','відділення нп','відділення нової пошти','нп','склад нп','отделение','branch'],
  address: ['адреса','адреса доставки','адрес'], sku: ['артикул','код товару','арт'],
  created_at: ['дата','дата створення','дата замовлення','дата заказа','date','order date'],
  updated_at: ['оновлено','дата оновлення'], approved_at: ['дата підтвердження'],
  instagram_username: ['instagram','інстаграм','нік','нікнейм'], items: ['склад замовлення','позиції'],
};
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}№]+/gu, '');
const aliases = new Map(orderFields.flatMap(field =>
  [field, ...(synonyms[field] ?? [])].map(label => [normalize(label), field] as const)));

function knownHeading(header: string): OrderField | null {
  const exact = aliases.get(normalize(header));
  if (exact) return exact;
  // A bilingual label or abbreviation is safe only when all parts agree.
  const parts = header.split(/[()/|]/u).map(normalize).filter(Boolean);
  if (parts.length < 2) return null;
  const field = aliases.get(parts[0]!);
  return field && parts.every(part => aliases.get(part) === field) ? field : null;
}

export function suggestFields(headers: string[], ai?: unknown) {
  const parsed = orderFieldsSchema.safeParse(ai);
  const guessed = parsed.success && parsed.data.length === headers.length ? parsed.data : [];
  const local = headers.map(knownHeading);
  const used = new Set(local);
  return local.map((field, i) => {
    if (field) return local.indexOf(field) === i ? field : null;
    const candidate = guessed[i];
    if (!headers[i]?.trim() || !candidate || used.has(candidate)) return null;
    used.add(candidate);
    return candidate;
  });
}

export type OrderMapper = (tenantId: string, headers: string[]) => Promise<(OrderField | null)[]>;
export function orderMapper(redisUrl: string): OrderMapper {
  const url = new URL(redisUrl);
  const connection = { host: url.hostname, port: Number(url.port || 6379), username: url.username || undefined,
    password: url.password || undefined, tls: url.protocol === 'rediss:' ? {} : undefined };
  return async (tenantId, headers) => {
    // Only send the selected column labels. Mask likely contact data and formulas.
    const labels = headers.map(s => /@|https?:|^\s*=|(?:\d[\s().+-]*){6}/i.test(s) ? '' : s.trim().slice(0, 72));
    const queue = new Queue('order-columns', { connection, defaultJobOptions: { attempts: 1 } });
    const events = new QueueEvents('order-columns', { connection });
    try {
      const key = createHash('sha256').update(JSON.stringify(['v5', tenantId, labels])).digest('hex');
      const job = await queue.add('suggest', { tenantId, labels, operationId: randomUUID(), expires: Date.now() + 18_000 },
        { jobId: key, removeOnComplete: { age: 120, count: 30 }, removeOnFail: true });
      const fields = orderFieldsSchema.parse(await job.waitUntilFinished(events, 18_000));
      if (fields.length !== headers.length) throw new Error('Unexpected column count');
      return fields;
    } finally { await Promise.allSettled([queue.close(), events.close()]); }
  };
}
