import { expect, test, vi } from "vitest";
import { disableTotp } from "./mfa-actions";

const mfa = vi.hoisted(() => ({
  listFactors: vi.fn(),
  challengeAndVerify: vi.fn(),
  unenroll: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { mfa } }),
}));
vi.mock("@/lib/platform", () => ({ platformName: "Classroom Planner" }));
vi.mock("@/features/workspace/queries", () => ({
  requireTeacherWorkspace: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

test("código rejeitado mantém o fator ativo mesmo na sessão que abriu Configurações", async () => {
  mfa.listFactors.mockResolvedValue({
    data: { totp: [{ id: "autenticador" }] },
  });
  mfa.challengeAndVerify.mockResolvedValue({
    error: { code: "mfa_verification_failed" },
  });
  const form = new FormData();
  form.set("code", "012345");
  expect(await disableTotp(null, form)).toMatchObject({ variant: "error" });
  expect(mfa.challengeAndVerify).toHaveBeenCalledExactlyOnceWith({
    factorId: "autenticador",
    code: "012345",
  });
  expect(mfa.unenroll).not.toHaveBeenCalled();
});
