"use client";

import { useEffect, useState } from "react";

type Size = { width: number; height: number };

// Размер элемента нужен канвасу графа: он сам размер контейнера не знает.
// Callback ref, а не useRef: элемент может появиться позже первого рендера
// (например, блок связей сначала пуст), и наблюдатель должен подключиться к нему
export const useElementSize = <T extends HTMLElement>() => {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  useEffect(() => {
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref: setElement, size };
};
