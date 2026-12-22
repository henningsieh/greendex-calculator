import type { EUCountryCode } from "@greendex/config/eu-countries";
import { expect, type Locator } from "@playwright/test";

import shellMessages from "@/messages/en-GB/shell.json" with { type: "json" };

function countryName(code: EUCountryCode): string {
  return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
}

export async function selectCountry(control: Locator, code: EUCountryCode) {
  const page = control.page();
  await control.click();
  await page
    .getByRole("combobox", {
      name: shellMessages.shell.countrySelector.searchLabel,
      exact: true,
    })
    .fill(countryName(code));
  await page
    .getByRole("option", { name: countryName(code), exact: true })
    .click();
  await expect(control).toBeFocused();
}
