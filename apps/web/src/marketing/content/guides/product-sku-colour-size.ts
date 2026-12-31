import type { Article } from '../articles';

export const sku: Article = {
  slug: 'product-sku-colour-size',
  topic: 'orders',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Як створити артикули товарів за кольором і розміром',
    seoTitle: 'Артикули товарів за кольором і розміром',
    description: 'Приклад системи SKU для магазину одягу. Як розрізнити варіанти однієї моделі, знайти дублікати в каталозі й зберегти історію продажів.',
    sections: [
      {
        title: 'Дайте окремий код кожному варіанту',
        solution: 'crm-online-store',
        paragraphs: [
          'Артикул, або SKU, допомагає відрізнити одну товарну позицію від іншої. Просте правило для магазину одягу — якщо дві речі можна продати або поповнити незалежно, їм потрібні різні коди. П’ять однакових худі розміру M матимуть один артикул і кількість п’ять.',
          'У моделі H12 є два кольори й три розміри. Якщо виробник шиє всі комбінації, у каталозі потрібно шість позицій. Якщо молочного XL немає в асортименті, створюйте лише п’ять. Наявний варіант із нульовим залишком залишайте в каталозі.',
        ],
      },
      {
        title: 'Складіть короткий словник',
        paragraphs: [
          'Домовтеся про порядок частин коду. Наприклад, спочатку модель, потім колір, далі розмір. Призначте чорному кольору BLK, молочному — CRM. Збережіть словник в одному місці, щоб колеги не заводили одночасно BLACK, BK і BLK.',
        ],
        example: 'H12-BLK-M — чорне худі M. H12-CRM-M — молочне M. H12-CRM-L — молочне L. Вартість і сезон зберігайте в окремих полях, щоб зміна ціни не вимагала нового коду.',
      },
      {
        title: 'Перевірте файл до імпорту',
        paragraphs: [
          'Залиште окремі колонки для артикулу, назви, кольору, розміру й кількості. Відформатуйте код як текст, особливо якщо він починається з нулів. Приберіть зайві пробіли та приведіть літери до одного регістру. Відсортуйте за артикулом і перевірте повтори.',
          'Потім відсортуйте за моделлю, кольором і розміром. Так можна знайти зворотну помилку — два різні коди, що позначають одну річ.',
        ],
      },
      {
        title: 'Що робити зі старими кодами',
        paragraphs: [
          'Якщо під старим кодом уже були продажі, збережіть таблицю відповідностей зі старого коду на новий. Не використовуйте звільнений артикул для іншої моделі. Попросіть колегу знайти товар за номером давнього замовлення й порівняйте результат із фотографією. Це перевірка на випадок повернення чи обміну.',
        ],
      },
    ],
    next: { path: '/platform', label: 'Як каталог пов’язаний із замовленнями в Sales AITO' },
  },
  en: {
    title: 'How to create SKUs for products with colours and sizes',
    seoTitle: 'Product SKUs for colours and sizes',
    description: 'Build a SKU system for a clothing shop. Distinguish variants, find duplicate items before import and preserve old product references for returns.',
    sections: [
      {
        title: 'Give each variant its own code',
        solution: 'crm-online-store',
        paragraphs: [
          'A stock keeping unit, or SKU, identifies a distinct product in your inventory. For clothing, ask whether two items can sell out or be replenished independently. If they can, assign different codes. Five identical medium hoodies share one SKU with a quantity of five.',
          'Style H12 comes in two colours and three sizes. If the supplier makes every combination, you need six records. If cream XL has never been part of the range, create five. Keep a variant you normally sell even when its current stock is zero.',
        ],
      },
      {
        title: 'Write a short code dictionary',
        paragraphs: [
          'Agree on a sequence such as style, colour and size. Assign BLK to black and CRM to cream. Keep a shared list so one colleague uses the same abbreviation as another instead of mixing BLACK, BK and BLK.',
        ],
        example: 'H12-BLK-M is a black medium hoodie. H12-CRM-M is cream in medium. H12-CRM-L is cream in large. Store price and season separately so a price change leaves the SKU intact.',
      },
      {
        title: 'Check your import file twice',
        paragraphs: [
          'Keep SKU, product name, colour, size and quantity in separate columns. Format codes as text, particularly when they start with zeros. Remove extra spaces and standardise case. Sort by SKU and examine repeated codes.',
          'Then sort by style, colour and size. This catches the reverse problem, where two different codes represent the same physical product.',
        ],
      },
      {
        title: 'Preserve old references',
        paragraphs: [
          'If orders already exist under an old SKU, keep a cross-reference sheet that maps it to the new one. Avoid recycling an old code for a different style. Ask a colleague to find the item from an older order number and compare the result with its photo. That is the lookup a rep will need for a return or exchange.',
        ],
      },
    ],
    next: { path: '/platform', label: 'Explore catalogue matching in Sales AITO' },
  },
};
