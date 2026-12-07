'use client';
import { useRef } from 'react';

/**
 * Drag handle on the right edge of a table header cell (the <th> must be position: relative).
 * Drag to resize the column; double-click to return it to its natural width.
 */
export default function ColumnResizer({ label, onResize, onReset }) {
  const drag = useRef(null);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const th = e.currentTarget.closest('th');
    if (!th) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { startX: e.clientX, startWidth: th.getBoundingClientRect().width, width: null };
    document.body.classList.add('is-resizing-column');
  };

  const onPointerMove = (e) => {
    if (!drag.current) return;
    const width = drag.current.startWidth + (e.clientX - drag.current.startX);
    drag.current.width = width;
    onResize(width, { save: false });
  };

  const finish = (e) => {
    if (!drag.current) return;
    const { width } = drag.current;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    document.body.classList.remove('is-resizing-column');
    if (width != null) onResize(width, { save: true });
  };

  const onKeyDown = (e) => {
    const th = e.currentTarget.closest('th');
    if (!th) return;
    const step = e.shiftKey ? 50 : 10;
    if (e.key === 'ArrowRight') { e.preventDefault(); onResize(th.getBoundingClientRect().width + step, { save: true }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); onResize(th.getBoundingClientRect().width - step, { save: true }); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onReset(); }
  };

  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column. Drag, or use the arrow keys; double-click or Enter to reset.`}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      className="column-resizer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onDoubleClick={(e) => { e.stopPropagation(); onReset(); }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
    />
  );
}
