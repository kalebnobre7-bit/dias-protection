"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Briefcase as IconJobs, Building2 as IconPartners, Calculator as IconCalculator, Car as IconVehicles, ChartColumn as IconFinance, ChartPie as IconReports, ExternalLink as IconExternal, FileText as IconProposals, Globe as IconSite, House as IconHome, IdCard as IconDrivers, LogOut as IconLogout, Menu as IconMenu, PanelLeftClose as IconCollapse, PanelLeftOpen as IconExpand, Settings as IconSettings, ShieldCheck as IconAgents, Sparkles as IconNews, Users as IconClients } from "lucide-react";

import { Emblem } from "@/components/brand/Logo";
import { signOut, useSession } from "@/lib/admin/auth";
import { changelogUnseen } from "@/lib/admin/changelog";
import { DEMO, demoReset, useDemoChanges } from "@/lib/admin/store";


const nav = [
  { href: "/admin", label: "Início", Icon: IconHome },
  { href: "/admin/propostas", label: "Propostas", Icon: IconProposals },
  { href: "/admin/calculadora", label: "Calculadora", Icon: IconCalculator },
  { href: "/admin/servicos", label: "Serviços", Icon: IconJobs },
  { href: "/admin/clientes", label: "Clientes", Icon: IconClients },
  { href: "/admin/parceiros", label: "Parceiros", Icon: IconPartners },
  { href: "/admin/agentes", label: "Agentes", Icon: IconAgents },
  { href: "/admin/motoristas", label: "Motoristas", Icon: IconDrivers },
  { href: "/admin/veiculos", label: "Veículos", Icon: IconVehicles },
  { href: "/admin/financeiro", label: "Financeiro", Icon: IconFinance },
  { href: "/admin/relatorios", label: "Relatórios", Icon: IconReports },
  { href: "/admin/site", label: "Site", Icon: IconSite },
  { href: "/admin/configuracoes", label: "Configurações", Icon: IconSettings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname().replace(/\/$/, "") || "/admin";
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [news, setNews] = useState(false);
  // Barra lateral recolhida (só ícones) no computador; a escolha fica guardada neste navegador
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (session === "out") router.replace("/admin/login");
  }, [session, router]);
  useEffect(() => setOpen(false), [pathname]);

  // Menu do celular: Esc fecha e a página de trás não rola
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("admin.menuRecolhido") === "1");
    } catch {}
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("admin.menuRecolhido", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  // Lista que não carregou (rede, sessão expirada) apareceria vazia: avisa e oferece recarregar
  useEffect(() => {
    const onFail = () => setLoadFailed(true);
    window.addEventListener("table-load-failed", onFail);
    return () => window.removeEventListener("table-load-failed", onFail);
  }, []);

  // Ponto no menu enquanto houver novidade não vista (a tela Novidades avisa quando foi aberta)
  useEffect(() => {
    const sync = () => setNews(changelogUnseen());
    sync();
    window.addEventListener("changelog-seen", sync);
    return () => window.removeEventListener("changelog-seen", sync);
  }, []);

  // Gravações no Supabase podem falhar (rede, sessão expirada): avisa em vez de falhar calado
  useEffect(() => {
    const onReject = (e: PromiseRejectionEvent) => {
      setFailure(e.reason instanceof Error ? e.reason.message : "Não foi possível salvar. Tente de novo.");
    };
    window.addEventListener("unhandledrejection", onReject);
    return () => window.removeEventListener("unhandledrejection", onReject);
  }, []);

  if (session !== "in") return <div className="min-h-dvh bg-ink" />;

  const logout = async () => {
    await signOut();
    router.replace("/admin/login");
  };

  // desktop: barra fixa do computador (pode recolher); fora dela é a gaveta do celular, sempre aberta
  const sidebar = (desktop: boolean) => {
    const mini = desktop && collapsed;
    const item = `flex min-h-11 lg:min-h-10 items-center gap-3 rounded-lg text-sm ${mini ? "justify-center px-0" : "px-3"}`;
    return (
    <nav aria-label="Painel" className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <Link href="/admin" aria-label={mini ? "Dias Protection · Início" : undefined} className={`mb-4 flex min-h-12 items-center gap-3 ${mini ? "justify-center" : "px-3"}`}>
        <Emblem className={mini ? "h-9 text-text" : "h-12 text-text"} />
        <span className={mini ? "sr-only" : "leading-tight"}>
          <span className="block text-[1.0625rem] font-semibold tracking-[-0.02em]">Dias Protection</span>
          <span className="block text-xs text-muted">Painel</span>
        </span>
      </Link>
      {nav.map(({ href, label, Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            title={mini ? label : undefined}
            className={`${item} transition-colors duration-200 ${
              active ? "bg-white/8 font-medium text-text" : "text-muted hover:bg-white/4 hover:text-text"
            }`}
          >
            <Icon className={`size-[1.125rem] shrink-0 ${active ? "text-accent" : ""}`} />
            <span className={mini ? "sr-only" : ""}>{label}</span>
          </Link>
        );
      })}

      <div className="mt-auto space-y-1 border-t border-line pt-3">
        <Link
          href="/admin/novidades"
          aria-current={pathname.startsWith("/admin/novidades") ? "page" : undefined}
          title={mini ? "Novidades" : undefined}
          className={`${item} relative transition-colors hover:bg-white/4 hover:text-text ${
            pathname.startsWith("/admin/novidades") ? "bg-white/8 font-medium text-text" : "text-muted"
          }`}
        >
          <IconNews className="size-[1.125rem] shrink-0" /> <span className={mini ? "sr-only" : ""}>Novidades</span>
          {news && <span className={`size-2 rounded-full bg-accent ${mini ? "absolute right-2 top-2" : "ml-auto"}`} aria-label="Há novidades" />}
        </Link>
        <a
          href={`${process.env.NEXT_PUBLIC_BASE_PATH}/pt`}
          target="_blank"
          rel="noopener noreferrer"
          title={mini ? "Ver site" : undefined}
          className={`${item} text-muted transition-colors hover:bg-white/4 hover:text-text`}
        >
          <IconExternal className="size-[1.125rem] shrink-0" /> <span className={mini ? "sr-only" : ""}>Ver site</span>
        </a>
        <button
          type="button"
          onClick={logout}
          title={mini ? "Sair" : undefined}
          className={`${item} w-full text-muted transition-colors hover:bg-white/4 hover:text-text`}
        >
          <IconLogout className="size-[1.125rem] shrink-0" /> <span className={mini ? "sr-only" : ""}>Sair</span>
        </button>
        {desktop && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            title={mini ? "Expandir menu" : undefined}
            className={`${item} w-full text-muted transition-colors hover:bg-white/4 hover:text-text`}
          >
            {mini ? <IconExpand className="size-[1.125rem] shrink-0" /> : <IconCollapse className="size-[1.125rem] shrink-0" />}
            <span className={mini ? "sr-only" : ""}>{mini ? "Expandir menu" : "Recolher menu"}</span>
          </button>
        )}
      </div>
    </nav>
    );
  };

  return (
    // text-base: o painel usa 1rem (o site público fica com o 1.0625rem do body)
    <div className={`min-h-dvh bg-ink text-base lg:grid ${collapsed ? "lg:grid-cols-[4.5rem_1fr]" : "lg:grid-cols-[15rem_1fr]"}`}>
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-ink-2 lg:block">{sidebar(true)}</aside>

      {/* Celular: barra superior + gaveta */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-ink/80 px-2 backdrop-blur-[16px] backdrop-saturate-[180%] lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menu" className="grid size-11 place-items-center rounded-md">
          <IconMenu className="size-5" />
        </button>
        <span className="text-sm font-semibold tracking-[-0.02em]">
          {pathname.startsWith("/admin/novidades") ? "Novidades" : nav.find((n) => (n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href)))?.label}
        </span>
        {/* No celular o aviso de novidade fica na barra, já que o menu está fechado */}
        {news ? (
          <Link href="/admin/novidades" aria-label="Há novidades no painel" className="grid size-11 place-items-center">
            <span className="size-2 rounded-full bg-accent" />
          </Link>
        ) : (
          <span className="size-11" />
        )}
      </header>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-black/60"
              onClick={() => setOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-ink-2 pb-[env(safe-area-inset-bottom)]"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 38 }}
            >
              {sidebar(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <main className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-16 pt-5 md:px-8 md:pt-8">
        {DEMO && <DemoBar />}
        {children}
      </main>

      {(failure || loadFailed) && (
        <div role="alert" className="fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-ink-2 py-2 pl-4 pr-2 text-sm shadow-lg">
          <p className="flex-1 py-2 text-danger">{failure || "Não foi possível carregar os dados. Confira a internet e recarregue."}</p>
          {!failure && (
            <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-lg px-3 font-medium text-text hover:bg-navy">
              Recarregar
            </button>
          )}
          <button
            type="button"
            onClick={() => (failure ? setFailure("") : setLoadFailed(false))}
            className="min-h-11 rounded-lg px-3 text-muted hover:bg-navy hover:text-text"
          >
            Fechar
          </button>
        </div>
      )}
    </div>
  );
}

// Só em desenvolvimento: lembra que nada vai para o banco e permite descartar o que foi mexido
function DemoBar() {
  const changes = useDemoChanges();
  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 py-1 pl-3 pr-1 text-sm text-amber-200">
      <span className="flex-1">
        <strong className="font-semibold">Modo demo</strong> · nada vai para o banco{changes > 0 && ` · ${changes} alteraç${changes === 1 ? "ão" : "ões"}`}
      </span>
      {changes > 0 && (
        <button type="button" onClick={demoReset} className="min-h-9 rounded-md px-3 font-medium hover:bg-amber-400/15">
          Descartar
        </button>
      )}
    </div>
  );
}
