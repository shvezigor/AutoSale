'use client';

import { CellSignalFullIcon } from '@phosphor-icons/react/dist/ssr/CellSignalFull';
import { CheckCircleIcon } from '@phosphor-icons/react/dist/ssr/CheckCircle';
import { PauseIcon } from '@phosphor-icons/react/dist/ssr/Pause';
import { PlayIcon } from '@phosphor-icons/react/dist/ssr/Play';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../routing/locales';

const artworkCopy = {
  uk: { example: 'Приклад замовлення з Instagram', order: 'Замовлення №1482', review: 'На перевірці', pause: 'Зупинити анімацію', play: 'Відтворити анімацію' },
  en: { example: 'Example Instagram order', order: 'Order #1482', review: 'In review', pause: 'Pause animation', play: 'Play animation' },
} as const;

export function HeroArtwork({ locale }: { locale: Locale }) {
  const copy = artworkCopy[locale];
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    setReady(true);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { threshold: 0.15 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="marketing-hero__visual hero-art" data-ready={ready} data-playing={visible && !paused}>
      <Image className="hero-art__portrait" src="/images/sales-aito-owner.webp" fill priority unoptimized alt="" />
      <div className="hero-art__order" role="group" aria-label={copy.example}>
        <Image src="/images/sales-aito-tumbler.webp" width={76} height={76} unoptimized alt="" />
        <div>
          <strong>{copy.order}</strong>
          <span><CheckCircleIcon weight="fill" aria-hidden="true" />{copy.review}</span>
        </div>
        <CellSignalFullIcon className="hero-art__activity" weight="bold" aria-hidden="true" />
      </div>
      {ready && (
        <button type="button" className="icon-button hero-art__control" aria-label={paused ? copy.play : copy.pause}
          aria-pressed={paused} onClick={() => setPaused(value => !value)}>
          {paused ? <PlayIcon size={18} weight="fill" aria-hidden="true" /> : <PauseIcon size={18} weight="fill" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
