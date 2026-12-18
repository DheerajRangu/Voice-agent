import { z } from "zod";
import type { Lead } from "./store";
export function validate(rows: Record<string, string>[], leads: Lead[]) {
  const seen = new Set(leads.map((l) => l.phone)),
    valid: Lead[] = [];
  for (const r of rows) {
    const phone = (r.phone || "").replace(/[ ()-]/g, "").replace(/^\+91/, "");
    if (
      !r.name?.trim() ||
      !z
        .string()
        .regex(/^[6-9]\d{9}$/)
        .safeParse(phone).success ||
      seen.has(phone)
    )
      continue;
    seen.add(phone);
    valid.push({
      name: r.name.trim(),
      phone,
      consent:
        r.consent === "yes" &&
        !!r.source?.trim() &&
        Date.parse(r.timestamp) <= Date.now(),
    });
  }
  return valid;
}
