import type { Article } from '../articles';

export const preorders: Article = {
  slug: 'instagram-preorders',
  topic: 'instagram-crm',
  published: '2026-12-31',
  updated: '2026-12-31',
  uk: {
    title: 'Передзамовлення в Instagram. Як не пообіцяти одну річ двом покупцям',
    seoTitle: 'Як вести передзамовлення в Instagram через CRM',
    description: 'Вісім виробів і десять запитів у Direct. Як відрізнити інтерес від передзамовлення, погодити термін і перевірити кількість за діалогами в CRM.',
    sections: [
      {
        title: 'Визначте, яка відповідь закріплює товар',
        paragraphs: [
          'Майстерня готує вісім керамічних чашок. Після анонсу в Instagram десятеро людей пишуть у Direct. Одні запитують ціну, інші готові купити дві. Кількість діалогів у CRM вже мало говорить про те, скільки чашок залишилося.',
          'Для цієї партії майстерня обрала таке правило. Спершу покупець погоджує колір, кількість, ціну й орієнтовну дату відправлення. Чашки відкладають, коли менеджер перевірив залишок і підтвердив замовлення в Direct.',
        ],
      },
      {
        title: 'Рахуйте одиниці окремо за кольорами',
        paragraphs: [
          'У партії п’ять білих і три зелені чашки. Двоє клієнтів взяли по дві білі, ще один — дві зелені. Переглянувши три підтвердження в діалогах, менеджер бачить, що залишилося по одній чашці кожного кольору.',
        ],
        example: '«Ви просили дві зелені. З цієї партії залишилася одна зелена й одна біла по 480 грн. Вам підійде така пара, чи повідомити, коли знатимемо дату наступної партії?»',
      },
      {
        title: 'Залиште одну людину відповідальною за останні одиниці',
        paragraphs: [
          'Поки покупець думає, інший просить білу чашку. Визначте, чи діє тимчасова домовленість про резерв і до котрої години. Повідомте умову обом менеджерам. Доручіть одній людині звірити останні відповіді в CRM і підтвердити залишок перед обіцянкою.',
          'Якщо покупець просить повідомити про наступну партію, запишіть бажаний колір і кількість окремо від поточного продажу.',
        ],
      },
      {
        title: 'Перевірте партію після випалу',
        paragraphs: [
          'Якщо одна чашка вийшла з дефектом, знову порахуйте придатні вироби за кольорами. Зіставте їх із підтвердженими домовленостями. Якщо товару бракує, зв’яжіться з покупцем, поясніть ситуацію та погодьте новий термін або заміну.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'Як вести діалоги покупців у CRM для Instagram' },
  },
  en: {
    title: 'Instagram preorders. How to avoid promising one item twice',
    seoTitle: 'Managing Instagram preorders with a CRM',
    description: 'Eight pieces and ten Instagram DMs. Separate interest from confirmed preorders, agree on timing and check the quantities promised in CRM conversations.',
    sections: [
      {
        title: 'Decide what secures an item',
        paragraphs: [
          'A pottery studio is making eight mugs. Ten people message the studio after an Instagram announcement. Some ask about price, others are ready to buy two. The number of CRM conversations says little about how many mugs are left.',
          'For this batch the studio agrees on colour, quantity, price and an estimated dispatch date. It sets aside the exact quantity once the buyer agrees and a rep confirms the allocation.',
        ],
      },
      {
        title: 'Count units by colour',
        paragraphs: [
          'The batch contains five white mugs and three green ones. Two customers take two white mugs each. Another takes two green mugs. Checking the three confirmations in the conversations leaves the rep with one white mug and one green mug.',
        ],
        example: '“You asked for two green mugs. We have one green and one white left at UAH 480 each. Would that pair work, or would you like an update when we know the next batch date?”',
      },
      {
        title: 'Put one person in charge of the last units',
        paragraphs: [
          'While that buyer considers the offer, someone else asks for a white mug. Establish whether a temporary hold applies and when it expires. Tell both reps. Have one person check the latest replies in the CRM and verify the balance before promising anything.',
          'If the first buyer requests an update about the next batch, record the preferred colour and quantity separately from this sale.',
        ],
      },
      {
        title: 'Check the batch after firing',
        paragraphs: [
          'If one mug comes out damaged, recount the usable pieces in each colour. Match them against confirmed commitments. If you are short, contact the affected customer, explain what happened and agree on a new date or a replacement.',
        ],
      },
    ],
    next: { path: '/crm-instagram', label: 'See how the Instagram CRM handles conversations' },
  },
};
