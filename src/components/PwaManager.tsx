"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Silently ignore if SW registration is restricted
    });
  }, []);

  return null;
}

export function InstallPwaModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone] = useState(() => {
    if (typeof window === "undefined") return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(nav.standalone)
    );
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  if (!open) return null;

  const triggerNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-stone-200 bg-white p-6 shadow-2xl sm:rounded-2xl animate-sheet-up safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="NR Gear"
              className="h-12 w-12 rounded-xl border border-stone-200 shadow-xs"
            />
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Install NR Gear (PWA)
              </h2>
              <p className="text-xs text-stone-500">
                1-tap full-screen access on iPhone & Android
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close install guide"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isStandalone ? (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>
              NR Gear is already running in full-screen app mode (Standalone PWA).
            </span>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {deferredPrompt && (
              <button
                type="button"
                onClick={triggerNativeInstall}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0c1939] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99]"
              >
                <Download className="h-4 w-4" />
                Install App Now
              </button>
            )}

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-600">
                <Smartphone className="h-3.5 w-3.5" />
                iPhone / iPad (Safari)
              </div>
              <ol className="mt-2.5 space-y-2 text-sm text-stone-700">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-stone-900 ring-1 ring-stone-200">
                    1
                  </span>
                  <span>
                    Tap the{" "}
                    <strong className="inline-flex items-center gap-1 font-semibold text-stone-900">
                      Share <Share className="h-3.5 w-3.5" />
                    </strong>{" "}
                    button in Safari&apos;s bottom toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-stone-900 ring-1 ring-stone-200">
                    2
                  </span>
                  <span>
                    Select{" "}
                    <strong className="inline-flex items-center gap-1 font-semibold text-stone-900">
                      Add to Home Screen <PlusSquare className="h-3.5 w-3.5" />
                    </strong>
                    , then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-600">
                <Download className="h-3.5 w-3.5" />
                Android (Chrome) & Desktop Browser
              </div>
              <p className="mt-2 text-sm text-stone-700">
                Tap the <strong>⋮</strong> menu in Chrome and select{" "}
                <strong>Install app / Add to Home Screen</strong>, or use NR
                Gear directly in any desktop or mobile browser.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
