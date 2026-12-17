"use client";

import type { ReactNode } from "react";
import { Birch } from "./Birch";
import type { Club, Page } from "./content";

export type BirchInput = {
  page: Page;
  club: Club;
  links: Record<Page, string>;
  images: Record<string, string>;
  booking?: ReactNode;
  shop?: ReactNode;
  openings?: ReactNode;
  notices?: ReactNode;
  inquiries?: Partial<Record<Page, ReactNode>>;
};

export function BirchAdapter(props: BirchInput) {
  return <Birch key={props.page} {...props} />;
}
