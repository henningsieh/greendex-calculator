import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

describe("Command class composition", () => {
  it.each([
    ["command", "bg-popover"],
    ["command-input", "focus-visible:ring-2"],
    ["command-list", "overflow-y-auto"],
    ["command-item", "data-[selected=true]:bg-muted"],
  ])("preserves the default styling of %s alongside caller classes", (slot, baseClass) => {
    const markup = renderToStaticMarkup(
      <Command className="mt-2">
        <CommandInput className="mt-2" />
        <CommandList className="mt-2">
          <CommandItem className="mt-2" forceMount value="example">
            Example
          </CommandItem>
        </CommandList>
      </Command>,
    );
    const rendered = document.createElement("div");
    rendered.innerHTML = markup;

    expect(rendered.querySelector(`[data-slot="${slot}"]`)).toHaveClass(
      baseClass,
      "mt-2",
    );
  });
});
