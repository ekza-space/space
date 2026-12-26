import assert from "node:assert/strict";

// Exercise the bundled game on a real WebGL canvas. Use only visible
// readings and controls so a mismatch between the plot and clock fails.
export async function playRadar(page, tap) {
  const phase = (name) => page.locator('.rd-app[data-phase="' + name + '"]').waitFor();
  const aim = page.getByRole("slider", { name: "Такт перехвата" });
  await tap("Играть в Перехват");
  await phase("first");
  await tap("Лаборатория");
  const field = page.getByRole("slider", { name: "Высота поля в лаборатории" });
  await field.press("ArrowRight");
  await page.getByText("Встречи нет", { exact: true }).waitFor();
  await field.press("ArrowLeft");
  await page.getByText("Касание", { exact: true }).waitFor();
  await field.press("ArrowLeft");
  await page.getByText("Две встречи", { exact: true }).waitFor();
  await tap("Закрыть");
  for (const [level, b, d, t] of [
    [1, 8, 16, 6],
    [2, 10, 0, 5],
    [3, 8, -12, 4],
    [4, 16, 144, 7],
    [5, 17, 49, 2.5],
  ]) {
    await phase("first");
    await tap("Первый замер");
    await phase("second");
    await tap("Второй замер");
    if (level >= 3) await tap("Замедлить ×4");
    if (level === 1) {
      await tap("7");
      await page.locator(".rd-warn").waitFor();
    }
    await tap(String(b));
    await tap(String(d).replace("-", "−"));
    if (d < 0) await tap("21");
    await phase("aim");
    if (level === 1) {
      await tap("Перехватить");
      await phase("miss");
      await tap("Повторить попытку →");
      const svg = page.locator(".rd-scope>svg");
      const pos = await svg.locator("text").evaluateAll((nodes) => {
        const node = nodes.find((el) => el.textContent === "6");
        const box = node.getBoundingClientRect();
        return [box.x + box.width / 2, box.y - 50];
      });
      await page.touchscreen.tap(...pos);
    } else {
      const steps = (t - Number(await aim.inputValue())) * 2;
      for (let i = 0; i < Math.abs(steps); i++) await aim.press(steps < 0 ? "ArrowLeft" : "ArrowRight");
    }
    assert.equal(Number(await aim.inputValue()), t);
    await tap("Перехватить");
    await phase("hit");
    if (level < 5) await tap("Следующий уровень →");
  }
  await tap("Свободный полёт →");
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("ekza.parabola.v1"))),
    [2, 3, 3, 3, 3, 0],
  );
  console.log("Parabola passed. Five flights, touch, rewind, lab and local records.");
}
