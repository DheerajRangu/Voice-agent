// Speech-only spellings for Telugu voices. Keep the visible transcript intact.
const terms: Record<string, string> = {
  Ananya: "అనన్య",
  Arjun: "అర్జున్",
  Meera: "మీరా",
  "MOMO IT Technologies": "మోమో ఐ టీ టెక్నాలజీస్",
  "R-REX": "ఆర్ రెక్స్",
  AI: "ఏ ఐ",
  IT: "ఐ టీ",
  CRM: "సీ ఆర్ ఎమ్",
  OTP: "ఓ టీ పీ",
  website: "వెబ్‌సైట్",
  websites: "వెబ్‌సైట్లు",
  online: "ఆన్‌లైన్",
  offline: "ఆఫ్‌లైన్",
  order: "ఆర్డర్",
  orders: "ఆర్డర్స్",
  customer: "కస్టమర్",
  customers: "కస్టమర్స్",
  business: "బిజినెస్",
  delivery: "డెలివరీ",
  deliveries: "డెలివరీస్",
  payment: "పేమెంట్",
  payments: "పేమెంట్స్",
  WhatsApp: "వాట్సాప్",
  email: "ఈమెయిల్",
  phone: "ఫోన్",
  call: "కాల్",
  callback: "కాల్ బ్యాక్",
  demo: "డెమో",
  meeting: "మీటింగ్",
  schedule: "షెడ్యూల్",
  morning: "మార్నింగ్",
  evening: "ఈవెనింగ్",
  time: "టైమ్",
  pricing: "ప్రైసింగ్",
  price: "ప్రైస్",
  budget: "బడ్జెట్",
  team: "టీమ్",
  support: "సపోర్ట్",
  product: "ప్రొడక్ట్",
  products: "ప్రొడక్ట్స్",
  service: "సర్వీస్",
  services: "సర్వీసెస్",
  booking: "బుకింగ్",
  appointment: "అపాయింట్‌మెంట్",
  bakery: "బేకరీ",
  shop: "షాప్",
  app: "యాప్",
  software: "సాఫ్ట్‌వేర్",
  repu: "రేపు",
  meeku: "మీకు",
  meeru: "మీరు",
  ela: "ఎలా",
  cheppandi: "చెప్పండి",
  kavali: "కావాలి",
  undi: "ఉంది",
  enti: "ఏంటి",
  cheyyali: "చెయ్యాలి",
};
const folded = new Map(
  Object.entries(terms)
    .filter(([key]) => key !== key.toUpperCase())
    .map(([key, value]) => [key.toLowerCase(), value]),
);
export function teluguSpeech(text: string) {
  return text
    .replace(
      /https?:\/\/\S+|\S+@\S+|\bMOMO IT Technologies\b|\bR-REX\b|\b[A-Za-z]+\b/gi,
      (word) => {
        if (Object.hasOwn(terms, word)) return terms[word];
        return folded.get(word.toLowerCase()) ?? word;
      },
    )
    .replace(/ఏఐ/g, "ఏ ఐ");
}

export function teluguVoice<
  T extends { lang: string; name: string; localService: boolean },
>(voices: T[]) {
  const rank = (v: T) =>
    Number(/natural|neural|premium|enhanced/i.test(v.name)) * 4 +
    Number(v.lang.replace("_", "-").toLowerCase() === "te-in") * 2 +
    Number(/geeta/i.test(v.name));
  return voices
    .filter((v) => v.localService && /^te(?:[-_]|$)/i.test(v.lang))
    .sort((a, b) => rank(b) - rank(a))[0];
}
