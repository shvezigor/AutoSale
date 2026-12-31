import type { Article } from '../articles';

export const firstReply: Article = {
  slug: 'instagram-first-response-time',
  topic: 'instagram-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Час першої відповіді в Instagram Direct. Як його виміряти в CRM',
    seoTitle: 'Час першої відповіді в Instagram Direct',
    description: 'Як рахувати час відповіді менеджера в Direct за діалогами з CRM. Приклад із нічним зверненням, медіаною та довгим очікуванням у черзі.',
    sections: [
      {
        title: 'Узгодьте, яке повідомлення вважати відповіддю',
        paragraphs: [
          'Клієнт запитав про наявність о 10:03, додав розмір о 10:05 і надіслав фото о 10:08. Менеджер уточнив колір о 10:11. Від першого звернення минуло вісім хвилин. Якщо почати відлік від фото, у звіті залишаться тільки три.',
          'Для оцінки роботи команди беріть першу відповідь людини, яка допомагає продовжити покупку. Автоматичне привітання позначайте окремо. Заздалегідь визначте, чи включати звернення щодо вже оформлених покупок.',
        ],
      },
      {
        title: 'Перевірте нічне звернення двома способами',
        paragraphs: [
          'Уявімо, що магазин працює щодня з 09:00 до 19:00. Покупець написав о 18:55 і отримав відповідь о 09:10 наступного ранку. Для команди минуло 15 робочих хвилин. Покупець чекав 14 годин і 15 хвилин.',
          'Запишіть обидва значення. Перше допоможе оцінити завантаження зміни, друге — вирішити, чи варто помітніше вказати години роботи в профілі Instagram.',
        ],
      },
      {
        title: 'Знайдіть діалоги, які приховує середнє',
        paragraphs: [
          'Відкрийте в CRM п’ять нових діалогів за однаковий період і випишіть час очікування за зростанням. Для прикладу використаємо робочі хвилини.',
        ],
        example: '2, 3, 4, 6, 35. Медіана — 4 хвилини. Середнє — 10 хвилин. Одна людина чекала довше, ніж решта четверо разом.',
      },
      {
        title: 'Розберіть найдовше очікування',
        paragraphs: [
          'З’ясуйте, що відбувалося протягом 35 хвилин. Якщо менеджер шукав товар на складі, домовтеся спочатку повідомляти клієнтові, коли буде результат перевірки. Наступного тижня повторіть замір у ті самі години. Діалоги без відповіді покажіть окремою кількістю, бо їхній час очікування досі зростає.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Переглянути чергу діалогів у CRM для Instagram' },
  },
  en: {
    title: 'How to measure first response time in Instagram DMs using your CRM',
    seoTitle: 'Instagram DM first response time',
    description: 'Measure first response time using Instagram conversations in your CRM. Work through an overnight enquiry, the median and one unusually long wait.',
    sections: [
      {
        title: 'Agree on what counts as a response',
        paragraphs: [
          'A shopper asks about availability at 10:03, adds a size at 10:05 and sends a photo at 10:08. A rep asks which colour at 10:11. Eight minutes have passed since the first enquiry. Starting from the photo would leave just three minutes in the report.',
          'For a team review, count the first human reply that moves the purchase forward. Record automatic greetings separately. Decide in advance whether to include questions about existing orders.',
        ],
      },
      {
        title: 'Measure an overnight enquiry two ways',
        paragraphs: [
          'Suppose the shop opens daily from 9 am to 7 pm. A customer writes at 6:55 pm and hears back at 9:10 the next morning. The team used 15 business minutes. The shopper waited 14 hours and 15 minutes.',
          'Write down both numbers. The first helps assess shift workload. The second can tell you whether opening hours need a more prominent place in the Instagram profile.',
        ],
      },
      {
        title: 'Find the conversations an average hides',
        paragraphs: [
          'Open five new conversations from the same period in the CRM. List the waits from shortest to longest. This example uses business minutes.',
        ],
        example: '2, 3, 4, 6, 35. The median is 4 minutes. The mean is 10 minutes. One person waited longer than the other four combined.',
      },
      {
        title: 'Investigate the longest wait',
        paragraphs: [
          'Find out what happened during those 35 minutes. If the rep was looking for an item in the stockroom, agree to tell the buyer when to expect an update before starting the search. Repeat the exercise at the same hours next week. Report unanswered conversations as a separate count because those waits are still growing.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'See the conversation queue in the Instagram CRM' },
  },
};
