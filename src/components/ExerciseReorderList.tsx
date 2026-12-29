/**
 * @file src/components/ExerciseReorderList.tsx
 * Touch- and pointer-friendly drag-to-reorder list for exercises in workouts and day templates.
 *
 * Links:
 * - Imports: src/utils/exerciseReorder.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Note: Uses pure geometry helpers from src/utils/exerciseReorder.ts (edge auto-scroll + target index math).
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  computeDragTargetIndex,
  computeEdgeScrollSpeed,
  moveItem,
  type ItemRect,
} from '../utils/exerciseReorder';

export interface ReorderItemRenderProps {
  index: number;
  total: number;
  isDragging: boolean;
  isAnyDragging: boolean;
  onDragHandlePointerDown: (e: React.PointerEvent<HTMLElement>) => void;
}

interface ExerciseReorderListProps<T> {
  items: T[];
  getKey: (item: T, index: number) => string;
  onCommitOrder: (nextItems: T[]) => void | Promise<void>;
  className?: string;
  renderItem: (item: T, props: ReorderItemRenderProps) => React.ReactNode;
}

interface ActiveDragState {
  key: string;
  initialKeys: string[];
  grabOffsetY: number;
  clientY: number;
  pointerId: number;
}

/** Reads an element's current live CSS translateY offset (including mid-transition FLIP transforms). */
function readCurrentTranslateY(el: HTMLElement): number {
  const transform = window.getComputedStyle(el).transform;
  if (!transform || transform === 'none') return 0;
  if (transform.startsWith('matrix3d(')) {
    const parts = transform.slice(9, -1).split(',');
    const ty = Number(parts[13]);
    return Number.isFinite(ty) ? ty : 0;
  }
  if (transform.startsWith('matrix(')) {
    const parts = transform.slice(7, -1).split(',');
    const ty = Number(parts[5]);
    return Number.isFinite(ty) ? ty : 0;
  }
  return 0;
}

/**
 * High-responsiveness, zero-jitter pointer-driven drag-to-reorder list.
 * - Keeps order purely in local state during drag and commits once on drop (zero mid-drag DB races).
 * - Uses directional hysteresis to prevent oscillation on variable-height cards.
 * - Smoothly auto-scrolls the viewport when dragging near top/bottom edges.
 * - Applies GPU-accelerated FLIP transforms so sibling cards glide cleanly into place.
 */
