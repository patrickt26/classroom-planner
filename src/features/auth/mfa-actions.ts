"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormFeedback } from "@/components/ui/alert";
import { requireTeacherWorkspace } from "@/features/workspace/queries";
import { platformName } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedTotp } from "./mfa-queries";

type Client = Awaited<ReturnType<typeof createClient>>;
const codeSchema = z.string().regex(/^\d{6}$/);
const destinationSchema = z.enum(["/", "/nova-senha"]);

async function verifyCode(
  client: Client,
  factorId: string,
  form: FormData,
): Promise<FormFeedback> {
  const code = codeSchema.safeParse(form.get("code"));
  if (!code.success)
    return { variant: "error", message: "Informe os seis dígitos do código." };
  const { error } = await client.auth.mfa.challengeAndVerify({
    factorId,
    code: code.data,
  });
  return error
    ? {
        variant: "error",
        message:
          "Não foi possível confirmar o código. Use o próximo código do aplicativo e tente novamente.",
      }
    : null;
}

export async function enrollTotp() {
  await requireTeacherWorkspace();
  const client = await createClient();
  const { data: factors, error } = await client.auth.mfa.listFactors();
  if (error)
    return {
      error: "Não foi possível consultar o autenticador. Tente novamente.",
    };
  if (factors.totp.length)
    return { error: "A verificação já está ativa. Atualize a página." };
  // Replace abandoned enrollments when the user starts again after a reload.
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      if (error)
        return {
          error: "Não foi possível reiniciar a ativação. Tente novamente.",
        };
    }
  }
  const { data, error: enrollError } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: platformName,
    friendlyName: platformName,
  });
  if (enrollError)
    return { error: "Não foi possível iniciar a ativação. Tente novamente." };
  // A literal hash inside the SVG is a fragment delimiter in a data URL.
  return {
    id: data.id,
    qrCode: data.totp.qr_code.replaceAll("#", "%23"),
    secret: data.totp.secret,
  };
}

export async function activateTotp(
  id: string,
  _: FormFeedback,
  form: FormData,
): Promise<FormFeedback> {
  await requireTeacherWorkspace();
  const factor = z.uuid().safeParse(id);
  if (!factor.success)
    return { variant: "error", message: "Reinicie a ativação." };
  const client = await createClient();
  const feedback = await verifyCode(client, factor.data, form);
  if (!feedback) revalidatePath("/configuracoes");
  return feedback;
}

export async function disableTotp(
  _: FormFeedback,
  form: FormData,
): Promise<FormFeedback> {
  await requireTeacherWorkspace();
  const client = await createClient();
  const factor = await getVerifiedTotp(client);
  if (factor) {
    const feedback = await verifyCode(client, factor.id, form);
    if (feedback) return feedback;
    const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (error)
      return {
        variant: "error",
        message: "Não foi possível desativar a verificação. Tente novamente.",
      };
  }
  revalidatePath("/configuracoes");
  return null;
}

export async function verifyLogin(
  destination: string,
  _: FormFeedback,
  form: FormData,
): Promise<FormFeedback> {
  const next = destinationSchema.parse(destination);
  const client = await createClient();
  const factor = await getVerifiedTotp(client);
  if (!factor)
    return {
      variant: "error",
      message: "O autenticador mudou. Atualize a página.",
    };
  const feedback = await verifyCode(client, factor.id, form);
  if (feedback) return feedback;
  redirect(next);
}
