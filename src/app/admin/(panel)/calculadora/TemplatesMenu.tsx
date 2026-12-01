"use client";

import { useEffect, useRef, useState } from "react";
import { BookmarkPlus as IconSave, ChevronDown as IconChevron, LayoutTemplate as IconTemplate, Trash2 as IconTrash } from "lucide-react";

import { brl, proposalStatusLabel } from "@/lib/admin/labels";
import { pricingResult } from "@/lib/admin/pricing";
import { repo } from "@/lib/admin/store";
import type { Client, Pricing, Proposal, Settings } from "@/lib/admin/types";

type Props = {
  settings: Settings;
  proposals: Proposal[];
  clients: Client[];
  current: Pricing;
  onApply: (p: Pricing, label: string) => void;
};

// Modelos de serviço salvos (settings.proposal.pricingTemplates) e orçamentos anteriores
export function TemplatesMenu({ settings, proposals, clients, current, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const saved = settings.proposal.pricingTemplates;
  const previous = proposals.filter((p) => p.pricing?.costs.length).sort((a, b) => b.number.localeCompare(a.number));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const write = async (pricingTemplates: Settings["proposal"]["pricingTemplates"]) => {
    try {
      setError("");
      await repo.upsert("settings", { ...settings, proposal: { ...settings.proposal, pricingTemplates } });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      return false;
    }
  };
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    // Mesmo nome substitui o modelo antigo
    const others = saved.filter((t) => t.name.toLocaleLowerCase("pt-BR") !== n.toLocaleLowerCase("pt-BR"));
    if (await write([...others, { id: crypto.randomUUID(), name: n, pricing: current }].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")))) setName("");
  };
  const apply = (p: Pricing, label: string) => {
    onApply(p, label);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-silver hover:border-line-strong hover:text-text">
        <IconTemplate className="size-4" /> Modelos <IconChevron className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-2 sm:left-auto sm:right-0 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-navy-2 p-2 shadow-[0_16px_40px_rgb(0_0_0/0.5)]">
          <form
            className="flex gap-1.5 p-1"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do modelo (ex.: Transfer aeroporto)" aria-label="Nome do novo modelo" className="input !min-h-9 min-w-0 flex-1 text-sm" />
            <button type="submit" disabled={!name.trim()} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-accent/15 px-3 text-sm font-medium text-accent disabled:opacity-40">
              <IconSave className="size-4" /> Salvar atual
            </button>
          </form>
          {error && <p className="px-2 pb-1 text-xs text-danger">{error}</p>}

          <div className="max-h-[min(60vh,26rem)] overflow-y-auto">
            <p className="px-2 pb-1 pt-2 text-xs font-medium text-muted">Modelos salvos</p>
            {saved.length === 0 && <p className="px-2 pb-2 text-[0.8125rem] text-muted">Nenhum ainda. Monte a planilha e salve com um nome.</p>}
            {saved.map((t) => {
              const price = pricingResult(t.pricing).price;
              return (
                <div key={t.id} className="group flex items-center rounded-lg hover:bg-white/6">
                  <button type="button" onClick={() => apply(t.pricing, `Modelo “${t.name}”`)} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 px-2 text-left text-sm">
                    <span className="min-w-0 flex-1">{t.name}</span>
                    <span className="num text-muted">{price === null ? "—" : brl.format(price)}</span>
                  </button>
                  <button type="button" onClick={() => void write(saved.filter((x) => x.id !== t.id))} aria-label={`Excluir o modelo ${t.name}`} title="Excluir modelo" className="grid size-9 place-items-center rounded-md text-muted opacity-0 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                    <IconTrash className="size-3.5" />
                  </button>
                </div>
              );
            })}

            {previous.length > 0 && <p className="mt-1 border-t border-line px-2 pb-1 pt-3 text-xs font-medium text-muted">Partir de orçamento anterior</p>}
            {previous.map((p) => {
              const price = p.pricing ? pricingResult(p.pricing).price : null;
              const client = clients.find((c) => c.id === p.clientId)?.name;
              return (
                <button key={p.id} type="button" onClick={() => p.pricing && apply(p.pricing, `Orçamento ${p.number}`)} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/6">
                  <span className="min-w-0 flex-1">
                    <span className="num text-muted">{p.number}</span> {[client, p.title].filter(Boolean).join(" · ")}
                    <span className="block text-xs text-muted">{proposalStatusLabel[p.status]}</span>
                  </span>
                  <span className="num text-muted">{price === null ? "—" : brl.format(price)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
