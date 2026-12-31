import type { Article } from '../articles';

export const repeatOrder: Article = {
  slug: 'instagram-repeat-orders',
  topic: 'instagram-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Повторні продажі в Instagram. Що перевірити, коли просять «як минулого разу»',
    seoTitle: 'Повторні замовлення в CRM для Instagram',
    description: 'Як відновити попередній вибір за діалогом у Direct, звірити нову ціну й уточнити доставку без зайвих запитань та повторення особистих даних.',
    sections: [
      {
        title: 'З’ясуйте, яку саме покупку повторити',
        paragraphs: [
          '«Можна ще два пакети, як минулого разу?» В історії діалогу кав’ярні є дві покупки. Спочатку клієнт замовив зерно для еспресо, потім — мелену каву на подарунок. Останнє замовлення не завжди підказує, що покупець п’є вдома.',
          'Відкрийте в CRM попередні репліки в Direct. Знайдіть фінальний вибір, особливо якщо під час розмови змінювали помел або вагу. Запропонуйте покупцеві пригадати різницю за однією ознакою.',
        ],
        example: '«Повторюємо каву в зернах для вашої кавомашини чи мелену, яку брали на подарунок?»',
      },
      {
        title: 'Перевірте, що змінилося в каталозі',
        paragraphs: [
          'Клієнт обрав зерно. Раніше пачка важила 250 г і коштувала 280 грн. Тепер цей сорт продається по 200 г за 260 грн. За два пакети покупець заплатить на 40 грн менше, проте отримає на 100 г менше кави.',
          'Назвіть обидві зміни до підтвердження. Запитайте, чи достатньо 400 г. Після відповіді звірте артикул актуальної пачки та кількість у новому замовленні.',
        ],
      },
      {
        title: 'Запитайте про доставку заново',
        paragraphs: [
          'Попередній подарунок міг отримувати хтось інший. Попросіть клієнта повідомити актуальні дані доставки для цієї покупки. Не цитуйте чужий телефон чи адресу з минулого листування.',
          'Коли деталі узгоджено, надішліть короткий підсумок. Для двох пачок це зерно, 2 × 200 г, разом 520 грн за каву. Окремо погодьте доставку.',
        ],
      },
      {
        title: 'Залиште корисний орієнтир на майбутнє',
        paragraphs: [
          'Напишіть назву сорту та тип помелу в підсумку прямо в Direct. Якщо наступного разу покупець захоче іншу кількість, колега зможе знайти точну назву навіть після зміни пакування.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Як звірити замовлення з діалогом в Instagram' },
  },
  en: {
    title: 'Repeat sales on Instagram. What to check when a buyer asks for “the usual”',
    seoTitle: 'Repeat orders in an Instagram CRM',
    description: 'Use a previous Instagram DM to identify the right product, explain a price change and confirm delivery details without repeating personal information.',
    sections: [
      {
        title: 'Identify the purchase to repeat',
        paragraphs: [
          '“Can I get two more bags like last time?” A coffee shop finds two purchases in the conversation. First the customer bought whole beans for espresso, then ground coffee as a gift. The latest order may tell you very little about what the customer drinks at home.',
          'Open the earlier DMs in the CRM. Look for the final choice, especially if the grind or weight changed during the conversation. Give the shopper one easy distinction to remember.',
        ],
        example: '“Would you like the whole beans for your espresso machine or the ground coffee you bought as a gift?”',
      },
      {
        title: 'Check what changed in the catalogue',
        paragraphs: [
          'The customer chooses beans. A bag used to weigh 250 g and cost UAH 280. The same coffee now comes in 200 g bags at UAH 260. Two bags cost UAH 40 less, but the buyer gets 100 g less coffee.',
          'Mention both changes before confirming. Ask whether 400 g is enough. Once the buyer replies, check the current pack SKU and quantity on the new order.',
        ],
      },
      {
        title: 'Ask for fresh delivery details',
        paragraphs: [
          'Someone else may have received the gift. Ask the buyer for delivery details for this purchase. Avoid quoting another recipient’s phone number or address from the earlier conversation.',
          'After agreeing on the details, send a short summary. For two bags that means whole beans, 2 × 200 g, UAH 520 for the coffee. Confirm delivery separately.',
        ],
      },
      {
        title: 'Leave a useful reference',
        paragraphs: [
          'Include the coffee name and grind preference in the DM summary. If the buyer wants a different quantity next time, a colleague can find the exact product even after another packaging change.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Match an Instagram conversation to an order' },
  },
};
