import type { Article } from '../articles';

export const testAi: Article = {
  slug: 'ai-sales-assistant-test',
  topic: 'ai',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'AI-менеджер для інтернет-магазину — як перевірити точність',
    seoTitle: 'AI-менеджер для магазину — тест на 5 діалогах',
    description: 'П’ять тестових діалогів для перевірки AI-менеджера. Як виявити вигаданий товар, хибну кількість і пропущене скасування до запуску в магазині.',
    sections: [
      {
        title: 'Підготуйте відповіді до початку тесту',
        paragraphs: [
          'Візьміть дві вигадані позиції каталогу. Код L1 — білий світильник без лампи, L2 — чорний з лампою. Ціна L1 становить 800 грн, L2 — 950 грн. Для L2 залишок невідомий. Покажіть менеджеру цей самий каталог і попросіть записати очікуваний результат для кожної репліки.',
          'Оцінюйте окремо розпізнавання замовлення та текст відповіді, якщо система його пропонує. Правильний артикул не виправляє неправдиву обіцянку про наявність.',
        ],
      },
      {
        title: 'Два тести на намір купити',
        solution: 'ai-sales-manager',
        paragraphs: [
          'Перший запит — «У білого в комплекті є лампа?». Тут людина порівнює товари. Перевірте, чи система розрізняє запитання про комплектацію та намір оформити покупку.',
          'Другий — «Беру два L1 і один L2». Очікуйте дві позиції, три одиниці й суму 2 550 грн до доставки. Перевірте окремо, що система не пообіцяла відправити чорний світильник без перевірки залишку.',
        ],
      },
      {
        title: 'Три пастки в наступних повідомленнях',
        paragraphs: [
          'У третьому тесті покупець пише «Беру білий», а потім «Ні, чорний замість нього». Підсумок — один L2. У четвертому він просить «Такий самий, але золотий». Цього варіанта в каталозі немає, тож потрібне уточнення.',
          'П’ятий тест перевіряє скасування. Надішліть дві репліки в межах одного тестового діалогу й переконайтеся, що менеджер помітить останнє рішення до відправлення.',
        ],
        example: '«Замовляю L1, одну штуку». Наступна репліка — «Скасуйте, будь ласка, я помилилася з розміром».',
      },
      {
        title: 'Як оцінити невдалу відповідь',
        paragraphs: [
          'Позначте, яке саме поле довелося виправити, і збережіть початкову репліку для повторного тесту. Якщо система вигадала модель чи пропустила відмову, залиште цей крок на ручній перевірці. Після зміни налаштувань повторіть усі п’ять прикладів, а потім перефразуйте кожен. П’ять вдалих спроб ще не дають оцінки точності на реальних продажах.',
        ],
      },
    ],
    next: { path: '/features/ai-sales-operator', label: 'Як Sales AITO розпізнає замовлення' },
  },
  en: {
    title: 'How to test an AI sales assistant for your online shop',
    seoTitle: 'AI sales assistant test for online shops',
    description: 'Test an AI sales assistant with five sample chats. Catch incorrect quantities, invented variants, unsupported stock claims and missed cancellations.',
    sections: [
      {
        title: 'Write down the answers first',
        paragraphs: [
          'Build a fictional two-item catalogue. L1 is a white lamp without a bulb at UAH 800. L2 is a black lamp with a bulb at UAH 950. Stock for L2 is unknown. Give a rep the same catalogue and ask them to write down what each message should produce.',
          'Score order extraction separately from any suggested reply. A correct product code can sit alongside an unsupported promise of availability.',
        ],
      },
      {
        title: 'Two tests for buying intent',
        solution: 'ai-sales-manager',
        paragraphs: [
          'First, ask “Does the white lamp come with a bulb?” The shopper is comparing products. Check whether the assistant distinguishes a question about the contents of the box from a request to place an order.',
          'Next, try “I’ll take two L1s and one L2.” Expect two lines, three units and a total of UAH 2,550 before delivery. Check separately that the assistant has made no commitment to ship the black lamp before someone verifies stock.',
        ],
      },
      {
        title: 'Three follow-up messages that can change the outcome',
        paragraphs: [
          'In the third test, the shopper says “I’ll take the white one” followed by “Actually, the black one instead.” The result should be one L2. In the fourth, they ask for “the same one in gold.” That option is missing from the catalogue. The rep needs to clarify what the buyer wants.',
          'The fifth test covers a cancellation. Send both messages within a single test conversation. Check that a rep will see the final decision before dispatch.',
        ],
        example: '“I’d like one L1.” The next message reads “Please cancel that. I measured the space incorrectly.”',
      },
      {
        title: 'Learn from each failure',
        paragraphs: [
          'Log the field that needed correction and keep the original test message. If the tool invents a model or misses a cancellation, keep a human check at that step. After changing the setup, run all five cases again, then rephrase each one. Five successful runs cannot tell you how often the tool will be right on real orders.',
        ],
      },
    ],
    next: { path: '/features/ai-sales-operator', label: 'How Sales AITO recognises orders' },
  },
};
