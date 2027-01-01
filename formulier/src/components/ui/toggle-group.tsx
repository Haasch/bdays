import * as React from "react"
import { cn } from "@/lib/utils"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn("flex w-fit items-center rounded-md", className)}
      {...props}
    />
  )
}

function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "inline-flex h-11 min-w-12 shrink-0 items-center justify-center border border-l-0 px-3 text-sm font-medium whitespace-nowrap text-muted-foreground touch-manipulation first:rounded-l-md first:border-l last:rounded-r-md hover:text-heading focus-visible:z-10 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=on]:bg-violet data-[state=on]:text-violet-text",
        className
      )}
      {...props}
    />
  )
}

export { ToggleGroup, ToggleGroupItem }
