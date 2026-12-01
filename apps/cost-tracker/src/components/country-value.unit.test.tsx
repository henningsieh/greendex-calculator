import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { CountryValue } from "@/components/country-value";

describe("CountryValue", () => {
  it("renders the country flag with a place", () => {
    const { container } = render(<CountryValue code="DE" place="Berlin" />, {
      locale: "de",
    });
    expect(container.querySelector('[data-country="DE"] svg')).toBeVisible();
  });

  it("renders a country without a place", () => {
    const { container } = render(<CountryValue code="FR" />);
    expect(container.querySelector('[data-country="FR"] svg')).toBeVisible();
  });

  it("retains a place when the country is unsupported", () => {
    const { container } = render(
      <CountryValue code="XX" place="Somewhere" fallback={<output />} />,
    );
    expect(container.querySelector("span")).toBeVisible();
    expect(container.querySelector("output")).not.toBeInTheDocument();
  });

  it("uses the fallback only when neither value is available", () => {
    const { container } = render(
      <CountryValue code="" place="  " fallback={<output />} />,
    );
    expect(container.querySelector("output")).toBeInTheDocument();
  });
});
