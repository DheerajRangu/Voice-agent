import { create } from "zustand";
import { persist } from "zustand/middleware";
export const agents = ["Ananya", "Arjun", "Meera"],
  languages = ["English", "Telugu", "Hindi"],
  locales = ["en-IN", "te-IN", "hi-IN"];
export const accountMode = sessionStorage.account === "1";
export let company = "MOMO IT Technologies";
export function setCompany(value: string) {
  company = value;
}
export type Lead = {
  id?: number;
  opted_out?: boolean;
  qualification?: string;
  preferred_channel?: string;
  name: string;
  phone: string;
  consent: boolean;
};
export type Campaign = {
  id?: number;
  name: string;
  status: string;
  progress: number;
  count: number;
  agent: string;
  details?: Record<string, string>;
};
export type Doc = { name: string; size: number; type: string; date: string };
export type Source = {
  title: string;
  id: number;
  version: number;
  position: number;
};
export type Call = {
  sources?: Record<number, Source>;
  requirements?: string;
  mode?: string;
  agent: string;
  language: string;
  date: string;
  duration: number;
  lines: string[];
  result: string;
};
type Data = {
  agent: string;
  language: string;
  theme: string;
  compact: boolean;
  leads: Lead[];
  docs: Doc[];
  calls: Call[];
  campaigns: Campaign[];
};
export const useData = create<Data>()(
  persist<Data>(
    () => ({
      agent: agents[0],
      language: languages[0],
      theme: "Light",
      compact: false,
      leads: [],
      docs: [],
      calls: [],
      campaigns: [
        "Website enquiries",
        "Product demo follow-up",
        "AI consulting",
      ].map((name, i) => ({
        name,
        status: i === 2 ? "Paused" : "Active",
        progress: [78, 56, 34][i],
        count: [142, 98, 72][i],
        agent: agents[i],
      })),
    }),
    {
      name: "rrex-demo-v1",
      ...(accountMode
        ? {
            storage: {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            },
          }
        : {}),
    },
  ),
);
export const save = useData.setState;
window.addEventListener("storage", (e) => {
  if (!accountMode && e.key === "rrex-demo-v1")
    void useData.persist.rehydrate();
});
