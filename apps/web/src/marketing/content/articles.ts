import type { Locale } from '../routing/locales';
import type { SolutionSlug } from './solutions';
import { chooseCrm } from './guides/choose-instagram-crm';
import { sheetOrCrm } from './guides/crm-vs-google-sheets';
import { handover } from './guides/instagram-inbox-shift-handover';
import { testAi } from './guides/ai-sales-assistant-test';
import { aiTime } from './guides/measure-ai-sales-time-saved';
import { conversion } from './guides/instagram-direct-sales-conversion';
import { followUp } from './guides/instagram-dm-sales-follow-up';
import { sku } from './guides/product-sku-colour-size';
import { stock } from './guides/inventory-reorder-point';
import { duplicates } from './guides/prevent-duplicate-orders';
import { migration } from './guides/online-store-excel-to-crm';
import { orderStages } from './guides/online-store-order-statuses';
import { planChoice } from './guides/online-store-crm-cost';
import { splitDelivery } from './guides/one-order-two-parcels';
import { basket } from './guides/online-store-average-order-value';
import { story } from './guides/instagram-stories-orders';
import { firstReply } from './guides/instagram-first-response-time';
import { preorders } from './guides/instagram-preorders';
import { repeatOrder } from './guides/instagram-repeat-orders';
import { pipeline } from './guides/instagram-crm-sales-funnel';

export const topics = [
  { id: 'store-crm', uk: 'CRM для інтернет-магазинів', en: 'CRM for online stores' },
  { id: 'instagram-crm', uk: 'CRM для Instagram', en: 'CRM for Instagram' },
  { id: 'crm', uk: 'CRM і команда', en: 'CRM and teamwork' },
  { id: 'ai', uk: 'AI для продажів', en: 'AI for sales' },
  { id: 'direct', uk: 'Продажі в Direct', en: 'Selling in DMs' },
  { id: 'orders', uk: 'Товари й замовлення', en: 'Products and orders' },
] as const;

type Section = {
  title: string;
  paragraphs: string[];
  example?: string;
  solution?: SolutionSlug;
  download?: { href: string; label: string };
};

type Guide = {
  title: string;
  seoTitle: string;
  description: string;
  sections: Section[];
  next: { path: string; label: string };
};

export type Article = { topic: typeof topics[number]['id']; slug: string; published: string; updated: string } & Record<Locale, Guide>;

export type EnglishGuide = Pick<Article, 'topic' | 'published' | 'updated'> & Guide;

export const blogCopy = {
  uk: {
    name: 'Блог',
    home: 'Головна',
    breadcrumb: 'Шлях до статті',
    title: 'CRM для магазину та Instagram',
    seoTitle: 'CRM для магазинів і продажі в Instagram',
    description: 'Як вести замовлення інтернет-магазину в CRM та продавати в Instagram. Приклади діалогів у Direct, розрахунки для магазину й шаблон Google Таблиць.',
    related: 'Читайте також',
    updated: 'Оновлено',
    published: 'Опубліковано',
  },
  en: {
    name: 'Blog',
    home: 'Home',
    breadcrumb: 'Breadcrumb',
    title: 'Online stores and Instagram sales',
    seoTitle: 'CRM guides for online stores and Instagram',
    description: 'Manage online store orders in a CRM and sell on Instagram. Explore sample DM conversations, sales calculations and a Google Sheets template.',
    related: 'Related guides',
    updated: 'Updated',
    published: 'Published',
  },
};

