// Telas de carregamento e falha de rede dos links do cliente (proposta, avaliação, credenciamento).
// Antes de carregar não se sabe o idioma do cliente: português e inglês juntos.
export function LinkLoading({ className = "bg-ink" }: { className?: string }) {
  return (
    <div role="status" className={`grid min-h-dvh place-items-center ${className}`}>
      <span className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-40 motion-reduce:animate-none" />
      <span className="sr-only">Carregando… · Loading…</span>
    </div>
  );
}

export function LinkOffline() {
  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-4 text-center">
      <div role="alert" className="max-w-sm space-y-2">
        <p className="text-lg font-semibold">Não deu para carregar</p>
        <p className="text-[0.9375rem] text-muted">Confira a internet e tente de novo.</p>
        <p className="pt-3 text-[0.8125rem] text-muted">Couldn&apos;t load · Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-text px-5 text-[0.9375rem] font-medium text-ink hover:bg-white"
        >
          Tentar de novo · Try again
        </button>
      </div>
    </main>
  );
}
