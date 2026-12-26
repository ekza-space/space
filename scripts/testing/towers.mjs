import assert from "node:assert/strict";
export async function playTowers(page, tap) {
  await tap("Башни 3D");
  await page.locator(".tw-levels button").last().tap();
  assert.equal(await page.getByText("По сети", { exact: true }).count(), 0);
  await tap("Начать с защиты");
  await page.locator(".tw-app[data-phase=defense]").waitFor();
  await tap("Сбоку");
  await tap("Разбор");
  const hint = page.locator(".tw-solve");
  const roots = (await hint.innerText()).match(/\) \/ \d+ = (\d+)(?: или (\d+))?\./);
  assert.ok(roots);
  const t = roots
    .slice(1)
    .map(Number)
    .find((v) => v > 1 && v < 6);
  assert.ok(t);
  for (let i = 0; i < Math.abs(t - 3); i++) await tap(t > 3 ? "Увеличить t" : "Уменьшить t");
  await tap("Сверху");
  const depth = (await hint.innerText()).match(/z = (−?\d+)/);
  assert.ok(depth);
  const z = Number(depth[1].replace("−", "-"));
  assert.ok(Math.abs(z) >= 4);
  for (let i = 0; i < Math.abs(z); i++) await tap(z > 0 ? "Увеличить z" : "Уменьшить z");
  await tap("3D");
  await tap("Встречный пуск ↗");
  await page.getByText("Башня спасена!", { exact: true }).waitFor();
  assert.deepEqual(await page.locator(".tw-score b").allTextContents(), ["0", "1"]);
  await tap("Сменить роли →");
  await page.locator(".tw-app[data-phase=attack] .tw-dial").waitFor();
  await tap("Покинуть бой");
  await tap("Тренажёр радара ↗");
  console.log("Tower Duel passed. Side, top and 3D views, two readings, depth and role swap.");
}
