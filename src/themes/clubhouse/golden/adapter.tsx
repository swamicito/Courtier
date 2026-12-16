"use client";

// Client bridge between Courtier's server data layer and the golden Clubhouse
// theme, following the pack's EXAMPLE-ADAPTER contract. Serializable content,
// link and image dictionaries plus named slot elements arrive from the server.
import type { ReactNode } from "react";
import { Clubhouse, type Slots } from "./Clubhouse";
import type { ClubContent, Page } from "./content";

type Input = {
  page: Page;
  content: ClubContent;
  links: Record<string, string>;
  images: Record<string, string>;
  slots: Partial<Record<Slots, ReactNode>>;
  crest?: ReactNode;
};

export function GoldenClubhouse({ page, content, links, images, slots, crest }: Input) {
  return (
    <Clubhouse
      page={page}
      club={content}
      href={(key) => links[key] || links.home || "#"}
      asset={(file) => images[file] || ""}
      render={(key) => slots[key] ?? null}
      mark={crest}
    />
  );
}
