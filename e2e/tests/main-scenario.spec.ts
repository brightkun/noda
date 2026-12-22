import { expect, test, type Locator } from "@playwright/test";

// Настоящий ИИ составляет вопросы и проверяет ответ до 10–20 с, иногда дольше
const AI_TIMEOUT = 60_000;

// Узлы нарисованы на canvas, в DOM их нет. Ищем на картинке точку внутри узла:
// квадрат 7×7 пикселей цвета из легенды. Возвращает координаты относительно canvas
// или null, если граф ещё не нарисован
const findNode = (canvas: Locator, color: string) =>
  canvas.evaluate((element, color) => {
    const canvas = element as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    const [r, g, b] = color.match(/\d+/g)?.map(Number) ?? [];
    if (!ctx || canvas.width === 0 || canvas.height === 0) return null;

    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    const rect = canvas.getBoundingClientRect();
    const isNode = (x: number, y: number) => {
      const i = (y * width + x) * 4;
      return data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255;
    };
    const around = [-3, -2, -1, 0, 1, 2, 3];

    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        if (!around.every((dy) => around.every((dx) => isNode(x + dx, y + dy)))) continue;

        const position = { x: (x * rect.width) / width, y: (y * rect.height) / height };
        // Легенда лежит поверх графа: узел под ней не кликнуть
        const top = document.elementFromPoint(rect.x + position.x, rect.y + position.y);
        if (top === canvas) return position;
      }
    }
    return null;
  }, color);

test("демо-вход, граф, вопросы по заметке и повторение", async ({ page }) => {
  await test.step("вход в песочницу одной кнопкой", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole("button", { name: "Попробовать без регистрации" }).click();

    await expect(page.getByRole("heading", { name: "Сегодня" })).toBeVisible();
    await expect(page.getByText(/Демо: данные удалятся через \d+ ч/)).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(/[1-9]\d* замет/);
    await expect(page.getByRole("contentinfo")).toContainText(/[1-9]\d* связ/);
  });

  await test.step("карточки к повторению уже есть, ИИ для них не нужен", async () => {
    await expect(page.getByText(/^[1-9]\d* карточ\S+ жд\S+ ответа/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Начать повторение" })).toBeVisible();
  });

  await test.step("граф нарисован, клик по узлу открывает заметку", async () => {
    await page.getByRole("link", { name: "Граф", exact: true }).click();

    const canvas = page.getByRole("img", { name: /Граф связей/ }).locator("canvas");
    const color = await page
      .getByRole("region", { name: "Легенда цветов графа" })
      .getByRole("button")
      .first()
      .locator("span")
      .first()
      .evaluate((dot) => getComputedStyle(dot).backgroundColor);

    // Первые секунды узлы разъезжаются, потом граф подгоняет масштаб:
    // повторяем поиск и клик, пока узел не окажется под курсором
    await expect(async () => {
      const position = await findNode(canvas, color);
      expect(position, "на графе нет узла цвета из легенды").not.toBeNull();
      await canvas.hover({ position: position!, timeout: 1_000 });
      await expect(canvas).toHaveCSS("cursor", "pointer", { timeout: 500 });
      await canvas.click({ position: position!, timeout: 1_000 });
      await expect(page).toHaveURL(/\/notes\/\d+$/, { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });

    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
  });

  const reviewLink = page.getByRole("link", { name: /^Повторение/ });
  const readDueCount = async () => {
    await expect(reviewLink).toHaveAccessibleName(/\d+ к повторению/);
    return Number((await reviewLink.innerText()).match(/\d+/)?.[0]);
  };

  await test.step("ИИ составляет вопросы по заметке", async () => {
    const dueBefore = await readDueCount();
    await page.getByRole("button", { name: "Сгенерировать вопросы" }).click();

    await expect(page.getByText(/Готово: \d+ карточ/)).toBeVisible({ timeout: AI_TIMEOUT });
    // Вопросов 3–5, а готовая карточка у заметки не больше одной: даже если новые её
    // заменили, очередь стала длиннее
    await expect.poll(readDueCount).toBeGreaterThan(dueBefore);
  });

  await test.step("ответ оценён, карточка ушла из очереди", async () => {
    const dueBefore = await readDueCount();
    await reviewLink.click();

    const card = page.getByRole("article");
    await expect(card.getByText(`Карточка 1 из ${dueBefore}`)).toBeVisible();
    await expect(card.getByText(/^Из заметки \S/)).toBeVisible();

    await page.getByLabel("Ваш ответ").fill("Ответ своими словами для проверки");
    await page.getByRole("button", { name: "Проверить ответ" }).click();

    // Оценку не сравниваем с числом: на проде её ставит настоящий ИИ
    await expect(card.getByText(/Оценка [0-5] из 5/)).toBeVisible({ timeout: AI_TIMEOUT });
    await expect(card.getByText(/Следующее повторение через \d+ д/)).toBeVisible();

    await page.getByRole("button", { name: "Дальше" }).click();
    await expect(card.getByText(`Карточка 2 из ${dueBefore}`)).toBeVisible();
    // Счётчик приходит с сервера: значит, следующая дата сохранилась в базе
    await expect(reviewLink).toHaveAccessibleName(new RegExp(`${dueBefore - 1} к повторению`));
  });
});
