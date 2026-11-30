import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export async function getVerifiedTotp(client: SupabaseClient<Database>) {
  const { data, error } = await client.auth.mfa.listFactors();
  if (error) throw new Error("Não foi possível consultar o autenticador.");
  return data.totp[0];
}
