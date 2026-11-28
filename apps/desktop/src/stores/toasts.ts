import { create } from "zustand";

export type ToastKind = "success" | "error";

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

let nextId = 1;

export const useToasts = create<{ items: Toast[]; dismiss: (id: number) => void }>((set) => ({
  items: [],
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

export function notify(kind: ToastKind, message: string): void {
  const id = nextId++;
  useToasts.setState((s) => ({ items: [...s.items.slice(-3), { id, kind, message }] }));
  window.setTimeout(() => useToasts.getState().dismiss(id), 5000);
}
