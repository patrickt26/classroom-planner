import { expect, type Page } from "playwright/test";

export async function submitPassword(
  page: Page,
  email: string,
  password: string,
) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function login(page: Page, email: string, password: string) {
  await submitPassword(page, email, password);
  await expect(
    page.getByRole("heading", { name: "Hoje", exact: true }),
  ).toBeVisible();
}
