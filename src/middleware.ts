import { NextResponse, type NextRequest } from "next/server";

import { defaultLocale, isLocale } from "@/i18n/config";

// Redireciona rotas sem idioma para /pt ou /en conforme o navegador
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";

  // Trava de segurança: em produção o painel só abre com ADMIN_ENABLED=true (o login em si é do Supabase Auth)
  if (first === "admin") {
    if (process.env.NODE_ENV === "production" && process.env.ADMIN_ENABLED !== "true") {
      const url = request.nextUrl.clone();
      url.pathname = `/${defaultLocale}`;
      return NextResponse.redirect(url);
    }
    return;
  }

  // Links de credenciamento, proposta e pesquisa: páginas únicas, fora das rotas de idioma
  if (isLocale(first) || first === "credenciamento" || first === "proposta" || first === "avaliacao") return;

  const accept = request.headers.get("accept-language")?.toLowerCase() ?? "";
  const locale = accept.startsWith("pt") || !accept ? defaultLocale : "en";

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next|brand|icon|apple-icon|favicon.ico|.*\\..*).*)"],
};
