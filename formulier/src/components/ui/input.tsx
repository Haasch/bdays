import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "block h-12 w-full min-w-0 rounded-md border border-input bg-card px-[15px] text-base text-foreground selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground placeholder:opacity-100 disabled:opacity-50",
        "focus:outline-2 focus:-outline-offset-2 focus:outline-ring aria-invalid:outline-2 aria-invalid:-outline-offset-2 aria-invalid:outline-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
