import type { Article } from '../articles';

export const orderStages: Article = {
  slug: 'online-store-order-statuses',
  topic: 'store-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Статуси замовлень у CRM інтернет-магазину. Що означає «готово»?',
    seoTitle: 'Статуси замовлень у CRM інтернет-магазину',
    description: 'Як розділити оплату, комплектацію та відправлення в CRM. Приклад із післяплатою і три запитання для перевірки статусів замовлень у магазині.',
    sections: [
      {
        title: 'Знайдіть слово, яке команда розуміє по-різному',
        paragraphs: [
          'Менеджер пише «готово», коли погодив склад покупки. Комірник так само позначає запаковану коробку. Увечері покупець отримує відповідь «уже відправили», хоча коробка ще стоїть на столі.',
          'Візьміть п’ять останніх замовлень інтернет-магазину. Запитайте продавця й пакувальника окремо, що вже відбулося з кожним із них. Почніть з етапу, на якому відповіді розходяться.',
        ],
      },
      {
        title: 'Для кожного переходу назвіть доказ',
        paragraphs: [
          'Укладіть коротку пам’ятку про роботу в CRM. Для позначки «Підтверджено» менеджер має звірити з покупцем позиції, кількість і суму. Для «Зібрано» працівник складу перевіряє вміст пакунка за артикулами. Для «Передано перевізнику» потрібен факт приймання посилки.',
          'Створена накладна допоможе знайти відправлення. Перевірте, чи перевізник уже прийняв пакунок, перш ніж обіцяти покупцеві, що той у дорозі.',
        ],
      },
      {
        title: 'Простежте одне замовлення з післяплатою',
        paragraphs: [
          'Розгляньмо умовну покупку на 1 200 грн із передоплатою 200 грн. Після пакування магазин ще очікує 1 000 грн. Ступінь готовності пакунка й залишок до сплати потрібно перевіряти окремо.',
        ],
        example: 'О 15:00 склад звірив два артикули. До сплати при отриманні — 1 000 грн. О 17:00 менеджер перевіряє, чи забрав кур’єр коробку.',
      },
      {
        title: 'Перевірте, що станеться після зміни',
        paragraphs: [
          'Уявіть, що о 15:10 клієнт попросив інший колір. Хто зупинить передачу кур’єру? Хто замінить позицію та перевірить різницю в ціні? Хто ще раз звірить пакунок із замовленням у CRM?',
          'Запишіть відповідального за кожну дію. Повторно дозвольте відправку лише після узгодження нового підсумку й перевірки вмісту.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'Переглянути приклад комплектації в CRM' },
  },
  en: {
    title: 'Order statuses in an online store CRM. What does “ready” mean?',
    seoTitle: 'Order statuses in an online store CRM',
    description: 'Separate payment, packing and dispatch in your online store CRM. Work through a cash-on-delivery example and test your process with a late change.',
    sections: [
      {
        title: 'Find the word your colleagues use differently',
        paragraphs: [
          'A sales rep writes “ready” when the buyer agrees to the items. A packer uses the same word for a sealed parcel. That evening a customer hears “it’s on its way” while the box is still on the bench.',
          'Take the last five store orders. Ask the rep and the packer separately what has already happened to each one. Start with the first step where their answers differ.',
        ],
      },
      {
        title: 'Define the evidence for each change',
        paragraphs: [
          'Write a short reference for everyone using the CRM. For “confirmed”, the rep checks items, quantities and the total with the buyer. For “packed”, the warehouse matches the contents to the SKUs. For “handed to carrier”, someone verifies the carrier accepted the parcel.',
          'A shipping label helps locate the consignment. Check for acceptance before telling the buyer it has left the shop.',
        ],
      },
      {
        title: 'Follow one cash-on-delivery purchase',
        paragraphs: [
          'Consider a UAH 1,200 order with a UAH 200 deposit. Once the box is packed, the store still expects UAH 1,000. Track the progress of the parcel and the outstanding balance separately.',
        ],
        example: 'At 3 pm the packer checked both SKUs. The customer owes UAH 1,000 on delivery. At 5 pm the rep checks whether the courier collected the box.',
      },
      {
        title: 'Test a late change',
        paragraphs: [
          'Imagine the buyer asks for a different colour at 3:10 pm. Who can stop the pickup? Who changes the item and checks any price difference? Who compares the contents to the revised CRM order?',
          'Give each action an owner. Release the parcel only after the buyer agrees to the revised total and a colleague checks the contents again.',
        ],
      },
    ],
    next: { path: '/crm-online-store', label: 'See how to check an order before packing' },
  },
};
