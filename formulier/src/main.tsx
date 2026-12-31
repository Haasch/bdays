import { createRoot } from "react-dom/client"

import { Toaster } from "@/components/ui/sonner"
import { startFeest } from "@/feest"
import { Formulier } from "@/formulier"
import "./index.css"

startFeest()
createRoot(document.getElementById("root")!).render(
  <>
    <Formulier />
    <Toaster position="bottom-center" duration={8000} />
  </>
)
