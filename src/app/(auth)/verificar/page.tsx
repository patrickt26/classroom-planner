import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { requiredAuthPath } from "@/features/auth/assurance";
import { CodeForm } from "@/features/auth/components/code-form";
import { verifyLogin } from "@/features/auth/mfa-actions";
import { createClient } from "@/lib/supabase/server";

export default async function VerifyPage({
  searchParams,
}: PageProps<"/verificar">) {
  const { destino } = await searchParams;
  const next = z.literal("nova-senha").safeParse(destino).success
    ? "/nova-senha"
    : "/";
  const authPath = await requiredAuthPath(await createClient());
  if (authPath !== "/verificar") redirect(authPath ?? next);
  return (
    <>
      <h1 className="text-3xl font-bold text-brown">
        Verificação em duas etapas
      </h1>
      <p>
        Abra seu aplicativo autenticador e informe o código atual para
        continuar.
      </p>
      <CodeForm
        action={verifyLogin.bind(null, next)}
        submit="Verificar código"
      />
      <form action={logout}>
        <Button variant="outline">Sair</Button>
      </form>
    </>
  );
}
