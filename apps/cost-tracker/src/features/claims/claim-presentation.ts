import type { ParticipantTransportEmissionProfile } from "@greendex/config/transport-emission-profiles";

const transportLabelKeys = {
  boat: "transport.boat",
  bus: "transport.bus",
  car: "transport.car",
  electricCar: "transport.electricCar",
  plane: "transport.plane",
  train: "transport.train",
} as const satisfies Record<
  ParticipantTransportEmissionProfile,
  `transport.${ParticipantTransportEmissionProfile}`
>;

export function claimTransportLabelKey(profile: string) {
  return (
    transportLabelKeys[profile as ParticipantTransportEmissionProfile] ??
    "transport.train"
  );
}

export function enteredShareTotal(
  values: readonly string[],
  method: "percentage" | "amount",
) {
  const precision = method === "percentage" ? 6 : 2;
  const units = values.reduce((sum, value) => {
    if (!/^\d+(?:\.\d+)?$/.test(value)) return sum;
    const [whole, fraction = ""] = value.split(".");
    return (
      sum +
      BigInt(whole) * BigInt(10) ** BigInt(precision) +
      BigInt(fraction.slice(0, precision).padEnd(precision, "0"))
    );
  }, BigInt(0));
  const divisor = BigInt(10) ** BigInt(precision);
  return `${units / divisor}.${String(units % divisor).padStart(precision, "0")}`;
}
