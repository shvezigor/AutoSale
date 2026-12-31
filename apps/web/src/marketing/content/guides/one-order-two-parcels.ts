import type { Article } from '../articles';

export const splitDelivery: Article = {
  slug: 'one-order-two-parcels',
  topic: 'store-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Одне замовлення, дві посилки. Як вести облік у CRM магазину',
    seoTitle: 'Як обліковувати замовлення з двома посилками',
    description: 'Що записати, коли інтернет-магазин відправляє одну покупку частинами. Розподіліть товари й післяплату між посилками та звірте залишок за замовленням.',
    sections: [
      {
        title: 'Почніть із домовленості про доставку',
        paragraphs: [
          'Покупець замовив рюкзак за 1 200 грн і чохол за 300 грн. Рюкзак є в магазині, чохол надійде у п’ятницю. Клієнт вирушає в дорогу в четвер. Чи відправляти рюкзак сьогодні?',
          'Перш ніж розділити покупку, погодьте дві дати, одержувача кожної посилки й те, хто оплачує кожну доставку. Вартість доставки у прикладі рахуємо окремо від товарів.',
        ],
      },
      {
        title: 'Зв’яжіть обидві посилки з номером покупки',
        paragraphs: [
          'У CRM звірте склад замовлення М-42. У списку на пакування відведіть кожній посилці окремий рядок із тим самим номером покупки. Вкажіть артикул, кількість, очікувану дату передачі й суму до сплати. Після передачі додайте номер відповідної накладної.',
        ],
        example: 'М-42, пакунок 1 з 2 — рюкзак, 1 шт., середа. М-42, пакунок 2 з 2 — чохол, 1 шт., п’ятниця.',
      },
      {
        title: 'Розподіліть передоплату один раз',
        paragraphs: [
          'Припустімо, покупець уже сплатив 500 грн. Залишок за товарами становить 1 000 грн. Якщо за домовленістю всю передоплату зарахувати за рюкзак, на першу посилку припадає 700 грн післяплати, на другу — 300 грн.',
          'Перед друком накладних складіть обидві суми й передоплату. Має вийти рівно 1 500 грн. Якщо перенести весь залишок у кожну накладну, покупцеві запропонують сплатити зайву тисячу.',
        ],
      },
      {
        title: 'Закрийте обидві частини покупки',
        paragraphs: [
          'Після отримання рюкзака перевірте окремо надходження коштів і долю чохла. Якщо постачання затрималось, повідомте покупця до обіцяної дати. У звіті магазину порахуйте одну покупку та дві відправки. Так збережеться правильний середній чек і буде видно реальне навантаження на склад.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Як звірити товари із замовленням у CRM' },
  },
  en: {
    title: 'One order, two parcels. How to track a split shipment',
    seoTitle: 'Track split shipments in an online store CRM',
    description: 'Match two parcels to one store order, allocate a deposit once and reconcile cash on delivery. A worked example for stores shipping items separately.',
    sections: [
      {
        title: 'Agree on delivery first',
        paragraphs: [
          'A shopper orders a UAH 1,200 backpack and a UAH 300 cover. The backpack is in stock, but the cover arrives on Friday. The customer leaves for a trip on Thursday. Should the shop send the backpack today?',
          'Before splitting the purchase, agree on two dispatch dates, who will receive each parcel and who pays for each delivery. The example keeps shipping charges separate from merchandise.',
        ],
      },
      {
        title: 'Link both parcels to the purchase number',
        paragraphs: [
          'Check the items on order M-42 in the CRM. On the packing list, give each parcel a separate line with the same purchase number. Include SKU, quantity, expected dispatch day and amount due. After handoff, add the corresponding tracking number.',
        ],
        example: 'M-42, parcel 1 of 2 — one backpack, Wednesday. M-42, parcel 2 of 2 — one cover, Friday.',
      },
      {
        title: 'Allocate the deposit once',
        paragraphs: [
          'Suppose the buyer has paid UAH 500. That leaves UAH 1,000 due for the goods. If the buyer agrees to put the whole deposit towards the backpack, collect UAH 700 on the first parcel and UAH 300 on the second.',
          'Before printing the labels, add both collection amounts and the deposit. They should come to exactly UAH 1,500. Putting the entire balance on both labels would ask the shopper for an extra UAH 1,000.',
        ],
      },
      {
        title: 'Close both parts of the purchase',
        paragraphs: [
          'After delivery of the backpack, check receipt of payment and the progress of the cover separately. If the supplier is late, update the buyer before the promised date. Count one purchase and two dispatches in the store report. This keeps average order value accurate and shows the warehouse workload.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'See how to match products to a CRM order' },
  },
};
