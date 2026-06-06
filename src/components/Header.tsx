"use client";

import { useRouter } from "next/navigation";

interface Props {
  userEmail: string;
  userName?: string;
}

export default function Header({ userEmail, userName }: Props) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
        <div className="font-semibold text-slate-900">Sourcy Leads</div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-600">{userName || userEmail}</span>
          <button
            onClick={handleLogout}
            className="text-slate-600 hover:text-slate-900"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
