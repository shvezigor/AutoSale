import Image from 'next/image';

export function BrandMark({ className, size }: { className: string; size: number }) {
  return <Image className={className} src="/icon.svg" width={size} height={size} alt="" aria-hidden="true" unoptimized />;
}
