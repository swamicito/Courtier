"use client";

// Client bridge for the Varsity theme, following the pack's Adapter contract.
import type { ReactNode } from "react";
import type { Club, Page, Slot, Program } from "./content";
import { Varsity } from "./Varsity";

export type VarsityInput = {
  page: Page;
  content: Club;
  links: Record<string, string>;
  assets: Record<string, string>;
  modules: Partial<Record<Exclude<Slot, "application">, ReactNode>>;
  applications: Partial<Record<Program, ReactNode>>;
};

export function VarsityAdapter({ page, content, links, assets, modules, applications }: VarsityInput) {
  return (
    <Varsity
      key={page}
      page={page}
      club={content}
      href={(key) => links[key] || "#"}
      asset={(key) => assets[key] || ""}
      render={(key, program) => (key === "application" ? applications[program ?? "juniors"] : modules[key]) ?? null}
    />
  );
}
