import {
  type AuthError,
  isAuthSessionMissingError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const endedSessionCodes = new Set([
  "session_not_found",
  "session_expired",
  "bad_jwt",
  "invalid_jwt",
  "refresh_token_not_found",
  "refresh_token_already_used",
]);

function pathForAuthError(error: AuthError) {
  if (
    error.status === 401 ||
    error.status === 403 ||
    (error.code && endedSessionCodes.has(error.code)) ||
    isAuthSessionMissingError(error)
  )
    return "/entrar";
  throw new Error("Não foi possível verificar a segurança da sessão.", {
    cause: error,
  });
}

export async function requiredAuthPath(
  client: SupabaseClient<Database>,
  recovery = false,
) {
  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession();
  if (sessionError) return pathForAuthError(sessionError);
  if (!session) return "/entrar";
  // Passing the JWT makes Auth look up the current factors, including ones
  // enrolled on another device after this session cookie was written.
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel(
    session.access_token,
  );
  if (error) return pathForAuthError(error);
  if (data.nextLevel === "aal2" && data.currentLevel !== "aal2")
    return recovery ? "/verificar?destino=nova-senha" : "/verificar";
  return null;
}
