import { cn } from "@/shared/lib/utils";

// Строка списка в духе explorer из IDE: плотная, активная подсвечена фоном.
// Общая для разделов и списка заметок, чтобы они выглядели одинаково
export const sidebarRowClass = (isActive: boolean) =>
  cn(
    "flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    isActive
      ? "bg-sidebar-accent text-sidebar-accent-foreground"
      : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
  );
