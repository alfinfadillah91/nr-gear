"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from "lucide-react";
import { useInventory } from "@/context/InventoryContext";
import { DEMO_ACCOUNTS } from "@/lib/demo-data";
import { InstallPwaModal } from "@/components/PwaManager";

export default function LoginPage() {
  const { user, loading, mode, signIn } = useInventory();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signIn(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Sign in failed. Please check your credentials.");
      return;
    }
    router.replace("/");
  };

  const handleQuickDemo = async (demoEmail: string, demoPassword: string) => {
    setError(null);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setSubmitting(true);
    const res = await signIn(demoEmail, demoPassword);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Demo sign in failed.");
      return;
    }
    router.replace("/");
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-[#F7F7F5] px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto flex w-full max-w-md justify-end">
        <button
          type="button"
          onClick={() => setInstallOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-2xs transition hover:bg-stone-50"
        >
          <Smartphone className="h-3.5 w-3.5 text-stone-500" />
          Install PWA
        </button>
      </div>

      <main className="mx-auto my-auto w-full max-w-md py-6">
        <div className="mb-7 flex flex-col items-center text-center">
          <img
            src="/icons/icon-192.png"
            alt="NR Gear"
            className="h-16 w-16 rounded-2xl border border-stone-200/80 shadow-md"
          />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-950">
            NR Gear
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Internal Office Camera Equipment &amp; Checkout Portal
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900">
              Staff Sign In
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                mode === "supabase"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {mode === "supabase" ? "Supabase Auth" : "Demo Mode"}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-semibold text-stone-700"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@rgei.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white py-3 pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
                />
              </div>
              <p className="mt-1 text-[11px] text-stone-400">
                Restricted to <span className="font-mono font-semibold text-stone-600">@rgei.com</span> work email addresses.
              </p>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-stone-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white py-3 pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              id="login-submit-btn"
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3.5 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === "demo" && (
            <div className="mt-6 border-t border-stone-100 pt-5">
              <div className="mb-3 text-xs font-semibold text-stone-500">
                Quick Demo Access (1-Tap Sign In)
              </div>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.filter(
                  (a) =>
                    a.email === "adrian_sutomo@rgei.com" ||
                    a.email === "alfin_fadillah@rgei.com"
                ).map((acc) => {
                  const isAdmin = acc.role === "admin";
                  return (
                    <button
                      key={acc.email}
                      id={`demo-login-${acc.role}`}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDemo(acc.email, acc.password)}
                      className="flex w-full items-center justify-between rounded-2xl border border-stone-200/90 bg-stone-50/70 px-3.5 py-3 text-left transition hover:border-[#0c1939]/40 hover:bg-stone-100/80 active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            isAdmin
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#0c1939]/10 text-[#0c1939]"
                          }`}
                        >
                          {isAdmin ? (
                            <ShieldCheck className="h-4 w-4" />
                          ) : (
                            <UserIcon className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-stone-900">
                            {acc.full_name}{" "}
                            <span className="font-semibold text-stone-500">
                              · {isAdmin ? "Admin" : "Staff User"}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-stone-500">
                            {acc.email}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-stone-400" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-stone-400">
        For internal studio &amp; production team use only.
      </footer>

      <InstallPwaModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
      />
    </div>
  );
}
