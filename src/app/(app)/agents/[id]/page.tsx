import RunLauncher from "@/components/RunLauncher";

export const dynamic = "force-dynamic";

export default async function AgentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RunLauncher agentId={id} />;
}
