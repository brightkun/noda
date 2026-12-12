"use client";

import { useEffect, useState } from "react";

// Текущее время, которое обновляется раз в intervalMs. Date.now() прямо в рендере
// нельзя: компонент перерисуется не по часам, а когда придётся, и число застынет
export const useNow = (intervalMs: number): number => {
  const [now, setNow] = useState(() => Date.now());

  // Часы — внешний источник, поэтому подписка через useEffect
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
};
