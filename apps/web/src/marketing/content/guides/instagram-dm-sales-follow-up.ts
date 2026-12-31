import type { Article } from '../articles';

export const followUp: Article = {
  slug: 'instagram-dm-sales-follow-up',
  topic: 'direct',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Що написати клієнту, який перестав відповідати в Direct',
    seoTitle: 'Клієнт не відповідає в Direct — що написати',
    description: 'Три способи продовжити розмову після паузи. Як повернутися з обіцяними замірами, пояснити різницю в ціні або спокійно закрити діалог.',
    sections: [
      {
        title: 'Спочатку перевірте, за ким наступна дія',
        paragraphs: [
          'Прочитайте останнє запитання покупця і свою відповідь. Якщо людина запитала, чи поміститься ноутбук у рюкзак, а отримала лише зовнішні габарити, їй досі бракує інформації. Знайдіть внутрішні заміри й перевірте ширину блискавки.',
          'Коли людина попросила написати у п’ятницю, дотримуйтеся цього часу. Якщо вона відмовилася від покупки або попросила не писати, закрийте звернення. Універсального інтервалу для всіх діалогів немає.',
        ],
      },
      {
        title: 'Ситуація 1. Магазин обіцяв уточнити деталі',
        paragraphs: [
          'У повідомленні нагадайте, що саме перевіряли. Додайте результат і поясніть, як покупець може ним скористатися. Вигадані розміри нижче замініть фактичними замірами товару.',
        ],
        example: '«Звірив розміри рюкзака. Внутрішня кишеня має 34 × 24 см, а отвір зверху — 32 см. Яка ширина вашого ноутбука в чохлі?»',
      },
      {
        title: 'Ситуація 2. Покупець порівнює ціни',
        paragraphs: [
          'Якщо покупець запитував про різницю між моделями, порівняйте їх за його потребою. Для людини, яка бере рюкзак у короткі поїздки, важливішими можуть бути вага й місткість, ніж кількість відділень.',
        ],
        example: '«Уточнила різницю між моделями. У легшій 16 літрів і немає каркаса. Друга вміщує 22 літри й коштує на 300 грн більше. Для ваших поїздок який об’єм зручніший?»',
      },
      {
        title: 'Ситуація 3. Людина попросила час',
        paragraphs: [
          'Якщо ви заздалегідь погодили нагадування, поверніться до конкретного вибору. Уникайте вигаданих строків і повідомлень про останню одиницю без перевірки. Якщо відповіді немає, завершіть активне листування й залиште покупцеві можливість повернутися самостійно.',
        ],
        example: '«Ви просили нагадати в п’ятницю про синій рюкзак на 16 літрів. Якщо ще обираєте, я можу перевірити наявність. Якщо плани змінилися, відповідати не обов’язково».',
      },
    ],
    next: { path: '/platform', label: 'Як у Sales AITO працюють із діалогами' },
  },
  en: {
    title: 'What to say when a shopper stops replying on Instagram',
    seoTitle: 'Instagram DM follow-up messages after a pause',
    description: 'Three DM follow-ups for a quiet conversation. Send a measurement, explain a price difference or close the loop after an agreed reminder.',
    sections: [
      {
        title: 'Check who owes the next answer',
        paragraphs: [
          'Read the shopper’s last question and your reply. If they asked whether their laptop would fit in a backpack and received only the outside dimensions, the question is still open. Measure the inside pocket and the width of the zip opening.',
          'If the shopper asked for a message on Friday, honour that timing. If they declined or asked you to stop, close the enquiry. One fixed reminder schedule will rarely suit every conversation.',
        ],
      },
      {
        title: 'When you promised to check something',
        paragraphs: [
          'Remind the buyer what you checked. Give them the result and explain how they can use it. Replace the fictional dimensions below with actual measurements from the product.',
        ],
        example: '“I checked the backpack for you. The inner pocket is 34 × 24 cm and the top opening is 32 cm wide. How wide is your laptop with the sleeve on?”',
      },
      {
        title: 'When the buyer is comparing prices',
        paragraphs: [
          'If the buyer asked why two models cost different amounts, compare them in terms of the intended use. For short trips, weight and capacity may matter more than the number of compartments.',
        ],
        example: '“I checked both models. The lighter one holds 16 litres and has no frame. The second holds 22 litres and costs UAH 300 more. Which capacity would suit your trips?”',
      },
      {
        title: 'When someone asked for time',
        paragraphs: [
          'If the buyer agreed to a reminder, bring up the specific choice again. Avoid invented deadlines or claims about the last unit without checking stock. If you hear nothing back, stop the follow-ups and let the shopper decide whether to return.',
        ],
        example: '“You asked me to check in on Friday about the blue 16-litre backpack. If you’re still deciding, I can check availability. No need to reply if your plans have changed.”',
      },
    ],
    next: { path: '/platform', label: 'How Sales AITO organises conversations' },
  },
};
