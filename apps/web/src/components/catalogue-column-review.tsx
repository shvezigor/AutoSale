import { useI18n } from '../i18n/i18n-provider';
import { singlePhotoHeader } from './catalogue-photo-header';

const core = ['name', 'sku', 'price', 'currency', 'stockQuantity', 'imageUrls'] as const;
const extra = ['description', 'category', 'brand', 'aliases', 'color', 'size', 'active', 'attributes'] as const;
type Field = typeof core[number] | typeof extra[number];
export type Column = { source: string; target: Field | 'ignore'; confidence?: number };
export type Sample = { source: string; kind: 'empty' | 'link' | 'text'; value?: string };

const key = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const title = (s: string) => s.replace(/^\[[a-z]+\]\s*/i, '').trim();
const aliases: Partial<Record<Field, RegExp>> = {
  name: /^(назва( товару| продукції)?|товар|найменування( товару)?|наименование|название( товара)?|product( name)?|name|title)$/,
  sku: /^(sku|артикул|код товару|код товара|product code)$/,
  price: /^(price|ціна|цена|вартість)$/,
  stockQuantity: /^(stock|quantity|qty|залишок|кількість|остаток)$/,
  currency: /^(currency|валюта)$/,
  description: /^(description|опис|описание)$/,
  category: /^(category|категорія|категория)$/,
  brand: /^(brand|бренд)$/,
  size: /^(size|розмір|размер)$/,
  color: /^(color|колір|цвет)$/,
};

export function suggestColumns(headers: string[], proposal?: Column[]): Column[] {
  const sources = headers.length ? headers : proposal?.map(c => c.source) ?? [];
  const guesses = sources.map(source => Object.entries(aliases).find(([, pattern]) => pattern.test(key(title(source))))?.[0] as Field | undefined);
  const photo = singlePhotoHeader(sources);
  return sources.map((source, index) => {
    const assigned = proposal?.find(c => key(c.source) === key(source));
    if (assigned) return { ...assigned, source };
    const guess = guesses[index];
    const target = guess && guesses.filter(g => g === guess).length === 1 ? guess : source === photo ? 'imageUrls' : 'ignore';
    return { source, target: proposal ? 'ignore' : target };
  });
}

export function looksLikeProse(columns: Column[]) {
  return !columns.length || (columns.every(c => c.target === 'ignore') && columns.some(({source}) =>
    title(source).length > 70 || /^(про (компанію|виробництво)|поточний текст|новий текст|about (us|company))/i.test(title(source))));
}

export function ColumnReview({ columns, samples, disabled, change, switchTab, manual, showManual }: {
  columns: Column[]; samples: Sample[]; disabled: boolean;
  manual: boolean; showManual: () => void;
  change: (updated: Column[]) => void; switchTab?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const byHeader = new Map(samples.map(s => [key(s.source), s]));
  const used = new Map(columns.filter(c => c.target !== 'ignore').map(c => [c.source, c.target]));
  const available = columns.filter(c => byHeader.get(key(c.source))?.kind !== 'empty' || c.target !== 'ignore');
  const labels = new Map<string, number>();
  for (const { source } of available) {
    const label = key(title(source));
    labels.set(label, (labels.get(label) ?? 0) + 1);
  }
  const options = available.map(({ source }, index) => {
    const sample = byHeader.get(key(source));
    const example = sample?.kind === 'link' ? t('review.link') : sample?.value;
    const label = title(source);
    const duplicate = !label || (labels.get(key(label)) ?? 0) > 1;
    const position = source.match(/^\[([a-z]+)\]/i)?.[1]?.toUpperCase() ?? String(index + 1);
    const name = duplicate ? t('review.column', { position }) + (label ? ' · ' + label : '') : label;
    return { source, name: name.length > 55 ? name.slice(0, 54) + '…' : name, example };
  });
  const suspicious = !manual && looksLikeProse(columns);
  function field(target: Field) {
    const selected = columns.find(c => c.target === target)?.source ?? '';
    const example = options.find(o => o.source === selected)?.example;
    const label = t(('catalogueImport.targets.' + target) as `catalogueImport.targets.${Field}`);
    return <label className="review-field" key={target}>
      <span>{label}{target === 'name' && <span aria-hidden="true"> *</span>}</span>
      <select required={target === 'name'} aria-label={label} disabled={disabled} value={selected}
        onChange={event => change(columns.map(column => {
          if (column.source === event.target.value) return { source: column.source, target };
          if (column.target === target) return { source: column.source, target: 'ignore' };
          return column;
        }))}>
        <option value="">{target === 'name' ? t('review.pick') : t('review.skip')}</option>
        {options.map(option => <option key={option.source} disabled={used.has(option.source) && used.get(option.source) !== target} value={option.source}>
          {option.name}{option.source !== selected && option.example ? ' — ' + option.example : ''}
        </option>)}
      </select>
      {example && <small>{t('review.example', { value: example })}</small>}
    </label>;
  }
  return <>
    {(suspicious || !options.length) && <div className="review-warning" role="status">
      <strong>{t('review.wrongSheet')}</strong>
      <p>{t('review.template')}</p>
      {options.length > 0 && <p>{t('review.found', { names: options.slice(0, 3).map(o => o.name).join(', ') })}</p>}
    </div>}
    {switchTab && <button type="button" className={suspicious ? "primary-button" : "secondary-button"} disabled={disabled} onClick={switchTab}>{t('review.switchTab')}</button>}
    {suspicious && options.length > 0 && <button type="button" className="secondary-button" onClick={showManual}>{t('review.manual')}</button>}
    {!suspicious && options.length > 0 && <>
      <div className="review-fields">{core.map(field)}</div>
      <details open={extra.some(target => columns.some(c => c.target === target))}>
        <summary>{t('review.more')}</summary>
        <div className="review-fields">{extra.map(field)}</div>
      </details>
    </>}
  </>;
}
