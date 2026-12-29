/**
 * Browser checks: every story, showcase and drill now passes the Project setup
 * dialog. Start it, and wait until it has closed, before asserting playback.
 * Returns false when no dialog appeared.
 */
export async function passSetup(page, timeout = 8_000) {
  const dialog = page.getByRole("dialog", { name: "Project setup" });
  if (!(await dialog.waitFor({ timeout }).then(() => true, () => false))) return false;
  await dialog.getByRole("button", { name: /^(Start story|Watch story|Make the drill)$/ }).click();
  await dialog.waitFor({ state: "hidden" });
  return true;
}
