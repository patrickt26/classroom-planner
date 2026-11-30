import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "playwright/test";
import { login, submitPassword } from "./login";

const email = "professora.autenticador@example.test";
const password = "senha-de-teste";

function decodeBase32(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = Array.from(secret, (char) => {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("Chave manual inválida.");
    return index.toString(2).padStart(5, "0");
  }).join("");
  return Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)),
  );
}

function totp(key: Buffer, period: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(period));
  const digest = createHmac("sha1", key).update(counter).digest();
  const value =
    digest.readUInt32BE(digest[digest.length - 1] & 15) & 0x7fffffff;
  return (value % 1_000_000).toString().padStart(6, "0");
}

async function captureLayouts(page: Page, name: string) {
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: test.info().outputPath(`${name}-${width}.png`),
      fullPage: true,
    });
  }
}

test("professora ativa o autenticador, entra com código e desativa com um novo código", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const adminKey = process.env.E2E_SUPABASE_SECRET_KEY;
  if (!adminKey)
    throw new Error("Exporte E2E_SUPABASE_SECRET_KEY do Supabase local.");
  const admin = createClient("http://127.0.0.1:54321", adminKey).auth.admin.mfa;
  const userId = "60000000-0000-4000-8000-000000000005";
  try {
    await login(page, email, password);
    await page.goto("/configuracoes");
    await page
      .getByRole("button", { name: "Ativar verificação", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "QR code para cadastrar o autenticador" }),
    ).toBeVisible();
    const secret = await page.getByRole("code").textContent();
    if (!secret) throw new Error("A chave manual não foi exibida.");
    const key = decodeBase32(secret);
    let lastPeriod = -1;
    async function confirm(submit: string) {
      const period = () => Math.floor(Date.now() / 30_000);
      await expect
        .poll(period, { timeout: 35_000 })
        .toBeGreaterThan(lastPeriod);
      lastPeriod = period();
      await page.getByLabel("Código de 6 dígitos").fill(totp(key, lastPeriod));
      await page.getByRole("button", { name: submit }).click();
    }
    await confirm("Confirmar ativação");
    await expect(
      page.getByRole("button", { name: "Desativar verificação" }),
    ).toBeVisible();
    await captureLayouts(page, "configuracoes");
    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await submitPassword(page, email, password);
    await expect(page).toHaveURL(/\/verificar$/);
    await page.goto("/alunos");
    await expect(page).toHaveURL(/\/verificar$/);
    await captureLayouts(page, "verificar");
    await confirm("Verificar código");
    await expect(
      page.getByRole("heading", { name: "Hoje", exact: true }),
    ).toBeVisible();
    await page.goto("/configuracoes");
    await confirm("Desativar verificação");
    await expect(
      page.getByRole("button", { name: "Ativar verificação", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await login(page, email, password);
  } finally {
    // Restore only the dedicated local fixture if an assertion interrupted enrollment.
    const { data, error } = await admin.listFactors({ userId });
    expect(error).toBeNull();
    for (const factor of data?.factors ?? []) {
      expect(
        (await admin.deleteFactor({ userId, id: factor.id })).error,
      ).toBeNull();
    }
  }
});
