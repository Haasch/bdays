import { createRoot } from "react-dom/client"

import { Toaster } from "@/components/ui/sonner"
import { Dashboard } from "./dashboard"
import "./dashboard.css"

createRoot(document.getElementById("root")!).render(
  <>
    <Dashboard />
    <Toaster position="bottom-center" />
  </>
)
