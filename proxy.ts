import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseConfigurado, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

// Roda antes de cada página: renova a sessão e manda para /login quem não está logado.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const naLogin = pathname === "/login";

  if (!supabaseConfigurado) {
    // Sem Supabase configurado: em desenvolvimento deixa navegar (para testar o layout);
    // em produção, nunca abre o painel sem login.
    if (process.env.NODE_ENV === "development" || naLogin) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(lista) {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims);

  if (!logado && !naLogin) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (logado && naLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  // Todas as páginas, menos arquivos estáticos (imagens, ícones, etc.).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
