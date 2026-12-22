import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "correct-horse-battery";

const openLogoutMenu = (page: Page) => page.getByRole("button", { name: "Выход" }).click();

const homeHeading = (page: Page) => page.getByRole("heading", { name: "Сегодня" });

test("«Выйти» и «Выйти на всех устройствах» завершают сессии на сервере", async ({ browser, baseURL }) => {
  // Регистрация оставила бы на проде лишнего пользователя
  test.skip(!!process.env.E2E_BASE_URL, "только на своей базе");

  const email = `e2e-${randomUUID()}@noda.test`;
  // Два контекста — два устройства: куки у них разные
  const laptop = await (await browser.newContext({ baseURL })).newPage();
  const phone = await (await browser.newContext({ baseURL })).newPage();

  const login = async (page: Page) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Пароль").fill(PASSWORD);
    await page.getByRole("button", { name: "Войти" }).click();
    await expect(homeHeading(page)).toBeVisible();
  };

  await test.step("вход на двух устройствах", async () => {
    const res = await laptop.request.post("/api/auth/register", { data: { email, password: PASSWORD } });
    expect(res.status()).toBe(201);
    await laptop.goto("/");
    await expect(homeHeading(laptop)).toBeVisible();
    await login(phone);
  });

  await test.step("скопированная кука не работает после «Выйти»", async () => {
    const cookies = await laptop.context().cookies();
    await openLogoutMenu(laptop);
    await laptop.getByRole("menuitem", { name: "Выйти", exact: true }).click();
    await expect(laptop).toHaveURL(/\/login/);

    await laptop.context().addCookies(cookies);
    expect((await laptop.request.get("/api/notes")).status()).toBe(401);
    // Второе устройство осталось в аккаунте
    expect((await phone.request.get("/api/notes")).status()).toBe(200);
  });

  await test.step("«Выйти на всех устройствах» выводит и второе устройство", async () => {
    await login(laptop);
    await openLogoutMenu(laptop);
    await laptop.getByRole("menuitem", { name: "Выйти на всех устройствах" }).click();
    await expect(laptop).toHaveURL(/\/login/);

    await phone.reload();
    await expect(phone).toHaveURL(/\/login/);
  });
});
