import * as React from "react"
import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

// Zoals de Combobox van shadcn/ui, maar je mag ook iets typen dat niet in de lijst staat.
const Autocomplete = AutocompletePrimitive.Root

function AutocompleteInput(props: AutocompletePrimitive.Input.Props) {
  return <AutocompletePrimitive.Input render={<Input />} {...props} />
}

function AutocompleteContent({ className, children, ...props }: AutocompletePrimitive.Popup.Props) {
  return (
    <AutocompletePrimitive.Portal>
      <AutocompletePrimitive.Positioner sideOffset={4} className="isolate z-50">
        <AutocompletePrimitive.Popup
          data-slot="autocomplete-content"
          className={cn(
            "max-h-(--available-height) w-(--anchor-width) overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg",
            className
          )}
          {...props}
        >
          {children}
        </AutocompletePrimitive.Popup>
      </AutocompletePrimitive.Positioner>
    </AutocompletePrimitive.Portal>
  )
}

const AutocompleteList = AutocompletePrimitive.List

function AutocompleteItem({ className, ...props }: AutocompletePrimitive.Item.Props) {
  return (
    <AutocompletePrimitive.Item
      data-slot="autocomplete-item"
      className={cn(
        "cursor-pointer touch-manipulation rounded-[5px] px-[11px] py-2.5 text-base outline-none select-none [overflow-wrap:anywhere] data-highlighted:bg-accent",
        className
      )}
      {...props}
    />
  )
}

export { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompleteList }
