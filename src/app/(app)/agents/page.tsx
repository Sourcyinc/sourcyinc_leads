import AgentsManager from "@/components/AgentsManager";

export const dynamic = "force-dynamic";

export default function AgentsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Call Agents</h1>
        <p className="text-sm text-slate-500">
          Configure AI calling agents that qualify leads from your audiences.
        </p>
      </div>
      <AgentsManager />
    </div>
  );
}
