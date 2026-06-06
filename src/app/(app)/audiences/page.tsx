import AudiencesList from "@/components/AudiencesList";

export const dynamic = "force-dynamic";

export default function AudiencesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Audiences</h1>
        <p className="text-sm text-slate-500">
          Saved source + filter combinations. Apply one to jump back to the
          matching leads.
        </p>
      </div>
      <AudiencesList />
    </div>
  );
}
