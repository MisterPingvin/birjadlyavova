import React from "react";
import ReactDOM from "react-dom/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { BootGate } from "./components/BootGate";
import { TitleBar } from "./components/TitleBar";
import { Toaster } from "./components/ui/Toaster";
import { notify } from "./stores/toasts";
import "./stores/theme";
import "./index.css";

const queryClient = new QueryClient({
  // Кожна невдала дія користувача показується сповіщенням.
  mutationCache: new MutationCache({
    onError: (error) => notify("error", error.message),
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 10000,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="flex h-screen flex-col">
        <TitleBar />
        <div className="flex min-h-0 flex-1">
          <BootGate>
            <App />
          </BootGate>
        </div>
      </div>
      <Toaster />
    </QueryClientProvider>
  </React.StrictMode>
);
