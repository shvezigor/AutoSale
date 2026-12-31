import type { Locale } from '../routing/locales';

type Pair = [string, string];

type SolutionCopy = {
  title: string;
  seoTitle: string;
  description: string;
  summary: string;
  example: string;
  fields: Pair[];
  heading: string;
  steps: Pair[];
  questions: Pair[];
};

export const solutionLabels = {
  'crm-instagram': { uk: 'CRM для Instagram Direct', en: 'CRM for Instagram DMs' },
  'crm-online-store': { uk: 'CRM для інтернет-магазину', en: 'CRM for online stores' },
  'ai-sales-manager': { uk: 'AI-менеджер з продажу', en: 'AI sales assistant' },
  'instagram-automation': { uk: 'Автоматизація Instagram', en: 'Instagram sales automation' },
  'order-management': { uk: 'Облік замовлень', en: 'Order management' },
};

export type SolutionSlug = keyof typeof solutionLabels;

type Solution = { slug: SolutionSlug; guide: string; related: SolutionSlug } & Record<Locale, SolutionCopy>;

export const solutions: Solution[] = [
  {
    slug: 'crm-instagram',
    guide: 'instagram-crm-sales-funnel',
    related: 'instagram-automation',
    uk: {
      title: 'CRM для Instagram Direct',
      seoTitle: 'CRM для Instagram — діалоги й замовлення',
      description: 'Працюйте з діалогами Instagram в одній черзі. У Sales AITO менеджер звіряє останнє повідомлення з товаром у каталозі й підтверджує замовлення.',
      summary: 'Як передати діалог колезі й зберегти останні домовленості з покупцем.',
      example: '«Залишаємо синю сумку. Тільки ремінець хочу довгий, як на другому фото».',
      fields: [['Покупець обрав', 'Синю сумку'], ['Зміна в діалозі', 'Довгий ремінець'], ['Треба уточнити', 'Довжину в сантиметрах']],
      heading: 'Як підхопити розмову посеред зміни',
      steps: [
        ['Знайдіть останню домовленість', 'У спільній черзі відкрийте діалог в Instagram. Покупець уже визначився з кольором, тож колезі достатньо переглянути останнє уточнення про ремінець.'],
        ['Перевірте варіант у каталозі', 'Якщо до синьої сумки є ремінці на 100 і 120 см, слова «довгий» замало. Замість повторного запиту про модель можна запитати «Вам підійде ремінець на 120 см?»'],
        ['Закрийте питання перед підтвердженням', 'Після відповіді звірте вибраний варіант і ціну в замовленні. Коли домовленість збігається з даними в картці, підтвердьте її для передачі в Google Таблиці.'],
      ],
      questions: [
        ['Коли магазину вже потрібна CRM для Instagram?', 'Візьміть п’ять недавніх діалогів. Якщо для завершення покупки колега щоразу уточнює у вас колір, ціну або обіцяну комплектацію, спробуйте провести ті самі сценарії в одній черзі з каталогом.'],
        ['Що показати команді на демо?', 'Підготуйте умовний діалог, де покупець змінює лише одну деталь. Нехай інший менеджер знайде зміну та перевірить замовлення без усної підказки.'],
      ],
    },
    en: {
      title: 'CRM for Instagram DMs',
      seoTitle: 'Instagram CRM for DMs and orders',
      description: 'Keep Instagram conversations in one queue. With Sales AITO, a teammate can check a buyer’s latest request against the catalogue before confirming the order.',
      summary: 'Hand a conversation to a teammate without losing the latest request.',
      example: '“I’ll keep the blue bag. Just change the strap to the long one in the second photo.”',
      fields: [['Buyer chose', 'Blue bag'], ['Latest change', 'Long strap'], ['Still needed', 'Length in centimetres']],
      heading: 'Pick up a conversation mid-shift',
      steps: [
        ['Find the last agreement', 'Open the Instagram thread in the shared queue. The buyer has already settled on a colour. Your teammate can focus on the last message about the strap.'],
        ['Check the catalogue options', 'If the blue bag comes with a 100 cm or a 120 cm strap, “long” leaves room for error. A specific question keeps the conversation moving. “Would the 120 cm strap work for you?”'],
        ['Resolve the change before approval', 'Once the customer replies, compare the selected variant and price with the order. Approve it for export to Google Sheets when the details match.'],
      ],
      questions: [
        ['When is it time for an Instagram CRM?', 'Take five recent conversations. If a teammate keeps asking you to confirm the colour, price or accessories, try the same cases in a shared queue with the catalogue at hand.'],
        ['What should we try in a demo?', 'Bring a sample conversation where a customer changes one detail. Ask another teammate to find that change and review the order without a verbal briefing.'],
      ],
    },
  },
  {
    slug: 'ai-sales-manager',
    guide: 'ai-sales-assistant-test',
    related: 'order-management',
    uk: {
      title: 'AI-менеджер з продажу для інтернет-магазину',
      seoTitle: 'AI-менеджер з продажу для інтернет-магазину',
      description: 'AI-менеджер Sales AITO знаходить товар, кількість і деталі доставки в Direct. Перевірте на прикладі, які рішення залишаються за продавцем.',
      summary: 'Що AI може взяти з повідомлення і коли потрібне рішення продавця.',
      example: '«Візьму два подарункові набори з лавандою. Один відправте сестрі у Львів».',
      fields: [['Товар', 'Набір із лавандою'], ['Кількість', '2 набори'], ['Відкрите питання', 'Куди доставити другий?']],
      heading: 'Де закінчується робота AI',
      steps: [
        ['Розпізнавання покупки', 'AI шукає назву, кількість і дані одержувача в розмові. Тут покупець назвав два набори, але вказав місто лише для одного. Самої згадки Львова недостатньо для оформлення обох.'],
        ['Вибір товару', 'Sales AITO зіставляє текст із каталогом. Якщо лаванда є і в наборі свічок, і в наборі косметики, менеджер перевіряє запропонований збіг за попередніми повідомленнями.'],
        ['Рішення щодо доставки', 'Продавець уточнює адреси й одержувачів для кожного набору. Перед підтвердженням він перевіряє, що в замовленнях разом два набори й кожен потрапить до потрібного покупця.'],
      ],
      questions: [
        ['Хто затверджує замовлення?', 'Менеджер магазину. Він може виправити товар, кількість і дані доставки перед підтвердженням. За підключеного експорту в Google Таблиці надходять підтверджені дані.'],
        ['Як оцінити користь AI для своєї команди?', 'Виберіть десять знеособлених прикладів з однозначними й неповними замовленнями. Порівняйте час на ручне введення з часом на перевірку та виправлення. Окремо порахуйте помилки у варіантах товару.'],
      ],
    },
    en: {
      title: 'AI sales assistant for online stores',
      seoTitle: 'AI sales assistant for online stores',
      description: 'Sales AITO identifies items, quantities and delivery details in Instagram DMs. See what the AI can extract and where a sales rep needs to step in.',
      summary: 'See what AI can extract from a message and which decisions need a person.',
      example: '“I’ll take two lavender gift sets. Send one to my sister in Lviv.”',
      fields: [['Product', 'Lavender gift set'], ['Quantity', '2 sets'], ['Open question', 'Where does the second go?']],
      heading: 'Where the sales rep takes over',
      steps: [
        ['Reading the request', 'AI looks for product names, quantities and recipient details in the conversation. The buyer mentions two sets but gives a city for only one. Lviv cannot safely be used as the destination for both.'],
        ['Selecting the right product', 'Sales AITO checks the request against the catalogue. If both the candle set and the skincare set feature lavender, a rep can check the proposed match against earlier messages.'],
        ['Confirming delivery', 'The rep asks for the address and recipient for each set. Before approval, they check that the orders add up to two sets and that each goes to the intended recipient.'],
      ],
      questions: [
        ['Who approves the order?', 'A member of your sales team can correct the item, quantity and delivery details before approval. When Google Sheets export is connected, confirmed details go to your spreadsheet.'],
        ['How do I measure the benefit for my team?', 'Choose ten anonymised examples, including both complete and incomplete orders. Compare manual entry time with time spent reviewing and correcting the draft. Count product variant errors separately.'],
      ],
    },
  },
  {
    slug: 'instagram-automation',
    guide: 'measure-ai-sales-time-saved',
    related: 'crm-instagram',
    uk: {
      title: 'Автоматизація продажів в Instagram',
      seoTitle: 'Автоматизація Instagram Direct для продажів',
      description: 'Перенесіть замовлення з Instagram Direct у Google Таблиці без повторного введення. Sales AITO зіставляє товар із каталогом, менеджер перевіряє деталі.',
      summary: 'Як налаштувати шлях від повідомлення в Direct до рядка в Google Таблицях.',
      example: '«Додайте до чашки ще дві кришки. Адреса та сама».',
      fields: [['У діалозі', 'Чашка й дві кришки'], ['Перед експортом', 'Перевірка адреси'], ['У Google Таблицях', 'Дві товарні позиції']],
      heading: 'Що налаштувати для першого експорту',
      steps: [
        ['Підготуйте каталог', 'Імпортуйте файл із товарами. Для чашки та запасної кришки вкажіть окремі артикули й ціни. Якщо кришки різного діаметра, додайте діаметр до назви варіанта.'],
        ['Перевірте діалог у Direct', 'Після підключення Instagram відкрийте замовлення з кількома позиціями. Звірте кількість кришок і сумісність із чашкою. Фразу «адреса та сама» варто уточнити, якщо в історії є кілька адрес.'],
        ['Зіставте колонки таблиці', 'Підключіть Google Таблиці й виберіть окремий рядок для кожної позиції. Після підтвердження перевірте артикул, кількість і суму в обох рядках. Дві однакові кришки мають кількість 2 в одному рядку.'],
      ],
      questions: [
        ['З чого почати автоматизацію Instagram, якщо таблиця вже є?', 'Зробіть копію робочого аркуша із заголовками без даних покупців. Зіставте колонки й перевірте одне тестове замовлення. Так можна зберегти звичний порядок стовпців для команди.'],
        ['Як зрозуміти, чи стало менше ручної роботи?', 'Засічіть час від отримання повних даних до появи рядка в таблиці. Порівняйте однакову кількість простих і складних замовлень до та після підключення. Врахуйте час на виправлення.'],
      ],
    },
    en: {
      title: 'Instagram sales automation',
      seoTitle: 'Instagram DM automation for sales',
      description: 'Move orders from Instagram DMs to Google Sheets without retyping. Sales AITO matches products to your catalogue and your team reviews the details.',
      summary: 'Connect a DM, a catalogue match and a confirmed Google Sheets entry.',
      example: '“Add two spare lids to the mug, please. Same address as before.”',
      fields: [['In the conversation', 'A mug and two lids'], ['Before export', 'Check the address'], ['In Google Sheets', 'Two line items']],
      heading: 'Set up the first export',
      steps: [
        ['Prepare your catalogue', 'Import your product file. Give the mug and the spare lid their own SKUs and prices. Include the diameter in the variant name if you stock several lid sizes.'],
        ['Review an Instagram DM', 'Connect Instagram and open an order with multiple items. Check the lid quantity and fit. If several addresses appear in the conversation, confirm which one the buyer means by “same address”.'],
        ['Map the spreadsheet columns', 'Connect Google Sheets and choose one row per item. After approval, check the SKU, quantity and amount in both rows. Two identical lids belong on a single line with a quantity of two.'],
      ],
      questions: [
        ['Can we keep our existing spreadsheet layout?', 'Make a copy of the sheet with just the headers and no customer details. Map the columns and check a sample order. This lets your team keep its familiar column order.'],
        ['How do we know if automation saves work?', 'Time the process from receiving the complete order details to seeing the spreadsheet entry. Compare the same mix of simple and complex orders before and after setup. Include time spent correcting mistakes.'],
      ],
    },
  },
  {
    slug: 'order-management',
    guide: 'instagram-orders-google-sheets',
    related: 'crm-online-store',
    uk: {
      title: 'Програма для обліку замовлень',
      seoTitle: 'Програма для обліку замовлень з Instagram',
      description: 'Ведіть облік замовлень з Instagram у Sales AITO. Звіряйте кількість, ціну й суму та вибирайте формат експорту в Google Таблиці для продажів або комплектації.',
      summary: 'Як звірити суми та вибрати між одним рядком на покупку й окремими позиціями.',
      example: 'Одне замовлення, три товари, два артикули',
      fields: [['Блокнот · 2 × 180 грн', '360 грн'], ['Ручка · 1 × 90 грн', '90 грн'], ['Разом без доставки', '450 грн']],
      heading: 'Два способи записати одну покупку',
      steps: [
        ['Для обліку продажів', 'Виберіть один рядок на замовлення, якщо власнику потрібна кількість покупок за день та їхня загальна сума. У прикладі до звіту потрапить одна покупка на 450 грн, хоча всередині три одиниці товару.'],
        ['Для комплектації', 'Для обробки замовлень за артикулами виберіть рядок на позицію. Працівник побачить два блокноти в першому рядку та одну ручку в другому. Номер замовлення пов’язує обидва рядки.'],
        ['Для звірки наприкінці дня', 'У форматі за позиціями підсумовуйте суми рядків. У прикладі 360 + 90 = 450 грн. Якщо додатково врахувати ще й загальну суму замовлення, звіт помилково покаже 900 грн.'],
      ],
      questions: [
        ['Як врахувати зміну кількості в Direct?', 'Якщо покупець залишає лише один блокнот, виправте кількість перед підтвердженням. Перевірте новий підсумок 180 + 90 = 270 грн і лише тоді передайте дані в таблицю.'],
        ['Як порахувати замовлення за кількома рядками?', 'Рахуйте унікальні номери замовлень за потрібний період. Для перевірки окремо порівняйте суму позицій із сумою покупок на однакових умовах щодо доставки та знижок.'],
      ],
    },
    en: {
      title: 'Order management software for Instagram',
      seoTitle: 'Order management software for Instagram',
      description: 'Check quantities, unit prices and totals in Sales AITO. Export Instagram orders to Google Sheets by order for sales reports or by line item for packing.',
      summary: 'Check totals and choose between one row per purchase and one per line item.',
      example: 'One order, three units, two SKUs',
      fields: [['Notebook · 2 × 180 UAH', '360 UAH'], ['Pen · 1 × 90 UAH', '90 UAH'], ['Total before shipping', '450 UAH']],
      heading: 'Two ways to record one purchase',
      steps: [
        ['For sales reporting', 'Choose one row per order if the owner needs a count of daily purchases and their total value. The example adds one purchase worth 450 UAH to the report, even though it contains three units.'],
        ['For packing', 'Choose one row per item when your team works by SKU. The packer sees two notebooks on the first line and one pen on the second. The order number connects both lines.'],
        ['For end-of-day checks', 'In the item layout, sum the line amounts. Here, 360 + 90 = 450 UAH. Adding the order total to the line amounts would incorrectly double the sale to 900 UAH.'],
      ],
      questions: [
        ['What if a customer changes the quantity in a DM?', 'If the buyer decides to keep only one notebook, correct the quantity before approval. Check the new total of 180 + 90 = 270 UAH before exporting the order.'],
        ['How can we count orders across multiple rows?', 'Count unique order numbers for the period. To cross-check revenue, compare summed line amounts with order totals using the same treatment of shipping and discounts.'],
      ],
    },
  },
  {
    slug: 'crm-online-store',
    guide: 'online-store-excel-to-crm',
    related: 'crm-instagram',
    uk: {
      title: 'CRM для інтернет-магазину',
      seoTitle: 'CRM для інтернет-магазину з продажами в Direct',
      description: 'Sales AITO поєднує каталог інтернет-магазину із замовленнями в Instagram. Перевіряйте артикули, кольори й розміри перед передачею на комплектацію.',
      summary: 'Як узгодити каталог із замовленнями, коли одна модель має кілька варіантів.',
      example: '«Хочу худі Лінія, графітове M і молочне S».',
      fields: [['Графіт · M', 'LN-GR-M'], ['Молочний · S', 'LN-ML-S'], ['До комплектації', '2 різні варіанти']],
      heading: 'Від каталогу магазину до комплектації',
      steps: [
        ['Дайте кожному варіанту свій артикул', 'У файлі Excel або CSV розділіть худі за кольором і розміром. Для трьох кольорів і чотирьох розмірів за повного асортименту це 12 комбінацій. Імпортуйте каталог у Sales AITO.'],
        ['Звірте кожну позицію з повідомленням', 'У цьому прикладі важливо зберегти пари «графітове M» та «молочне S». Перевірте обидва артикули в картці замовлення. Одного загального запису «два худі» замало для пакування.'],
        ['Передайте команді конкретні товари', 'Після перевірки підтвердьте замовлення. У Google Таблицях із розбивкою за позиціями пакувальник може звірити кожен артикул із ярликом на товарі, не перечитуючи Direct.'],
      ],
      questions: [
        ['Як перевірити, чи підходить CRM для мого товарного бізнесу?', 'Почніть з однієї моделі, яку покупці часто плутають. На демо перевірте шлях від двох схожих варіантів у файлі до двох різних артикулів у підтвердженому замовленні.'],
        ['Як підібрати тариф для магазину?', 'Порахуйте замовлення за найбільш завантажений місяць, кількість працівників і обсяг каталогу для імпорту. Зіставте всі три числа з лімітами на сторінці тарифів.'],
      ],
    },
    en: {
      title: 'CRM for online stores',
      seoTitle: 'CRM for online stores selling on Instagram',
      description: 'Connect your online store catalogue to Instagram orders with Sales AITO. Check SKUs, colours and sizes before handing each order to the packing team.',
      summary: 'Match requests to a catalogue when one product comes in several variants.',
      example: '“Two Line hoodies please, a charcoal M and a cream S.”',
      fields: [['Charcoal · M', 'LN-GR-M'], ['Cream · S', 'LN-ML-S'], ['To pack', '2 distinct variants']],
      heading: 'From store catalogue to packing list',
      steps: [
        ['Give each variant its own SKU', 'Separate hoodies by colour and size in Excel or CSV. With three colours and four sizes, a full range has 12 combinations. Import the catalogue into Sales AITO.'],
        ['Match each line to the request', 'Keep the pairs “charcoal M” and “cream S” together. Check both SKUs in the order. A single entry for two hoodies leaves the packing team guessing which sizes go with which colours.'],
        ['Hand over specific items', 'Confirm the order once the variants match. In a Google Sheet with one row per item, the packer can compare each SKU with the garment label without reading through the Instagram thread.'],
      ],
      questions: [
        ['How do I know if this CRM fits my store?', 'Start with one product whose variants buyers often mix up. In a demo, trace two similar variants from the import file through to two distinct SKUs in a confirmed order.'],
        ['How should I choose a plan?', 'Count orders in your busiest month, people who need access and the size of your catalogue import. Compare all three figures against the limits on the pricing page.'],
      ],
    },
  },
];

export function findSolution(slug: string) {
  return solutions.find(solution => solution.slug === slug);
}
