"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, Globe, ChevronDown, Search } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLocale } from "@/components/providers/locale-provider";
import { MenuLink } from "@/components/layout/menu-link";
import { LogoWithText } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAdminUser, getSiteUser } from "@/lib/session-kind";
import { signOutAll } from "@/lib/portal-signout";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  mainNavigation,
  getNavLabel,
  getNavChildLabel,
} from "@/data/navigation";

export function Header() {
  const pathname = usePathname();
  const activeKey = mainNavigation.find((item) =>
    [item, ...item.children].some(({ href }) => {
      const path = href.split("?")[0];
      return pathname === path || pathname.startsWith(`${path}/`);
    }),
  )?.key;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { locale, setLocale, t } = useLocale();
  const { data: session } = useSession();
  const portalUser = getSiteUser(session) ?? getAdminUser(session);

  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMobileOpen(false);
    setMegaOpen(false);
    setUserMenuOpen(false);
    setMobileExpanded(null);
  }

  useEffect(() => {
    if (!userMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!userMenuRef.current?.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setUserMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  function handleLogout() {
    setUserMenuOpen(false);
    setMobileOpen(false);
    // 관리자 로그인 시 site+admin 슬롯이 함께 채워지므로, 공개 헤더 로그아웃은 전부 종료
    void signOutAll("/");
  }

  return (
    <header
      className="site-header-bar sticky top-0 z-50"
      onMouseLeave={() => setMegaOpen(false)}
    >
      {/* Utility bar */}
      <div className="hidden border-b border-border bg-muted/30 lg:block">
        <div className="mx-auto flex h-8 max-w-[1356px] items-center justify-end gap-3 px-4 text-[12px] text-muted-foreground">
          <button
            onClick={() => setLocale(locale === "ko" ? "en" : "ko")}
            className="inline-flex items-center gap-1 hover:text-brand"
          >
            <Globe className="h-3 w-3" />
            {locale === "ko" ? "EN" : "KO"}
          </button>
          <MenuLink href="/donate" className="hover:text-brand">
            {t.nav.donate}
          </MenuLink>
          <Link href="/admin/login" className="hover:text-brand">
            {t.nav.adminPage}
          </Link>
        </div>
      </div>

      {/* Brand + search */}
      <div className="mx-auto flex h-[72px] max-w-[1356px] items-center gap-3 px-4">
        <div className="shrink-0">
          <LogoWithText />
        </div>

        <div className="flex-1" />

        <form
          action="/news"
          className="hidden w-full max-w-[360px] shrink-0 md:flex"
          role="search"
        >
          <div className="flex w-full overflow-hidden rounded-[3px] border border-border bg-background focus-within:border-brand">
            <input
              name="q"
              type="search"
              placeholder="뉴스, 행사, 생활정보 검색"
              className="h-11 w-full bg-transparent px-3 text-sm outline-none"
              suppressHydrationWarning
            />
            <button
              type="submit"
              className="flex h-11 w-12 items-center justify-center bg-brand text-white hover:bg-brand-dark"
              aria-label="검색"
            >
              <Search className="h-5 w-5" />
            </button>
          </div>
        </form>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            onClick={() => setLocale(locale === "ko" ? "en" : "ko")}
            className="flex h-9 w-9 items-center justify-center text-muted-foreground"
            aria-label="Toggle language"
          >
            <Globe className="h-3 w-3" />
          </button>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="flex h-9 w-9 items-center justify-center text-foreground"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* GNB — 로그인/가입은 메뉴 라인 오른쪽 끝 */}
      <div className="hidden border-t border-border lg:block">
        <nav className="mx-auto flex h-11 max-w-[1356px] items-center gap-0.5 px-2">
          {mainNavigation.map((item) => {
            const active = activeKey === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("site-nav-link", active && "is-active")}
                onMouseEnter={() => setMegaOpen(true)}
                onClick={() => setMegaOpen(false)}
              >
                {getNavLabel(item, locale)}
              </Link>
            );
          })}

          <div
            ref={userMenuRef}
            className="relative ml-auto flex shrink-0 items-center gap-2 pr-2"
            onMouseEnter={() => setMegaOpen(false)}
          >
            {portalUser ? (
              <>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  onClick={() => setUserMenuOpen((open) => !open)}
                  className="flex h-9 items-center gap-2 rounded-lg px-2 text-[12px] font-medium text-foreground hover:bg-muted hover:text-brand"
                >
                  <span className="max-w-[120px] truncate">
                    {portalUser.name ?? "회원"}
                  </span>
                  <UserAvatar src={portalUser.image} name={portalUser.name} />
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-muted-foreground transition-transform",
                      userMenuOpen && "rotate-180",
                    )}
                  />
                </button>
                <AnimatePresence>
                  {userMenuOpen ? (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.12 }}
                      className="absolute right-0 top-full z-50 mt-1 min-w-[168px] overflow-hidden rounded-lg border border-border bg-card py-1 shadow-md"
                    >
                      <Link
                        role="menuitem"
                        href="/account/content"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-3 py-2 text-[12px] text-foreground hover:bg-muted"
                      >
                        {locale === "ko" ? "내 등록 내역" : "My content"}
                      </Link>
                      <Link
                        role="menuitem"
                        href="/account"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-3 py-2 text-[12px] text-foreground hover:bg-muted"
                      >
                        {t.nav.editProfile}
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="block w-full px-3 py-2 text-left text-[12px] text-foreground hover:bg-muted"
                      >
                        {t.nav.logout}
                      </button>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-8 items-center rounded-lg bg-brand px-3.5 text-[12px] font-semibold text-white hover:bg-brand-dark"
                >
                  {t.nav.login}
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3.5 text-[12px] font-semibold text-foreground hover:bg-muted"
                >
                  {t.nav.join}
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>

      <AnimatePresence>
        {megaOpen && (
          <motion.div
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.15 }}
            className="site-header-panel absolute inset-x-0 top-full hidden border-b lg:block"
            onMouseEnter={() => setMegaOpen(true)}
          >
            <div className="mx-auto flex max-w-[1356px] flex-nowrap gap-2 px-4 py-6 xl:gap-3">
              {mainNavigation.map((item) => (
                <div key={item.key} className="min-w-0 flex-1">
                  <Link
                    href={item.href}
                    className="block text-[13px] font-bold [overflow-wrap:anywhere] hover:text-brand xl:text-sm"
                    onClick={() => setMegaOpen(false)}
                  >
                    {getNavLabel(item, locale)}
                  </Link>
                  <ul className="mt-2 space-y-1.5">
                    {item.children.map((child) => (
                      <li key={child.id}>
                        <MenuLink
                          href={child.href}
                          className="block text-[12px] leading-snug text-muted-foreground hover:text-brand xl:text-[13px]"
                          onClick={() => setMegaOpen(false)}
                        >
                          {getNavChildLabel(child, locale)}
                        </MenuLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-border bg-card lg:hidden"
          >
            <nav className="max-h-[calc(100svh-8rem)] overflow-y-auto px-4 py-3">
              {mainNavigation.map((item) => {
                const expanded = mobileExpanded === item.key;
                return (
                  <div key={item.key} className="border-b border-border last:border-0">
                    <div className="flex items-center">
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={activeKey === item.key ? "page" : undefined}
                        className="flex-1 py-3 text-sm font-bold aria-[current=page]:text-brand"
                      >
                        {getNavLabel(item, locale)}
                      </Link>
                      {item.children.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-label={getNavLabel(item, locale)}
                          onClick={() =>
                            setMobileExpanded(expanded ? null : item.key)
                          }
                          className="flex h-10 w-10 items-center justify-center text-muted-foreground"
                        >
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 transition-transform",
                              expanded && "rotate-180",
                            )}
                          />
                        </button>
                      )}
                    </div>
                    {expanded && (
                      <ul className="space-y-1 pb-3 pl-2">
                        {item.children.map((child) => (
                          <li key={child.id}>
                            <MenuLink
                              href={child.href}
                              onClick={() => setMobileOpen(false)}
                              className="block px-2 py-2 text-[13px] text-muted-foreground"
                            >
                              {getNavChildLabel(child, locale)}
                            </MenuLink>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
              <div className="mt-3 grid grid-cols-2 gap-2 pb-2">
                <MenuLink
                  href="/donate"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-9 items-center justify-center rounded-[3px] border border-border text-sm font-semibold hover:bg-muted"
                >
                  {t.nav.donate}
                </MenuLink>
                {portalUser ? (
                  <>
                    <Link href="/account" onClick={() => setMobileOpen(false)}>
                      <Button variant="outline" className="w-full">
                        {t.nav.editProfile}
                      </Button>
                    </Link>
                    <Link href="/account/content" onClick={() => setMobileOpen(false)}
                      className="flex h-9 items-center justify-center rounded-[3px] border border-border text-sm font-semibold hover:bg-muted">
                      {locale === "ko" ? "내 등록 내역" : "My content"}
                    </Link>
                    <Button variant="outline" className="w-full" onClick={handleLogout}>
                      {t.nav.logout}
                    </Button>
                  </>
                ) : (
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">{t.nav.login}</Button>
                  </Link>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
