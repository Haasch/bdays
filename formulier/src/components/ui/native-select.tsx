import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <div data-slot="native-select-wrapper" className="relative min-w-0">
      <select
        data-slot="native-select"
        className={cn(
          "block h-12 w-full min-w-0 appearance-none rounded-md border border-input bg-card pr-7 pl-3.5 text-base text-foreground has-[option[value='']:checked]:text-muted-foreground disabled:opacity-50",
          "focus:outline-2 focus:-outline-offset-2 focus:outline-ring aria-invalid:outline-2 aria-invalid:-outline-offset-2 aria-invalid:outline-destructive",
          className
        )}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden
        data-slot="native-select-icon"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

function NativeSelectOption(props: React.ComponentProps<"option">) {
  return <option data-slot="native-select-option" {...props} />
}

export { NativeSelect, NativeSelectOption }
