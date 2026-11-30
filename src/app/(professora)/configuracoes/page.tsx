import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { AccountForm } from "@/features/auth/components/account-form";
import { CodeForm } from "@/features/auth/components/code-form";
import { EnrollTotp } from "@/features/auth/components/enroll-totp";
import { LogoutEverywhere } from "@/features/auth/components/logout-everywhere";
import { disableTotp } from "@/features/auth/mfa-actions";
import { getVerifiedTotp } from "@/features/auth/mfa-queries";
import { CatalogSection } from "@/features/catalog/components/catalog-section";
import { listCatalogItems } from "@/features/catalog/queries";
import { LegalLinks } from "@/features/legal/components/legal-links";
import { getCurrentAcceptance } from "@/features/legal/queries";
import { saveWorkspace } from "@/features/workspace/actions";
import { requireTeacherWorkspace } from "@/features/workspace/queries";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const [workspace, subjects, grades, acceptance] = await Promise.all([
    requireTeacherWorkspace(),
    listCatalogItems("subjects"),
    listCatalogItems("grades"),
    getCurrentAcceptance(),
  ]);
  const acceptedAt = acceptance && new Date(acceptance.accepted_at);
  const factor = await getVerifiedTotp(await createClient());
  const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return (
    <>
      <h1 className="mb-7 text-3xl font-bold text-brown">Configurações</h1>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="grid gap-5 rounded-xl border bg-card p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Configurações do espaço</h2>
          <AccountForm
            action={saveWorkspace}
            fields={[
              {
                name: "name",
                label: "Nome do espaço",
                maxLength: 100,
                defaultValue: workspace.name,
              },
              {
                name: "brand",
                label: "Marca (opcional)",
                optional: true,
                maxLength: 100,
                defaultValue: workspace.brand,
              },
              {
                name: "week_start",
                label: "Primeiro dia da semana",
                defaultValue: workspace.week_start,
                options: [
                  { value: "monday", label: "Segunda-feira" },
                  { value: "sunday", label: "Domingo" },
                ],
              },
            ]}
            submit="Salvar alterações"
          />
        </section>
        <CatalogSection table="subjects" items={subjects} />
        <CatalogSection table="grades" items={grades} />
        <section className="grid gap-4 rounded-xl border bg-card p-5 sm:p-7 lg:col-start-2 lg:row-start-1">
          <h2 className="text-xl font-semibold">Conta</h2>
          <form action={logout}>
            <Button variant="outline">Sair</Button>
          </form>
          <LogoutEverywhere />
          <footer className="border-t pt-2 text-muted-foreground">
            {acceptance && acceptedAt && (
              <p className="text-sm">
                Termos aceitos em{" "}
                <time dateTime={acceptance.accepted_at}>
                  {acceptedAt.toLocaleDateString("pt-BR", {
                    timeZone: workspace.time_zone,
                  })}{" "}
                  às{" "}
                  {acceptedAt.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: workspace.time_zone,
                  })}
                </time>{" "}
                (versão {acceptance.terms_version})
              </p>
            )}
            <LegalLinks />
          </footer>
        </section>
        <section className="grid gap-4 rounded-xl border bg-card p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Verificação em duas etapas</h2>
          {factor ? (
            <>
              <p>
                Ativa. Para desativar, confirme com um novo código do aplicativo
                autenticador.
              </p>
              <CodeForm action={disableTotp} submit="Desativar verificação" />
            </>
          ) : (
            <EnrollTotp />
          )}
        </section>
        <section className="grid gap-4 rounded-xl border bg-card p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Seus dados</h2>
          <p className="text-sm text-muted-foreground">
            O arquivo JSON inclui os alunos, responsáveis, aulas, registros
            pedagógicos, cobranças e outros dados do seu espaço, além do e-mail
            da conta e da data do aceite dos termos.
          </p>
          <Button asChild variant="outline" className="justify-self-start">
            <a href="/configuracoes/dados" download>
              Baixar meus dados
            </a>
          </Button>
          <p className="text-sm text-muted-foreground">
            {contactEmail ? (
              <>
                Para excluir a conta e todos os dados, escreva para{" "}
                <a
                  className="inline-flex min-h-11 max-w-full items-center break-all underline underline-offset-4"
                  href={`mailto:${contactEmail}`}
                >
                  {contactEmail}
                </a>
                .
              </>
            ) : (
              "Para excluir a conta e todos os dados, solicite o contato a quem enviou seu convite para o piloto."
            )}
          </p>
        </section>
      </div>
    </>
  );
}
