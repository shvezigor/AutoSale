import type { Article } from '../articles';

export const duplicates: Article = {
  slug: 'prevent-duplicate-orders',
  topic: 'orders',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як уникнути подвійних замовлень під час обробки повідомлень',
    seoTitle: 'Дублікати замовлень — як уникнути помилок',
    description: 'Відрізніть повторне повідомлення від другої покупки. Перевірте номер замовлення, склад посилки й рядки експорту перед комплектацією.',
    sections: [
      {
        title: 'Два повідомлення ще не означають дві посилки',
        paragraphs: [
          'О 10:15 покупець пише «Беру синій плед», а через годину повторює запит під іншим фото. Один менеджер уже почав оформлення, а його колега бачить нове повідомлення. Перед створенням ще одного замовлення перевірте, чи є відкрита покупка в цього клієнта.',
          'Зіставте варіант товару, кількість і побажання щодо доставки. Збіг імені або номера телефону дає привід перевірити ситуацію. Автоматично об’єднувати записи за цими ознаками ризиковано, особливо коли одна людина оформлює подарунки для кількох адресатів.',
        ],
      },
      {
        title: 'Поставте запитання, яке розрізняє три наміри',
        paragraphs: [
          'Покупець може нагадувати про першу річ, додавати ще одну до тієї самої посилки або оформлювати другу доставку. Запропонуйте ці варіанти в одному короткому повідомленні.',
        ],
        example: '«У нас уже записаний один синій плед. Залишаємо один, кладемо два разом чи оформлюємо ще один окремою посилкою?»',
      },
      {
        title: 'Перевірте номер і рядки експорту',
        paragraphs: [
          'Уявімо, що в таблиці двічі зустрічається номер DEMO-42. В одному рядку вказано плед, у другому — подарункову коробку. Якщо налаштовано експорт по одному рядку на товар, це очікуваний результат. У Sales AITO такий формат дозволяє переглянути позиції окремо.',
          'Якщо бачите два різні номери з однаковим складом, відкрийте обидві картки та звірте час підтвердження. Перевірте, чи вже була оплата або передача на пакування. Видалення рядка з таблиці не зупинить підготовку другої посилки.',
        ],
      },
      {
        title: 'Передайте рішення на пакування',
        paragraphs: [
          'У робочому списку позначте, який номер підтверджено і скільки посилок потрібно зібрати. Якщо помилковий запис уже передали на склад, отримайте підтвердження від комплектувальника, що він зупинив роботу. Наприкінці зміни звірте кількість погоджених відправлень із фактично підготовленими пакунками.',
        ],
      },
    ],
    next: { path: '/integrations', label: 'Як працює експорт з Instagram у Google Sheets' },
  },
  en: {
    title: 'How to prevent duplicate orders from customer messages',
    seoTitle: 'Prevent duplicate orders from Instagram DMs',
    description: 'Tell a repeated message from a second purchase. Check order references, parcel contents and export rows before the team packs another shipment.',
    sections: [
      {
        title: 'Two messages can refer to one parcel',
        paragraphs: [
          'At 10:15 a shopper writes “I’ll take the blue blanket.” An hour later they repeat the request under another photo. One rep has already started the order while a colleague sees a fresh message. Look for an open purchase before creating another one.',
          'Compare the variant, quantity and delivery preferences. A matching name or phone number is a reason to investigate. Merging records automatically on that basis can cause mistakes when one person buys gifts for different recipients.',
        ],
      },
      {
        title: 'Ask a question that separates three intentions',
        paragraphs: [
          'The shopper may be reminding you about the first blanket, adding one to the same parcel or placing a second order for separate delivery. Present the three choices in one short message.',
        ],
        example: '“We have one blue blanket on your order. Would you like to keep it at one, pack two together or send a second blanket separately?”',
      },
      {
        title: 'Check order numbers and export rows',
        paragraphs: [
          'Suppose DEMO-42 appears twice in a sheet. One line lists the blanket and the other a gift box. In an export with one row per item, that is expected. Sales AITO supports this format for reviewing separate order lines.',
          'If two different numbers have identical contents, open both records and compare confirmation times. Check whether a payment has been recorded or packing has already started. Removing a row from a spreadsheet will not stop a second shipment.',
        ],
      },
      {
        title: 'Tell the packing team what to do',
        paragraphs: [
          'Mark the confirmed order number and expected parcel count in the work list. If the incorrect order has reached the stockroom, get confirmation from the packer that work has stopped. At the end of the shift, compare the number of agreed shipments with the parcels actually prepared.',
        ],
      },
    ],
    next: { path: '/integrations', label: 'Explore Instagram and Google Sheets integrations' },
  },
};
