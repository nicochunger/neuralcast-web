"use client";

import Link from "next/link";
import { FlagIcon } from "@/components/FlagIcon";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import type { StationId } from "@/types/radio";
import type { Locale } from "@/lib/locale";

export function SiteHeader({
  extraActions,
  englishOnly = false,
  podcastStation,
  exploreStation
}: {
  extraActions?: ReactNode;
  englishOnly?: boolean;
  podcastStation?: StationId;
  exploreStation?: StationId;
}) {
  const pathname = usePathname();
  const { locale, setLocale, t } = useI18n();
  const inPodcasts = pathname.startsWith("/episodes");
  const inExplore = pathname.startsWith("/explore");
  const pathStation = pathname.match(/^\/episodes\/(neuralcast|neuralforge)\//)?.[1] as StationId | undefined;
  const selectedStation = exploreStation ?? podcastStation ?? pathStation;
  const podcastHref = selectedStation ? `/episodes?station=${selectedStation}` : "/episodes";
  const exploreHref = selectedStation ? `/explore?station=${selectedStation}` : "/explore";
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const languageMenuRef = useRef<HTMLDivElement | null>(null);

  const languageOptions: Array<{ locale: Locale; label: string; shortLabel: string; country: "us" | "ar" | "ch" }> = [
    { locale: "en", label: "English", shortLabel: "EN", country: "us" },
    { locale: "es", label: "Español", shortLabel: "ES", country: "ar" },
    { locale: "fr", label: "Français", shortLabel: "FR", country: "ch" }
  ];
  const activeLanguage = languageOptions.find((option) => option.locale === locale) ?? languageOptions[0];

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!languageMenuRef.current?.contains(event.target as Node)) {
        setLanguageMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLanguageMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <>
      <header className="appHeader">
        <div className="appHeaderBar">
          <Link className="brandLockup" href="/" aria-label={englishOnly ? "Back to radio" : t("nav.backToRadio")}>
            <img src="/neuralcast-logo-160.webp" alt="" className="brandIcon" width="40" height="40" />
            <span className="brandWordmark">NeuralCast</span>
          </Link>

          <nav className="primaryNavigation" aria-label={englishOnly ? "Primary navigation" : t("nav.label")}>
            <Link href="/" className="primaryNavLink" aria-current={pathname === "/" ? "page" : undefined}>
              {englishOnly ? "Live radio" : t("nav.liveRadio")}
            </Link>
            <Link href={podcastHref} className="primaryNavLink" aria-current={inPodcasts ? "page" : undefined}>
              {englishOnly ? "Podcasts" : t("nav.podcasts")}
            </Link>
            <Link href={exploreHref} className="primaryNavLink" aria-current={inExplore ? "page" : undefined}>
              {englishOnly ? "Explore" : t("nav.explore")}
            </Link>
            <Link href="/about" className="primaryNavLink" aria-current={pathname === "/about" ? "page" : undefined}>
              {englishOnly ? "About" : t("nav.about")}
            </Link>
          </nav>

          <div className="headerActions">
            <div className="headerUtilityRow">
              {!englishOnly ? (
                <div className="languageMenu" ref={languageMenuRef}>
                  <button
                    className="languageMenuTrigger"
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={languageMenuOpen}
                    aria-label={t("common.language")}
                    onClick={() => setLanguageMenuOpen((open) => !open)}
                  >
                    <FlagIcon country={activeLanguage.country} />
                    <span>{activeLanguage.shortLabel}</span>
                    <span className={`languageMenuChevron ${languageMenuOpen ? "languageMenuChevronOpen" : ""}`} aria-hidden="true">
                      ▾
                    </span>
                  </button>
                  {languageMenuOpen ? (
                    <div className="languageMenuList" role="menu" aria-label={t("common.language")}>
                      {languageOptions.map((option) => (
                        <button
                          key={option.locale}
                          className={`languageMenuItem ${option.locale === locale ? "languageMenuItemActive" : ""}`}
                          type="button"
                          role="menuitemradio"
                          aria-checked={option.locale === locale}
                          onClick={() => {
                            setLocale(option.locale);
                            setLanguageMenuOpen(false);
                          }}
                        >
                          <FlagIcon country={option.country} />
                          <span>{option.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <Link
                className="headerAdminLink"
                href="/admin"
                aria-label={englishOnly ? "Admin" : t("nav.admin")}
                title={englishOnly ? "Admin" : t("nav.admin")}
                aria-current={pathname.startsWith("/admin") ? "page" : undefined}
              >
                <span className="headerAdminIcon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
                    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 0 1-4 0v-.08a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 0 1 0-4h.08A1.7 1.7 0 0 0 4.6 8.94a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34A1.7 1.7 0 0 0 10 3.02V3a2 2 0 0 1 4 0v.08a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06.06a2 2 0 0 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87 1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 0 1 0 4h-.08a1.7 1.7 0 0 0-1.56 1.03Z" />
                  </svg>
                </span>
              </Link>
              {extraActions}
            </div>
          </div>
        </div>
      </header>

      {pathname === "/" ? (
        <div className="listeningIntroduction">
          <h1>{t("stations.introTitle")}</h1>
          <p>{t("stations.introDescription")}</p>
        </div>
      ) : null}
    </>
  );
}