export function ExerciseReorderList<T>({
  items,
  getKey,
  onCommitOrder,
  className = 'space-y-4',
  renderItem,
}: ExerciseReorderListProps<T>) {
  const [localItems, setLocalItems] = useState<T[] | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const itemElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<ActiveDragState | null>(null);
  const localItemsRef = useRef<T[] | null>(null);
  const dragTranslateYRef = useRef<number>(0);
  const prevTopsRef = useRef<Map<string, number>>(new Map());
  const rafRef = useRef<number>(0);
  const settleTimerRef = useRef<number | null>(null);
  const pendingCommitKeysRef = useRef<string | null>(null);
  const onCommitOrderRef = useRef(onCommitOrder);
  onCommitOrderRef.current = onCommitOrder;
  const getKeyRef = useRef(getKey);
  getKeyRef.current = getKey;

  const displayedItems = localItems ?? items;
  const displayedItemsRef = useRef(displayedItems);
  displayedItemsRef.current = displayedItems;

  // Release optimistic localOrder once external props reflect the committed order (or change externally)
  const externalSignature = items.map((item, idx) => getKey(item, idx)).join('|');
  useEffect(() => {
    if (dragRef.current) return;
    if (pendingCommitKeysRef.current === null) {
      setLocalItems(null);
      localItemsRef.current = null;
      return;
    }
    if (externalSignature === pendingCommitKeysRef.current) {
      pendingCommitKeysRef.current = null;
      setLocalItems(null);
      localItemsRef.current = null;
      return;
    }
    // Safety release if external state diverges (e.g., user added/removed an item or switched sessions)
    const timer = window.setTimeout(() => {
      if (!dragRef.current) {
        pendingCommitKeysRef.current = null;
        setLocalItems(null);
        localItemsRef.current = null;
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [externalSignature]);

  const applyDragTransform = useCallback((key: string, y: number) => {
    dragTranslateYRef.current = y;
    const el = itemElsRef.current.get(key);
    if (el) {
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    }
  }, []);

  const snapshotSiblingTops = useCallback((excludeKey: string) => {
    const map = new Map<string, number>();
    for (const [k, el] of itemElsRef.current.entries()) {
      if (k === excludeKey) continue;
      map.set(k, el.getBoundingClientRect().top + window.scrollY);
    }
    prevTopsRef.current = map;
  }, []);

  // FLIP animate sibling cards + keep dragged card glued pixel-for-pixel under the pointer after a swap
  useLayoutEffect(() => {
    const drag = dragRef.current;
    if (!drag) return;

    const draggedEl = itemElsRef.current.get(drag.key);
    if (draggedEl) {
      const prevTrans = dragTranslateYRef.current;
      const rect = draggedEl.getBoundingClientRect();
      const baseDocTop = rect.top + window.scrollY - prevTrans;
      const pointerDocY = drag.clientY + window.scrollY;
      const nextTranslateY = pointerDocY - drag.grabOffsetY - baseDocTop;
      applyDragTransform(drag.key, nextTranslateY);
    }

    const prevTops = prevTopsRef.current;
    if (prevTops.size === 0) return;
    prevTopsRef.current = new Map();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const animatedEls: HTMLDivElement[] = [];
    for (const [k, el] of itemElsRef.current.entries()) {
      if (k === drag.key) continue;
      const oldTop = prevTops.get(k);
      if (oldTop === undefined) continue;
      const newTop = el.getBoundingClientRect().top + window.scrollY;
      const deltaY = oldTop - newTop;
      if (Math.abs(deltaY) < 1) continue;
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      animatedEls.push(el);
    }

    if (animatedEls.length > 0 && listRef.current) {
      // Single batched reflow to commit starting FLIP offsets
      void listRef.current.offsetHeight;
      for (const el of animatedEls) {
        el.style.transition = 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    }
  }, [localItems, applyDragTransform]);

  const evaluateDragPosition = useCallback(() => {
    const drag = dragRef.current;
    const currentList = localItemsRef.current;
    if (!drag || !currentList) return;

    const draggedEl = itemElsRef.current.get(drag.key);
    if (!draggedEl) return;

    const pointerDocY = drag.clientY + window.scrollY;
    const prevTrans = dragTranslateYRef.current;
    const draggedRect = draggedEl.getBoundingClientRect();
    const draggedBaseTop = draggedRect.top + window.scrollY - prevTrans;
    const nextTranslateY = pointerDocY - drag.grabOffsetY - draggedBaseTop;
    applyDragTransform(drag.key, nextTranslateY);

    // Measure current layout rects (stripped of active drag offset on dragged item)
    const keys = currentList.map((item, idx) => getKeyRef.current(item, idx));
    const activeIndex = keys.indexOf(drag.key);
    if (activeIndex < 0) return;

    const rects: ItemRect[] = keys.map((k, idx) => {
      const el = itemElsRef.current.get(k);
      if (!el) return { top: idx * 80, height: 80 };
      const r = el.getBoundingClientRect();
      const activeOffsetY = k === drag.key ? dragTranslateYRef.current : readCurrentTranslateY(el);
      const top = r.top + window.scrollY - activeOffsetY;
      return { top, height: r.height };
    });

    const targetIndex = computeDragTargetIndex(rects, activeIndex, pointerDocY, 0.08);
    if (targetIndex !== activeIndex) {
      snapshotSiblingTops(drag.key);
      const reordered = moveItem(currentList, activeIndex, targetIndex);
      localItemsRef.current = reordered;
      setLocalItems(reordered);
    }
  }, [applyDragTransform, snapshotSiblingTops]);

  const finishDrag = useCallback((cancel = false) => {
    if (rafRef.current !== 0) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }

    const drag = dragRef.current;
    const dropOffsetY = dragTranslateYRef.current;
    dragRef.current = null;
    dragTranslateYRef.current = 0;
    prevTopsRef.current = new Map();

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const droppedEl = drag && !cancel && !prefersReduced && Math.abs(dropOffsetY) > 1
      ? itemElsRef.current.get(drag.key) ?? null
      : null;

    // Clear inline styles cleanly on all sibling items, and smoothly glide the dropped card into its slot
    for (const [k, el] of itemElsRef.current.entries()) {
      if (droppedEl && drag && k === drag.key) {
        el.style.transition = 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      } else {
        el.style.transition = '';
        el.style.transform = '';
      }
    }

    if (droppedEl) {
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        if (!dragRef.current) {
          droppedEl.style.transition = '';
          droppedEl.style.transform = '';
        }
      }, 160);
    }

    document.body.style.userSelect = '';
    setDraggingKey(null);

    if (!drag) return;

    if (cancel) {
      pendingCommitKeysRef.current = null;
      localItemsRef.current = null;
      setLocalItems(null);
      return;
    }

    const finalList = localItemsRef.current;
    if (!finalList) return;

    const finalKeys = finalList.map((item, idx) => getKeyRef.current(item, idx));
    const changed =
      finalKeys.length === drag.initialKeys.length &&
      finalKeys.some((k, idx) => k !== drag.initialKeys[idx]);

    if (changed) {
      pendingCommitKeysRef.current = finalKeys.join('|');
      void onCommitOrderRef.current(finalList);
    } else {
      pendingCommitKeysRef.current = null;
      localItemsRef.current = null;
      setLocalItems(null);
    }
  }, []);

  // Global pointer listeners + smooth edge auto-scroll loop while dragging
  useEffect(() => {
    if (!draggingKey) return;

    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      drag.clientY = e.clientY;
      evaluateDragPosition();
    };

    const onPointerUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      finishDrag(false);
    };

    const onPointerCancel = () => {
      finishDrag(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishDrag(true);
      }
    };

    const tickAutoScroll = () => {
      const drag = dragRef.current;
      if (!drag) {
        rafRef.current = 0;
        return;
      }
      const speed = computeEdgeScrollSpeed(drag.clientY, window.innerHeight, 88, 18);
      if (speed !== 0) {
        const beforeY = window.scrollY;
        window.scrollBy(0, speed);
        if (window.scrollY !== beforeY) {
          evaluateDragPosition();
        }
      }
      rafRef.current = requestAnimationFrame(tickAutoScroll);
    };

    rafRef.current = requestAnimationFrame(tickAutoScroll);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafRef.current !== 0) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [draggingKey, evaluateDragPosition, finishDrag]);

  // Safety cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      document.body.style.userSelect = '';
    };
  }, []);

  const startDrag = useCallback(
    (key: string, e: React.PointerEvent<HTMLElement>) => {
      // Ignore right-click / non-primary mouse buttons
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const listNow = displayedItemsRef.current;
      if (listNow.length <= 1) return;

      const el = itemElsRef.current.get(key);
      if (!el) return;

      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or unsupported capture — window listeners still handle tracking
      }

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      el.style.transition = '';
      el.style.transform = '';

      const rect = el.getBoundingClientRect();
      const grabOffsetY = e.clientY - rect.top;
      const initialKeys = listNow.map((item, idx) => getKeyRef.current(item, idx));

      dragTranslateYRef.current = 0;
      prevTopsRef.current = new Map();
      localItemsRef.current = [...listNow];
      setLocalItems([...listNow]);

      dragRef.current = {
        key,
        initialKeys,
        grabOffsetY,
        clientY: e.clientY,
        pointerId: e.pointerId,
      };
      document.body.style.userSelect = 'none';
      setDraggingKey(key);
    },
    []
  );

  return (
    <div ref={listRef} className={className}>
      {displayedItems.map((item, index) => {
        const key = getKey(item, index);
        const isDragging = draggingKey === key;
        return (
          <div
            key={key}
            ref={(node) => {
              if (node) {
                itemElsRef.current.set(key, node);
              } else {
                itemElsRef.current.delete(key);
              }
            }}
            style={isDragging ? { zIndex: 30, position: 'relative' } : undefined}
            className={isDragging ? 'will-change-transform' : undefined}
          >
            {renderItem(item, {
              index,
              total: displayedItems.length,
              isDragging,
              isAnyDragging: draggingKey !== null,
              onDragHandlePointerDown: (e) => startDrag(key, e),
            })}
          </div>
        );
      })}
    </div>
  );
}
