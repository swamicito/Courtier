import { notFound } from "next/navigation";
import type { Club, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import {
  ClubhouseProgramsPage, ClubhouseMembershipPage, ClubhouseVisitPage,
  ClubhouseSchedulePage, ClubhouseJuniorsPage, ClubhouseMembersPage
} from "./ClubhousePages";
import { ClubhouseHomePage } from "./ClubhouseHome";
import { ClubhouseShopPage } from "./ClubhouseShop";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

export function renderClubhousePath({
  club, content, data, preview, segments, searchParams
}: {
  club: Club;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
  segments: string[];
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const path = segments.join("/");
  const shared = { club, content, data, preview };
  if (path === "") return <ClubhouseHomePage {...shared} />;
  if (path === "programs") {
    return (
      <ClubhouseProgramsPage
        {...shared}
        filters={{
          audience: typeof searchParams?.audience === "string" ? searchParams.audience : undefined,
          day: typeof searchParams?.day === "string" ? searchParams.day : undefined,
          level: typeof searchParams?.level === "string" ? searchParams.level : undefined,
          status: typeof searchParams?.status === "string" ? searchParams.status : undefined
        }}
      />
    );
  }
  if (path === "membership") return <ClubhouseMembershipPage {...shared} />;
  if (path === "visit") return <ClubhouseVisitPage {...shared} />;
  if (path === "schedule") return <ClubhouseSchedulePage {...shared} />;
  if (path === "tennis/juniors") return <ClubhouseJuniorsPage {...shared} />;
  if (path === "members") return <ClubhouseMembersPage club={club} content={content} preview={preview} />;
  if (path === "shop") return <ClubhouseShopPage {...shared} />;
  notFound();
}
