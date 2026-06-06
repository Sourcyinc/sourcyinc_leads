import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import FldbprImportFlow from "@/components/FldbprImportFlow";
import FldbprCategories from "@/components/FldbprCategories";
import FldbprImports from "@/components/FldbprImports";

export const dynamic = "force-dynamic";

export default async function FldbprPage() {
  const session = await getSession();
  if (session?.role !== "superadmin") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <Link href="/data-sources" className="text-sm text-brand-600 hover:underline">
          ← Data Sources
        </Link>
        <h1 className="text-2xl font-semibold mt-1">FLDBPR</h1>
        <p className="text-sm text-slate-500">
          Florida Dept. of Business & Professional Regulation. Upload the xlsx/csv
          file you received by email, pick the industry, preview, and import.
        </p>
      </div>
      <FldbprImportFlow />
      <FldbprCategories />
      <FldbprImports />
    </div>
  );
}
