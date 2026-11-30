import type { FormFeedback } from "@/components/ui/alert";
import { AccountForm } from "./account-form";

export function CodeForm({
  action,
  submit,
}: {
  action: (state: FormFeedback, data: FormData) => Promise<FormFeedback>;
  submit: string;
}) {
  return (
    <AccountForm
      action={action}
      submit={submit}
      fields={[
        {
          name: "code",
          label: "Código de 6 dígitos",
          inputMode: "numeric",
          autoComplete: "one-time-code",
          pattern: "[0-9]{6}",
          maxLength: 6,
        },
      ]}
    />
  );
}
