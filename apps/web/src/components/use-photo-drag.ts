import { useEffect, useRef, type PointerEvent } from 'react';

type Drag = {
  pointerId: number;
  preview: (y: number) => void;
  drop: (y: number) => void;
  cancel: () => void;
};

export function usePhotoDrag(move: (from: number, to: number) => void) {
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const cancel = () => drag.current?.cancel();
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !drag.current) return;
      event.preventDefault();
      cancel();
    }
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, []);

  function start(event: PointerEvent<HTMLElement>, from: number) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const handle = event.currentTarget;
    const list = handle.closest('ol');
    const body = handle.closest<HTMLElement>('.record-editor-body');
    if (!list || !body) return;
    const rows = Array.from(list.querySelectorAll('li'));
    const row = rows[from];
    if (!row || rows.length < 2) return;
    const step = rows[1]!.offsetTop - rows[0]!.offsetTop;
    if (step <= 0) return;
    const startY = event.clientY;
    const offset = startY - row.getBoundingClientRect().top;
    let frame = 0;
    let started = false;
    handle.setPointerCapture(event.pointerId);

    const cancel = () => {
      drag.current = null;
      cancelAnimationFrame(frame);
      row.classList.remove('is-dragging');
      for (const item of rows) item.style.removeProperty('transform');
    };

    // Only transform the preview. Keep the captured handle mounted until release.
    const position = (y: number) => Math.max(0, Math.min((rows.length - 1) * step,
      y - list.getBoundingClientRect().top - offset));
    const preview = (y: number) => {
      if (!started && Math.abs(y - startY) < 5) return;
      started = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = body.getBoundingClientRect();
        const top = position(y);
        const to = Math.round(top / step);
        row.classList.add('is-dragging');
        rows.forEach((item, i) => {
          const shift = i === from ? top - from * step :
            i > from && i <= to ? -step : i < from && i >= to ? step : 0;
          item.style.transform = 'translateY(' + shift + 'px)';
        });
        // Continue scrolling near an edge, stopping at the ends of the photo list.
        const speed = Math.min(16, Math.max(0, y - bounds.bottom + 44)) -
          Math.min(16, Math.max(0, bounds.top + 44 - y));
        if ((speed > 0 && to < rows.length - 1) || (speed < 0 && to > 0)) {
          const previous = body.scrollTop;
          body.scrollTop += speed;
          if (body.scrollTop !== previous) preview(y);
        }
      });
    };
    const drop = (y: number) => {
      const to = Math.round(position(y) / step);
      cancel();
      if (started) move(from, to);
    };
    drag.current = { pointerId: event.pointerId, preview, drop, cancel };
  }

  function active(event: PointerEvent<HTMLElement>) {
    return drag.current?.pointerId === event.pointerId ? drag.current : null;
  }

  return (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => start(event, index),
    onPointerMove: (event: PointerEvent<HTMLElement>) => active(event)?.preview(event.clientY),
    onPointerUp: (event: PointerEvent<HTMLElement>) => active(event)?.drop(event.clientY),
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => active(event)?.cancel(),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => active(event)?.cancel(),
  });
}
