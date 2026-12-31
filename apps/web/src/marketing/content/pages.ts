import type { Locale } from '../routing/locales';

export type ContentPage = {
  title: string;
  description: string;
  sections: Array<{ title: string; body: string; items?: Array<{ title: string; body: string }> }>;
};

export const contentPages: Record<'platform' | 'ai' | 'solutions' | 'about', Record<Locale, ContentPage>> = {
  platform: {
    uk: {
      title: 'Одна платформа для продажів із діалогів',
      description: 'Sales AITO збирає повідомлення, товари, замовлення та контроль менеджера в єдиний робочий процес.',
      sections: [
        { title: 'Від розмови до структурованого замовлення', body: 'AI знаходить у повідомленнях товар, кількість, контакти й дані доставки. Менеджер бачить не хаотичний чат, а готову структуру для перевірки.', items: [
          { title: 'Єдина черга діалогів', body: 'Звернення не губляться між особистими повідомленнями та ручними нотатками.' },
          { title: 'Каталог у контексті', body: 'Система зіставляє запит покупця з вашими товарами та варіантами.' },
          { title: 'Контроль винятків', body: 'Невпевнені розпізнавання залишаються менеджеру, а рутинні кроки автоматизуються.' },
          { title: 'Готові дані', body: 'Підтверджене замовлення переходить у Google Sheets без повторного введення.' },
        ] },
        { title: 'Перевірка перед експортом', body: 'Звірте товар, кількість і дані доставки з повідомленнями покупця. Виберіть, як бачити підтверджені замовлення в Google Таблицях — одним рядком на замовлення або окремо за кожною позицією.' },
      ],
    },
    en: {
      title: 'One platform for sales that start in conversations',
      description: 'Sales AITO brings messages, products, orders and manager control into one workflow.',
      sections: [
        { title: 'From conversation to structured order', body: 'AI finds the product, quantity, contacts and delivery details in a message. The manager reviews a clear order instead of deciphering a chat.', items: [
          { title: 'One conversation queue', body: 'Enquiries no longer disappear between direct messages and manual notes.' },
          { title: 'Catalogue context', body: 'The system matches buyer intent to your products and variants.' },
          { title: 'Exception control', body: 'Uncertain recognition stays with a manager while routine steps are automated.' },
          { title: 'Ready data', body: 'A confirmed order moves to Google Sheets without duplicate entry.' },
        ] },
        { title: 'Review before export', body: 'Check items, quantities and delivery details against the conversation. Export confirmed orders to Google Sheets with one row per order or a row for each item.' },
      ],
    },
  },
  ai: {
    uk: {
      title: 'AI для продажів в Instagram Direct',
      description: 'AI-оператор Sales AITO знаходить товари, кількість і дані доставки в повідомленнях Instagram. Менеджер перевіряє замовлення перед експортом у Google Таблиці.',
      sections: [
        { title: 'Як AI розпізнає замовлення', body: 'Покупець пише «Беру дві чорні футболки M, відправте в Луцьк». У повідомленні є товар, кількість, колір, розмір і місто. Щоб оформити доставку, менеджеру ще потрібно уточнити дані одержувача та відділення.', items: [
          { title: 'Розуміння повідомлень', body: 'AI дістає ключові дані з природного тексту, а не вимагає від покупця заповнювати форму.' },
          { title: 'Перевірка каталогу', body: 'Система зіставляє товар із каталогом магазину. Якщо чорних моделей кілька, менеджер уточнює артикул.' },
          { title: 'Створення замовлення', body: 'Менеджер звіряє кількість і ціну кожної позиції з діалогом та виправляє неточності перед підтвердженням.' },
          { title: 'Облік у Google Таблицях', body: 'Підтверджене замовлення можна експортувати одним рядком або окремими рядками для кожної позиції.' },
        ] },
      ],
    },
    en: {
      title: 'AI for sales in Instagram DMs',
      description: 'Sales AITO extracts products, quantities and delivery details from Instagram messages. Managers review each order before exporting it to Google Sheets.',
      sections: [
        { title: 'How AI recognises an order', body: 'A shopper writes “Two black shirts in M, please. Ship to Lutsk.” You have the product, quantity, colour, size and city. A manager still needs to ask for the recipient and pickup branch.', items: [
          { title: 'Message understanding', body: 'AI extracts key details from natural language without forcing a buyer through a form.' },
          { title: 'Catalogue validation', body: 'Sales AITO matches the request to your catalogue. If several styles come in black, a manager checks which SKU the shopper wants.' },
          { title: 'Order creation', body: 'A manager checks each quantity and price against the conversation and corrects any mistakes before approval.' },
          { title: 'Google Sheets export', body: 'Send confirmed orders to a connected sheet with one row per order or a separate row for each item.' },
        ] },
      ],
    },
  },
  solutions: {
    uk: {
      title: 'Для команд, у яких продажі починаються в повідомленнях',
      description: 'Sales AITO допомагає власникам і менеджерам social commerce обробляти більше замовлень без пропорційного зростання рутини.',
      sections: [
        { title: 'Коли Sales AITO дає найбільшу цінність', body: 'Платформа створена для бізнесів, де щодня надходить від десяти замовлень і одна людина вже не може надійно тримати весь контекст.', items: [
          { title: 'Instagram-магазини', body: 'Діалоги, каталог і підтвердження замовлень в одному потоці.' },
          { title: 'Команди продажів', body: 'Менше ручного копіювання й зрозумілий стан кожного звернення.' },
          { title: 'Бренди, що ростуть', body: 'Експорт підтверджених замовлень у Google Таблиці для обліку продажів.' },
          { title: 'Операції з каталогом', body: 'Перевірка товарів і варіантів до створення замовлення.' },
        ] },
      ],
    },
    en: {
      title: 'For teams where sales begin in messages',
      description: 'Sales AITO helps social commerce owners and managers handle more orders without adding the same amount of repetitive work.',
      sections: [
        { title: 'Where Sales AITO creates the most value', body: 'The platform is designed for businesses receiving ten or more daily orders where one person can no longer hold all the context reliably.', items: [
          { title: 'Instagram stores', body: 'Conversations, catalogue and order approval in one flow.' },
          { title: 'Sales teams', body: 'Less manual copying and a clear state for every enquiry.' },
          { title: 'Growing brands', body: 'Export confirmed orders to Google Sheets to track sales.' },
          { title: 'Catalogue operations', body: 'Product and variant validation before an order is created.' },
        ] },
      ],
    },
  },
  about: {
    uk: {
      title: 'Про Sales AITO та роботу з Instagram-магазинами',
      description: 'Ми починаємо з реальної проблеми українського social commerce: замовлення є, але їх обробка досі залежить від ручної роботи.',
      sections: [
        { title: 'Наш принцип', body: 'AI знаходить дані замовлення в діалозі. Менеджер перевіряє деталі перед підтвердженням.' },
        { title: 'Для українських магазинів', body: 'У Sales AITO можна працювати українською або англійською. Ціни на тарифи вказані у гривнях.' },
      ],
    },
    en: {
      title: 'About Sales AITO and the shops we serve',
      description: 'We start with a practical Ukrainian social commerce problem: orders exist, but processing still depends on repetitive manual work.',
      sections: [
        { title: 'Our principle', body: 'AI extracts order details from conversations. A manager checks those details before confirming the order.' },
        { title: 'Built for Ukrainian shops', body: 'Sales AITO is available in Ukrainian and English. Plan prices are listed in Ukrainian hryvnias.' },
      ],
    },
  },
};
