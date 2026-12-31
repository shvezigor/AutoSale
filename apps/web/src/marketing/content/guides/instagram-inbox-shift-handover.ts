import type { Article } from '../articles';

export const handover: Article = {
  slug: 'instagram-inbox-shift-handover',
  topic: 'crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як передати діалоги в Instagram Direct іншому менеджеру',
    seoTitle: 'Передача діалогів у Direct між менеджерами',
    description: 'Шаблон нотатки для зміни менеджера. Як передати обіцянку покупцеві, термін відповіді та стан замовлення без повторних запитань.',
    sections: [
      {
        title: 'Почніть із найближчої обіцянки',
        paragraphs: [
          'За десять хвилин до кінця зміни перегляньте незавершені діалоги. Спочатку знайдіть ті, де магазин обіцяв щось до конкретного часу. Навіть якщо останнє повідомлення написав менеджер, дія все ще може бути за магазином.',
          'Наприклад, о 16:40 покупець попросив фото шва на сумці. Менеджер домовився надіслати його до 18:00, а його зміна завершується о 17:00. Позначка «відповіли» приховує головне — покупець досі чекає на фото.',
        ],
      },
      {
        title: 'Запишіть чотири факти',
        paragraphs: [
          'Залиште в робочому журналі посилання на діалог, узгоджений варіант товару, наступну дію з терміном і відповідального. Якщо номер замовлення вже є, додайте його поруч. Телефон і адресу покупця дублювати в нотатці не потрібно.',
        ],
        example: 'Діалог D-17 · сумка S4, чорна · фото внутрішнього шва обіцяли до 18:00 · Олена отримує фото зі складу й відповідає в цьому ж діалозі. Замовлення ще не підтверджене.',
      },
      {
        title: 'Передайте відповідальність явно',
        paragraphs: [
          'Нехай колега відкриє діалог і перевірить повідомлення після часу нотатки. Покупець міг устигнути змінити колір. Колега підтверджує, що бере звернення, і лише після цього попередній менеджер прибирає його зі свого списку.',
          'Якщо до зміни залишилося кілька хвилин і ніхто не підтвердив прийняття, передайте звернення старшому зміни. Список без відповідального не гарантує відповіді.',
        ],
      },
      {
        title: 'Закрийте попередню домовленість',
        paragraphs: [
          'О 17:50 фото ще немає. Замість мовчання повідомте покупця, що перевірка триває, і погодьте з ним зручний час відповіді. Змініть термін у журналі. Коли фото надіслано, зафіксуйте результат окремо від рішення про купівлю. Виконана обіцянка і підтверджене замовлення — різні події.',
        ],
      },
    ],
    next: { path: '/solutions', label: 'Робота команди з діалогами в Sales AITO' },
  },
  en: {
    title: 'How to hand over Instagram DMs at shift change',
    seoTitle: 'Instagram DM handover for sales teams',
    description: 'A shift note template for sales teams sharing an Instagram inbox. Pass on the next action, deadline and order status without asking buyers to repeat themselves.',
    sections: [
      {
        title: 'Start with the next promise due',
        paragraphs: [
          'Ten minutes before the end of a shift, review open conversations. Start with promises that have a deadline. Even when a rep sent the last message, the shop may still owe the customer an answer.',
          'At 4:40 pm a shopper asks to see a close-up of the seam inside a bag. The rep promises a photo by 6 pm and finishes work at 5 pm. A conversation marked as answered can easily hide the fact that the buyer is still waiting.',
        ],
      },
      {
        title: 'Write down four facts',
        paragraphs: [
          'In a shared work log, record a link to the conversation, the agreed product variant, the next action with a deadline and the person responsible. Add the order number if one exists. Leave the buyer’s phone number and address out of the handover note.',
        ],
        example: 'Chat D-17 · black S4 bag · inside seam photo due by 6 pm · Olena will get the photo from the stockroom and reply in this thread. Order still unconfirmed.',
      },
      {
        title: 'Agree on who takes over',
        paragraphs: [
          'Ask the incoming rep to open the thread and check for messages sent after the note was written. The buyer may have changed colours in the meantime. The new rep acknowledges the task before the outgoing rep clears it from their list.',
          'If nobody accepts the task as the shift ends, escalate it to the shift lead. A queue with no named owner leaves the customer waiting.',
        ],
      },
      {
        title: 'Close the original promise',
        paragraphs: [
          'It is 5:50 pm and the photo has yet to arrive. Update the buyer on the delay and agree on a suitable time to get back to them. Change the deadline in the log. Once the photo goes out, record that separately from the purchase decision. A promise kept and an order confirmed are two different events.',
        ],
      },
    ],
    next: { path: '/solutions', label: 'Explore team sales workflows' },
  },
};
