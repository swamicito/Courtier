import type { Club, SiteContent } from "@/lib/types";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { ClubhouseNav } from "./ClubhouseNav";

function assetUrl(id: string | null | undefined) {
  return id ? `/api/files/${id}` : null;
}

export type ClubhouseProps = { club: Club; content: SiteContent; preview?: boolean };

export function ClubhouseShell({ club, content, children, preview = false }: ClubhouseProps & { children: React.ReactNode }) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const logo = assetUrl(content.brand.logoAssetId);
  return (
    <div className="clubhouse">
      {preview ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div> : <AnalyticsTracker slug={club.slug} />}
      <ClubhouseNav clubName={club.name} base={base} logo={logo} />
      <div style={{ flex: 1 }}>{children}</div>
      <footer className="ch-footer">
        <div className="ch-footer-inner">
          <div>
            <div className="ch-footer-name">{club.name}</div>
            <p>{club.address_line1}{club.city ? `, ${club.city}` : ""}<br />{club.phone}{club.contact_email ? ` · ${club.contact_email}` : ""}</p>
          </div>
          <p className="ch-powered">Powered by Courtier · demo content is fictional</p>
        </div>
      </footer>
    </div>
  );
}
