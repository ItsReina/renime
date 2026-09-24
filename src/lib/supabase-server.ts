import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";

export function getSupabaseServerClient() {
  return createServerClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          const cookieHeader = getRequestHeader("cookie") ?? "";
          return parseCookieHeader(cookieHeader).map((cookie) => ({
            name: cookie.name,
            value: cookie.value ?? "",
          }));
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            setResponseHeader("set-cookie", serializeCookieHeader(name, value, options));
          });
        },
      },
    },
  );
}
