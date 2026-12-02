import createMiddleware from "next-intl/middleware";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { getSupabaseConfig } from "@/lib/supabase/env";

const handleI18n = createMiddleware(routing);

const PROTECTED_PREFIXES = ["/admin", "/employee", "/driver", "/change-password"];

function localeFromPath(pathname: string): "en" | "bn" | null {
  const match = pathname.match(/^\/(en|bn)(?=\/|$)/);
  return match ? (match[1] as "en" | "bn") : null;
}

function isProtected(pathname: string): boolean {
  const locale = localeFromPath(pathname);
  if (!locale) return false;
  const rest = pathname.slice(locale.length + 1) || "/";
  return PROTECTED_PREFIXES.some(
    (prefix) => rest === prefix || rest.startsWith(`${prefix}/`),
  );
}

function copyCookies(from: NextResponse, to: NextResponse) {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) to.headers.set(header, value);
  }
}

async function refreshSession(request: NextRequest): Promise<{
  response: NextResponse;
  hasUser: boolean;
  configured: boolean;
}> {
  let response = NextResponse.next({ request });
  const { url, key, configured } = getSupabaseConfig();
  if (!configured) return { response, hasUser: false, configured: false };

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    const { data } = await supabase.auth.getClaims();
    return { response, hasUser: Boolean(data?.claims?.sub), configured: true };
  } catch {
    return { response, hasUser: false, configured: true };
  }
}

export async function proxy(request: NextRequest) {
  const intlResponse = handleI18n(request);
  const { pathname } = request.nextUrl;
  const locale = localeFromPath(pathname);

  // next-intl redirects unprefixed paths first; no auth gate until a locale is present.
  if (!locale) return intlResponse;

  const { response: sessionResponse, hasUser, configured } = await refreshSession(request);
  copyCookies(sessionResponse, intlResponse);

  if (isProtected(pathname)) {
    intlResponse.headers.set("x-robots-tag", "noindex, nofollow");
  }

  if (configured && isProtected(pathname) && !hasUser) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${locale}/login`;
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname);
    const redirectResponse = NextResponse.redirect(loginUrl);
    copyCookies(sessionResponse, redirectResponse);
    return redirectResponse;
  }

  return intlResponse;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icons|manifest.webmanifest|sw.js|.*\\..*).*)",
  ],
};
