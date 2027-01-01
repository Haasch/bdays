import { createRoot } from "react-dom/client"

import { Toaster } from "@/components/ui/sonner"
import { startFeest } from "@/feest"
import { Formulier } from "@/formulier"
import "./index.css"

startFeest()
createRoot(document.getElementById("root")!).render(
  <>
    <Formulier />
    <Toaster
      position="bottom-center"
      duration={8000}
      toastOptions={{
        classNames: {
          toast: "py-1! pr-1! pl-4! text-base! shadow-none!",
          title: "font-normal!",
          actionButton: "h-11! bg-transparent! px-3! text-base! font-semibold! text-inherit! underline! underline-offset-[3px]!",
        },
      }}
      style={
        {
          fontFamily: "inherit",
          "--normal-bg": "var(--heading)",
          "--normal-text": "var(--background)",
          "--normal-border": "transparent",
          "--border-radius": "10px",
        } as React.CSSProperties
      }
    />
  </>
)
