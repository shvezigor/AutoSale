'use client';

import { useState } from 'react';
import { initials } from './conversation-initials';

type Props = {
  name: string;
  src: string | null;
  alt: string;
  large?: boolean;
};

export function ConversationAvatar({ name, src, alt, large }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const className = large ? 'avatar large' : 'avatar';
  if (!src || failed === src) {
    return <span className={className} aria-hidden="true">{initials(name)}</span>;
  }
  return <img key={src} className={className} src={src} alt={alt}
    width={40} height={40} loading={large ? 'eager' : 'lazy'} decoding="async"
    onError={() => setFailed(src)}
    ref={image => {
      // A server-rendered image can fail before React attaches its error handler.
      if (image?.complete && !image.naturalWidth) setFailed(src);
    }} />;
}
