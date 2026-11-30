"use client";

import Image from "next/image";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { activateTotp, enrollTotp } from "../mfa-actions";
import { CodeForm } from "./code-form";

export function EnrollTotp() {
  const [enrollment, start, pending] = useActionState(enrollTotp, null);
  if (enrollment?.id)
    return (
      <div className="grid min-w-0 gap-4">
        <p>
          Escaneie o QR code com seu aplicativo autenticador ou digite a chave
          manual no aplicativo.
        </p>
        <Image
          alt="QR code para cadastrar o autenticador"
          src={enrollment.qrCode}
          width={192}
          height={192}
          unoptimized
          className="mx-auto h-auto max-w-full"
        />
        <p>
          Chave manual{" "}
          <code className="block select-all break-all font-semibold">
            {enrollment.secret}
          </code>
        </p>
        <CodeForm
          action={activateTotp.bind(null, enrollment.id)}
          submit="Confirmar ativação"
        />
      </div>
    );
  return (
    <form action={start} className="grid gap-4">
      <p>
        Desativada. Ative para usar um código do aplicativo autenticador a cada
        login.
      </p>
      <p className="text-sm text-muted-foreground">
        Se perder acesso ao aplicativo, peça a remoção do fator a quem
        administra a plataforma.
      </p>
      <Button disabled={pending}>Ativar verificação</Button>
      <Alert variant="error" message={enrollment?.error} />
    </form>
  );
}
