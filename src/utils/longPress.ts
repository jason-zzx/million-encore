import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

export function useLongPress() {
  const stateRef = useRef({
    timerId: null as number | null,
    suppressTimerId: null as number | null,
    startX: 0,
    startY: 0,
    pointerId: -1,
    pointerType: 'mouse',
    suppressClick: false,
  });

  const cancelPending = () => {
    const st = stateRef.current;
    if (st.timerId !== null) {
      window.clearTimeout(st.timerId);
      st.timerId = null;
    }
  };

  useEffect(
    () => () => {
      cancelPending();
      if (stateRef.current.suppressTimerId !== null) {
        window.clearTimeout(stateRef.current.suppressTimerId);
      }
    },
    [],
  );

  const start = (e: PointerEvent, onLongPress: () => void) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const st = stateRef.current;
    cancelPending();
    if (st.suppressTimerId !== null) {
      window.clearTimeout(st.suppressTimerId);
      st.suppressTimerId = null;
    }
    st.suppressClick = false;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.pointerId = e.pointerId;
    st.pointerType = e.pointerType;

    st.timerId = window.setTimeout(() => {
      st.timerId = null;
      st.suppressClick = true;
      const scheduleReset = () => {
        window.removeEventListener('pointerup', scheduleReset, true);
        window.removeEventListener('pointercancel', scheduleReset, true);
        st.suppressTimerId = window.setTimeout(() => {
          st.suppressClick = false;
          st.suppressTimerId = null;
        }, 350);
      };
      window.addEventListener('pointerup', scheduleReset, true);
      window.addEventListener('pointercancel', scheduleReset, true);
      onLongPress();
    }, 450);
  };

  const onPointerMove = (e: PointerEvent) => {
    const st = stateRef.current;
    if (
      st.timerId !== null &&
      e.pointerId === st.pointerId &&
      Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 10
    ) {
      cancelPending();
    }
  };

  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerId === stateRef.current.pointerId) cancelPending();
  };

  const onClickCapture = (e: MouseEvent) => {
    const st = stateRef.current;
    if (!st.suppressClick) return;
    e.stopPropagation();
    e.preventDefault();
    st.suppressClick = false;
    if (st.suppressTimerId !== null) {
      window.clearTimeout(st.suppressTimerId);
      st.suppressTimerId = null;
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    if (stateRef.current.pointerType !== 'mouse') e.preventDefault();
  };

  const bind = (onLongPress: () => void) => ({
    onPointerDownCapture: (e: PointerEvent) => start(e, onLongPress),
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onPointerLeave: onPointerEnd,
    onClickCapture,
    onContextMenu,
  });

  return { start, onPointerMove, onPointerEnd, onClickCapture, onContextMenu, bind };
}
