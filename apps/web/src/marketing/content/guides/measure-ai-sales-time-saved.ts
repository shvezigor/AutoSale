import type { Article } from '../articles';

export const aiTime: Article = {
  slug: 'measure-ai-sales-time-saved',
  topic: 'ai',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Скільки часу економить AI для продажів у Direct',
    seoTitle: 'AI для продажів — як виміряти економію часу',
    description: 'Порівняйте ручну обробку замовлень із роботою AI. Приклад розрахунку враховує перевірку, виправлення та час на підтримку каталогу.',
    sections: [
      {
        title: 'Відокремте роботу від очікування',
        paragraphs: [
          'Менеджер відкрив чат о 10:00, за дві хвилини запитав розмір і отримав відповідь об 11:00. Ще три хвилини пішло на оформлення. Покупка тривала 63 хвилини, менеджер працював п’ять. Для оцінки навантаження потрібне друге число.',
          'Запускайте таймер, коли читаєте діалог, шукаєте товар або заповнюєте замовлення. Ставте його на паузу, коли чекаєте покупця. Затримку до першої відповіді клієнту рахуйте окремо.',
        ],
      },
      {
        title: 'Складіть дві подібні групи',
        solution: 'instagram-automation',
        paragraphs: [
          'Для проби візьміть 20 ручних замовлень і 20 із допомогою AI. У кожній групі залиште однакову кількість простих покупок, замовлень із кількома позиціями та замін. Розподіліть роботу між тими самими менеджерами, щоб досвід одного працівника не визначив результат.',
          'Записуйте активний час, хвилини на виправлення й помилки, помічені після підтвердження. Включіть випадки, коли довелося весь запис створити вручну. Інакше найскладніші діалоги зникнуть зі звіту.',
        ],
      },
      {
        title: 'Розрахунок на умовних даних',
        paragraphs: [
          'Уявімо, що ручна обробка зайняла 100 хвилин. З AI перевірка тривала 54 хвилини, виправлення — ще 16. Додатково менеджер витратив 10 хвилин на уточнення назв у каталозі саме для цієї групи.',
        ],
        example: 'Економія на 20 замовленнях дорівнює 100 − 54 − 16 − 10 = 20 хвилин. У середньому це одна хвилина на замовлення, або 20% початкового часу.',
      },
      {
        title: 'Де шукати наступне покращення',
        paragraphs: [
          'Перегляньте три найдовші випадки. Якщо у всіх менеджер шукав той самий набір під різними назвами, додайте зрозумілий опис комплекту. Повторіть замір із новою групою. Якщо час зменшився, а кількість помилок у відправленнях зросла, поверніть перевірку проблемного поля.',
        ],
      },
    ],
    next: { path: '/platform', label: 'Переглянути етапи обробки в Sales AITO' },
  },
  en: {
    title: 'How much time does AI save on Instagram sales?',
    seoTitle: 'Measure time saved by AI in sales',
    description: 'Compare manual and AI-assisted order entry. A worked example includes review, corrections and extra catalogue maintenance so you can measure time saved.',
    sections: [
      {
        title: 'Separate work from waiting',
        paragraphs: [
          'A rep opens a chat at 10 am, spends two minutes checking the request and asks for a size. The answer arrives at 11 am. The rep takes three more minutes to finish the order. The purchase took 63 minutes and the rep worked for five. Use the second number to estimate workload.',
          'Run a timer while reading messages, finding products and entering order details. Pause it while waiting for the customer. Measure how long the buyer waited for an initial response separately.',
        ],
      },
      {
        title: 'Build comparable groups',
        solution: 'instagram-automation',
        paragraphs: [
          'Try 20 manual orders and 20 with AI assistance. Include the same mix of simple purchases, multi-item baskets and substitutions in each group. Use the same reps for both methods so one person’s experience does not determine the outcome.',
          'Record active minutes, time spent on corrections and mistakes discovered after confirmation. Include cases where the rep had to start over manually. Excluding those would remove the hardest conversations from the sample.',
        ],
      },
      {
        title: 'Work through the numbers',
        paragraphs: [
          'Suppose manual processing takes 100 minutes. With AI, reps spend 54 minutes reviewing orders and another 16 making corrections. They also spend 10 extra minutes clarifying catalogue names specifically for this batch.',
        ],
        example: 'Time saved across 20 orders is 100 − 54 − 16 − 10 = 20 minutes. That is one minute per order on average, or 20% of the original time.',
      },
      {
        title: 'Decide what to improve next',
        paragraphs: [
          'Open the three slowest cases. If reps were searching for the same bundle under different names, add a clear description of its contents. Repeat the measurement on a fresh group. If handling time falls but more errors reach dispatch, restore the check for the field that keeps going wrong.',
        ],
      },
    ],
    next: { path: '/platform', label: 'Explore the Sales AITO order workflow' },
  },
};
