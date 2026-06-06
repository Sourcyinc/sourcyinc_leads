import FiltersBar from "@/components/FiltersBar";
import LeadsTable from "@/components/LeadsTable";
import SourceTabs from "@/components/SourceTabs";
import SaveAudienceButton from "@/components/SaveAudienceButton";

export const dynamic = "force-dynamic";

const SUBTITLES: Record<string, string> = {
  all: "All lead sources combined — Florida companies, licensed professionals, and licensed businesses.",
  sunbiz: "Florida business registrations from Sunbiz.",
  dfs: "Florida licensed professionals from the Dept. of Financial Services (DFS).",
  fldbpr: "Florida licensed businesses from the Dept. of Business & Professional Regulation (FLDBPR).",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string }>;
}) {
  const { source = "all" } = await searchParams;
  const subtitle = SUBTITLES[source] ?? SUBTITLES.all;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Leads</h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        <SaveAudienceButton />
      </div>
      <SourceTabs />
      <FiltersBar />
      <LeadsTable />
    </div>
  );
}