export const articles: Article[] = [
  migration,
  orderStages,
  planChoice,
  splitDelivery,
  basket,
  story,
  firstReply,
  preorders,
  repeatOrder,
  pipeline,
  chooseCrm,
  sheetOrCrm,
  handover,
  testAi,
  aiTime,
  conversion,
  followUp,
  sku,
  stock,
  duplicates,
  {
    slug: 'instagram-orders-google-sheets',
    topic: 'orders',
    published: '2026-12-31',
    updated: '2026-12-31',
    uk: {
      title: 'Як вести облік замовлень з Instagram у Google Таблицях',
      seoTitle: 'Облік замовлень у Google Таблицях — шаблон',
      description: 'Завантажте шаблон для Google Sheets і розберіть на прикладі, як записати два товари в одному замовленні та не подвоїти суму продажу.',
      sections: [
        {
          title: 'Що записувати в один рядок',
          solution: 'order-management',
          paragraphs: [
            'Якщо менеджер відкриває таблицю, щоб перевірити оплату чи знайти номер накладної, відведіть один рядок на замовлення. Якщо комплектувальник рахує, скільки чорних футболок розміру M треба зібрати за день, зручніше мати окремий рядок для кожного артикулу.',
            'Шаблон нижче побудований за другим принципом. Імпортуйте CSV у новий аркуш Google Таблиць, виберіть кому як роздільник і закріпіть перший рядок. Після перевірки видаліть два рядки з номером DEMO-101.',
          ],
          download: { href: '/uk/blog/orders.csv', label: 'Завантажити шаблон обліку замовлень (CSV)' },
        },
        {
          title: 'Одна покупка, дві позиції, три речі',
          paragraphs: [
            'Покупець замовив дві футболки по 450 грн і кепку за 300 грн. Футболки однакові, тому в першому рядку ставимо кількість 2 і суму позиції 900 грн. У другому записуємо кепку, кількість 1 і суму 300 грн. Номер замовлення в обох рядках однаковий.',
            'У колонці «Загальна сума» вкажіть 1 200 грн тільки в першому рядку. Якщо повторити суму навпроти кепки, звіт покаже 2 400 грн за одну покупку. Для звіту за артикулами підсумовуйте «Суму позиції». Для звіту за замовленнями використовуйте «Загальну суму».',
          ],
        },
        {
          title: 'Як перевірити підсумок за хвилину',
          paragraphs: [
            'Поки на аркуші лише приклад, введіть у вільні клітинки формули =SUM(F2:F3) і =SUM(G2:G3). Обидві мають дати 1200. Формула =SUM(D2:D3) має показати 3, хоча рядків лише два. Приберіть ці тестові формули перед роботою.',
            'Якщо на все замовлення діє знижка 100 грн, вартість товарів до знижки залишиться 1 200 грн, а покупець має сплатити 1 100 грн. Ведіть знижки й доставку окремо, щоб пояснити різницю. Під час сортування виділяйте весь діапазон разом із номерами замовлень.',
          ],
        },
        {
          title: 'Як налаштувати експорт із Sales AITO',
          paragraphs: [
            'Відкрийте «Налаштування» → «Дані» → «Експорт замовлень». Підключіть Google, виберіть файл і аркуш, перевірте рядок заголовків. Для цього шаблону виберіть «Один рядок на товар». Звірте номер замовлення, артикул, кількість і обидві суми з прикладом перед підтвердженням експорту.',
            'Якщо ви вже ведете облік по одному рядку на замовлення, почніть новий формат на окремому аркуші. Зміна формату не перебудовує попередні записи. Після першого підтвердженого замовлення звірте кількість позицій та суму з карткою в Sales AITO.',
          ],
        },
      ],
      next: { path: '/integrations', label: 'Інтеграції Sales AITO з Instagram і Google Sheets' },
    },
    en: {
      title: 'How to track Instagram orders in Google Sheets',
      seoTitle: 'Instagram order tracker for Google Sheets',
      description: 'Download a free CSV template and work through a two-item order. Track quantities, calculate line totals and avoid counting the same sale twice.',
      sections: [
        {
          title: 'Decide what each row represents',
          solution: 'order-management',
          paragraphs: [
            'If you open your sheet to look up payments or tracking numbers, one row per order keeps the list short. If you need to know how many black shirts in size M to pack today, give each distinct item its own row.',
            'The template uses one row per item. Import the CSV into a new Google Sheets tab, choose comma as the separator and freeze the header row. Remove the two DEMO-101 rows once you have tried the checks below.',
          ],
          download: { href: '/en/blog/orders.csv', label: 'Download the order tracker template (CSV)' },
        },
        {
          title: 'One sale, two lines, three pieces',
          paragraphs: [
            'A shopper orders two identical shirts at UAH 450 each and a cap at UAH 300. Enter a quantity of 2 and a line total of 900 for the shirts. On the second line, enter 1 and 300 for the cap. Both lines share the same order number.',
            'Enter 1,200 in the Order total column on the first line only. Repeating that figure beside the cap would turn one sale into 2,400 in your report. Sum Line total for sales by SKU and Order total for sales by order.',
          ],
        },
        {
          title: 'Check the numbers before your first sale',
          paragraphs: [
            'With just the sample rows in the sheet, type =SUM(F2:F3) and =SUM(G2:G3) into two empty cells. Both should return 1200. Try =SUM(D2:D3) for the piece count. It should return 3 even though there are only two rows. Clear the test formulas when you finish.',
            'An order-wide discount of UAH 100 would leave the original line totals at 1,200 while bringing the amount due to 1,100. Track discounts and shipping separately so you can explain any difference. When sorting, include the full range so each item stays with its order number.',
          ],
        },
        {
          title: 'Set up exports from Sales AITO',
          paragraphs: [
            'Open Settings → Data → Order export. Connect Google, choose the spreadsheet and tab, then check the header row. Select one row per item for this template. Review the example values for order number, SKU, quantity and both totals before confirming the export.',
            'If you already keep one row per order, start the new format on a separate tab. Switching formats leaves existing rows unchanged. Compare the first confirmed order in Sales AITO with the exported item count and total.',
          ],
        },
      ],
      next: { path: '/integrations', label: 'Explore the Instagram and Google Sheets integrations' },
    },
  },
  {
    slug: 'instagram-direct-sales-replies',
    topic: 'direct',
    published: '2026-12-31',
    updated: '2026-12-31',
    uk: {
      title: 'Скрипти продажів в Instagram Direct для інтернет-магазину',
      seoTitle: 'Скрипти продажів в Instagram Direct',
      description: 'П’ять прикладів відповідей на запити про ціну, розмір, наявність, зміну товару й доставку. Як перейти від першого питання до підтвердження.',
      sections: [
        {
          title: '«Ціна?» під фото з кількома товарами',
          paragraphs: [
            'На фото є сорочка і жилет. Якщо знаєте ціни обох речей, назвіть їх одразу. Покупцеві буде простіше вибрати, а вам не доведеться здогадуватися, яка річ його цікавить. Усі суми в прикладах умовні.',
          ],
          example: 'Сорочка коштує 950 грн, жилет — 1 200 грн. Разом виходить 2 150 грн. Підказати заміри сорочки чи жилета?',
        },
        {
          title: '«Зазвичай ношу M. Підійде?»',
          paragraphs: [
            'Позначення розміру в різних виробників відрізняються. Візьміть один вимір із картки конкретної моделі та поясніть, як його порівняти. Ширину виробу легко сплутати з обхватом тіла.',
          ],
          example: 'У розмірі M ширина цієї сорочки під рукавами — 54 см. Розкладіть свою улюблену сорочку на столі й виміряйте її від шва до шва під рукавами. Скільки сантиметрів у вас?',
        },
        {
          title: '«А молочна є?»',
          paragraphs: [
            'У каталозі є три схожі відтінки, а залишок потрібного розміру невідомий. Перепитайте про конкретний варіант. Запишіть, хто в команді перевірить залишок і повернеться в діалог.',
          ],
          example: 'Ви маєте на увазі світлу сорочку з другого фото, розмір M? Бачу її в каталозі, але ще маю звірити залишок на складі.',
        },
        {
          title: '«Тоді краще чорну»',
          paragraphs: [
            'Уточніть, чи покупець хоче заміну, чи ще одну річ. Якщо він обрав заміну, приберіть попередній артикул із замовлення й перевірте ціну нового варіанта.',
          ],
          example: 'Замінити молочну сорочку на чорну того ж розміру чи додати чорну другою?',
        },
        {
          title: '«Відправте на відділення № 5»',
          paragraphs: [
            'Звірте місто й перевізника, перш ніж обирати відділення. Після уточнення зберіть склад покупки, вартість, спосіб оплати й доставку в одному повідомленні. Так покупець зможе виправити конкретну деталь.',
          ],
          example: 'Перевірте, будь ласка, замовлення. Одна чорна сорочка M за 950 грн, оплата при отриманні. Нова пошта, Луцьк, відділення № 5. Доставку сплачуєте окремо. Усе правильно?',
        },
      ],
      next: { path: '/solutions', label: 'Як організувати роботу команди Instagram-магазину' },
    },
    en: {
      title: 'Five Instagram DM reply templates for online shops',
      seoTitle: 'Instagram DM reply templates for shops',
      description: 'Examples for price questions, sizing, stock checks, order changes and delivery. See what to ask before you confirm an Instagram sale.',
      sections: [
        {
          title: '“How much?” on a photo of two items',
          paragraphs: ['The photo shows a shirt and a vest. Give both prices if you know them. The shopper can pick the piece they want without another round of messages. All prices in these examples are illustrative.'],
          example: 'The shirt is UAH 950 and the vest is UAH 1,200. Together they come to UAH 2,150. Would you like measurements for the shirt or the vest?',
        },
        {
          title: '“I usually wear a medium. Will it fit?”',
          paragraphs: ['Sizing differs between brands. Use a measurement for this particular style and explain how to compare it with a garment the shopper already owns. Make it clear whether you mean the width of a shirt laid flat or a body measurement.'],
          example: 'In medium, this shirt measures 54 cm across the chest when laid flat. Could you lay a favourite shirt on a table and measure from seam to seam just below the sleeves? What width do you get?',
        },
        {
          title: '“Do you have it in cream?”',
          paragraphs: ['The catalogue lists three pale shades and you have no reliable stock count for this size. Confirm the exact variant first. Agree with your team on who will check stock and return to the conversation.'],
          example: 'Do you mean the light shirt in the second photo, in medium? I can see that colour in the catalogue. I still need to check how many we have left.',
        },
        {
          title: '“Actually, I’ll take the black one”',
          paragraphs: ['The shopper could be swapping colours or adding a second shirt. Ask before changing the quantity. For a replacement, remove the original SKU and check the price of the new one.'],
          example: 'Would you like the black shirt instead of the cream one in the same size, or would you like one of each?',
        },
        {
          title: '“Send it to branch 5”',
          paragraphs: ['Confirm the city and carrier before selecting a branch. Then put the item, price, payment method and delivery details in one message. The shopper can point to the exact detail that needs changing.'],
          example: 'Please check your order. One black shirt, size M, UAH 950, payable on collection. Pickup at Nova Poshta branch 5 in Lutsk. Shipping is charged separately. Does that look right?',
        },
      ],
      next: { path: '/solutions', label: 'See how Instagram shops manage team sales' },
    },
  },
  {
    slug: 'how-to-automate-instagram-orders',
    topic: 'ai',
    published: '2026-09-18',
    updated: '2026-12-31',
    uk: {
      title: 'Як автоматизувати замовлення з Instagram без втрати контролю',
      seoTitle: 'Замовлення з Instagram і перевірка з AI',
      description: 'Розберемо діалог з Instagram Direct, у якому покупець змінює замовлення. Що можна доручити AI, що перевіряє менеджер і коли передавати дані в Google Sheets.',
      sections: [
        {
          title: 'З якого діалогу почати',
          paragraphs: [
            'Почніть із замовлення, де покупець змінює рішення. На ньому одразу видно, чи зможе команда помітити помилку до відправлення. Ось вигаданий діалог для перевірки процесу.',
          ],
          example: '«Беру дві чорні футболки M». Через хвилину покупець додає «Одну замініть на білу L». Потім пише «Луцьк, відділення № 5».',
        },
        {
          title: 'Що має з’явитися в замовленні',
          solution: 'ai-sales-manager',
          paragraphs: [
            'Правильний підсумок — одна чорна M й одна біла L. Слово «замініть» змінює склад покупки, загальна кількість залишається дві. Якщо в чернетці три речі, перевірте останнє повідомлення про заміну та виправте кількість до підтвердження.',
            'У Sales AITO AI розпізнає дані із повідомлень для перевірки менеджером. Порівняйте обидві позиції з каталогом. Якщо там є дві білі моделі L, надішліть покупцю фото або назви для вибору. Збіг кольору й розміру ще не визначає модель.',
          ],
        },
        {
          title: 'Де зупинити автоматизацію',
          paragraphs: [
            'У прикладі бракує назви перевізника, даних одержувача й способу оплати. Номер відділення має сенс лише разом із містом і службою доставки. Запитайте тільки про те, чого бракує в попередніх повідомленнях.',
            'Звірте наявність і ціни обох артикулів. Напишіть покупцеві підсумок одним повідомленням. Якщо під час перевірки надійшла нова зміна, оновіть позиції й повторно узгодьте підсумок.',
          ],
        },
        {
          title: 'Як перевірити результат у таблиці',
          solution: 'instagram-automation',
          paragraphs: [
            'Після підтвердження менеджером перевірте експорт у підключеній Google Таблиці. У форматі «Один рядок на товар» мають з’явитися два рядки зі спільним номером замовлення й кількістю 1 у кожному. Якщо ви рахуєте продажі за рядками, одна покупка помилково стане двома.',
            'Для першої перевірки візьміть однакову кількість схожих замовлень до і після запуску. Запишіть час від останнього уточнення до підтвердження та кількість виправлень. Окремо позначайте помилки в артикулах і в доставці. Так буде видно, чи варто спершу впорядкувати каталог, чи змінити запитання менеджера.',
          ],
        },
      ],
      next: { path: '/features/ai-sales-operator', label: 'Як працює AI для продажів в Instagram' },
    },
    en: {
      title: 'How to automate Instagram orders without losing control',
      seoTitle: 'Automate Instagram orders with AI',
      description: 'Follow an Instagram DM order through a last-minute change. See what AI can extract, what a manager should check and when to export to Google Sheets.',
      sections: [
        {
          title: 'Start with a customer who changes their mind',
          paragraphs: ['Choose a conversation where the buyer changes an item. It will show whether your team can catch a mistake before packing. Try this fictional exchange.'],
          example: '“I’ll take two black shirts in M.” A minute later the buyer adds “Swap one for a white L, please.” Then comes “Lutsk, branch 5.”',
        },
        {
          title: 'What should the order contain?',
          solution: 'ai-sales-manager',
          paragraphs: [
            'You should have one black M and one white L. The word “swap” changes the mix and keeps the total at two. If the draft contains three items, check the last message about the change and correct the quantity before approval.',
            'In Sales AITO, AI extracts order details from messages for a manager to review. Compare both items with the catalogue. If two styles come in white L, send the buyer photos or product names to choose from. Colour and size alone cannot identify the style.',
          ],
        },
        {
          title: 'When should a manager step in?',
          paragraphs: [
            'The example is missing a carrier, recipient details and payment method. A branch number only makes sense with a city and carrier. Check earlier messages before asking the buyer for anything they may already have provided.',
            'Verify stock and prices for both SKUs. Send the shopper one summary. If another change arrives during review, update the items and confirm the new summary with the buyer.',
          ],
        },
        {
          title: 'Check what arrives in Google Sheets',
          solution: 'instagram-automation',
          paragraphs: [
            'After manager approval, open the connected spreadsheet. In one-row-per-item mode, look for two rows with the same order number and a quantity of 1 each. Counting rows as sales would double your order count.',
            'To evaluate the change, take equal samples of similar orders before and after automation. Record the time from the last clarification to approval and count corrections. Separate SKU errors from delivery errors. That tells you whether to improve catalogue entries or the questions your team asks first.',
          ],
        },
      ],
      next: { path: '/features/ai-sales-operator', label: 'How the AI operator works' },
    },
  },
];

export function findArticle(slug: string) {
  return articles.find(article => article.slug === slug);
}
