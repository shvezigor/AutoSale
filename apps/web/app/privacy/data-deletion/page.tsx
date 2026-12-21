import Link from 'next/link';

import { PublicDocument } from '../../../src/marketing/components/public-document';

type Props = {
  searchParams: Promise<{ code?: string | string[] }>;
};

export default async function DataDeletionPage({ searchParams }: Props) {
  const { code } = await searchParams;
  // Only display references in the format issued by MetaDataDeletionReceipt.
  // A URL alone cannot attest to the outcome of a request.
  const receipt = typeof code === 'string' && /^[a-f0-9]{32}$/.test(code);

  return (
    <PublicDocument label="Meta · Sales AITO" title="Запит на видалення даних Instagram">
      {receipt ? (
        <p>Код підтвердження з посилання Meta: <strong>{code}</strong></p>
      ) : (
        <p>Щоб відкликати доступ, власник організації може від’єднати Instagram у налаштуваннях Sales AITO. Відкриття цієї сторінки не створює запиту.</p>
      )}
      <p>
        Після обробки запиту від Meta Sales AITO від’єднує Instagram і припиняє використовувати токен доступу.
        Цей запит не видаляє обліковий запис Sales AITO або бізнес-записи, створені користувачами сервісу.
      </p>
      <p>Щоб уточнити статус запиту, напишіть на <a href="mailto:shvezigor@gmail.com">shvezigor@gmail.com</a>.</p>
      <p><Link href="/privacy">Політика конфіденційності Sales AITO</Link></p>
    </PublicDocument>
  );
}
