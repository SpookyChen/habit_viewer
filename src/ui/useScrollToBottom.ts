import { useLayoutEffect, type DependencyList, type RefObject } from 'react';

/** 內容變動後把捲動容器捲到最底（最新的日期在下方）。 */
export function useScrollToBottom(ref: RefObject<HTMLElement | null>, deps: DependencyList) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
