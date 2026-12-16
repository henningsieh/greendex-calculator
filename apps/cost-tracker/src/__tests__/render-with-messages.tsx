import { NextIntlClientProvider } from "@greendex/i18n/client";
import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";

import type { LanguageCode } from "@/lib/i18n/types";
import german from "@/messages/de";
import messages from "@/messages/en-GB";
import slovenian from "@/messages/sl";

export function renderWithMessages(
  ui: ReactElement,
  options?: Omit<RenderOptions, "wrapper"> & {
    locale?: LanguageCode;
    messages?: Record<string, unknown>;
  },
) {
  const { locale = "en-GB", messages: fixture, ...renderOptions } = options ?? {};
  return render(ui, {
    ...renderOptions,
    wrapper: ({ children }) => (
      <NextIntlClientProvider
        locale={locale}
        messages={
          (fixture as typeof messages | undefined) ??
          (locale === "de" ? german : locale === "sl" ? slovenian : messages)
        }
      >
        {children}
      </NextIntlClientProvider>
    ),
  });
}
