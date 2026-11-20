import { expect, test, type Locator } from "@playwright/test";

// The long-description editor on the dev styleguide: pasted HTML from another
// site keeps its text but only the allowed tags (p, h2, h3, ul, li, strong, em),
// without attributes. Dev server only (the styleguide is a 404 in production).

const ALLOWED = new Set(["p", "h2", "h3", "ul", "li", "strong", "em"]);

const FOREIGN_HTML = [
  '<h1 style="color:red">Titlu mare</h1>',
  '<p style="font-family:Arial" class="x">Text cu <a href="https://example.com" style="color:blue">un link</a> și <b>bold vechi</b>.</p>',
  "<table><tr><td>Celula 1</td><td>Celula 2</td></tr></table>",
  "<ol><li>Numerotat</li></ol>",
  "<h4>Mic</h4>",
  '<img src="x.png" alt="imagine">',
].join("");

async function paste(editor: Locator, html: string) {
  await editor.evaluate((element, pasted) => {
    const data = new DataTransfer();
    data.setData("text/html", pasted);
    data.setData("text/plain", pasted.replace(/<[^>]*>/g, " "));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
}

test("pasting HTML from elsewhere keeps the text but only the allowed tags", async ({ page }) => {
  await page.goto("/en/dev/styleguide");
  const editor = page.getByTestId("editor-demo").getByRole("textbox", { name: "Long description" });
  const output = page.getByTestId("editor-output");
  await expect(output).not.toHaveText("(loading)");

  await editor.click();
  await editor.press("ControlOrMeta+a");
  await editor.press("Delete");
  await paste(editor, FOREIGN_HTML);

  await expect(output).toContainText("Celula 2");
  const html = (await output.textContent()) ?? "";
  console.log(`Editor HTML after paste: ${html}`);

  const tags = [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map((match) => match[1].toLowerCase());
  expect(tags.filter((tag) => !ALLOWED.has(tag))).toEqual([]);
  // No attributes on any tag.
  expect(html).not.toMatch(/<[a-z0-9]+\s/i);
  for (const text of ["Titlu mare", "un link", "Celula 1", "Celula 2", "Numerotat", "Mic"]) {
    expect(html).toContain(text);
  }
  // <b> is parsed as bold; headings the editor doesn't have (h1, h4) become paragraphs.
  expect(html).toContain("<strong>bold vechi</strong>");
  expect(html).toContain("<p>Titlu mare</p>");
  expect(html).toContain("<p>Mic</p>");
  // A table row becomes one paragraph (see the spec-table test).
  expect(html).toContain("<p>Celula 1 – Celula 2</p>");
});

test("a pasted table becomes one paragraph per row, cells joined with an en dash", async ({ page }) => {
  await page.goto("/en/dev/styleguide");
  const editor = page.getByTestId("editor-demo").getByRole("textbox", { name: "Long description" });
  const output = page.getByTestId("editor-output");
  await expect(output).not.toHaveText("(loading)");

  await editor.click();
  await editor.press("ControlOrMeta+a");
  await editor.press("Delete");
  await paste(
    editor,
    "<p>Specificații:</p>" +
      '<table class="specs"><thead><tr><th>Caracteristică</th><th>Valoare</th></tr></thead><tbody>' +
      "<tr><td>Capacitate</td><td>350 ml</td></tr>" +
      "<tr><td>Material</td><td><strong>Ceramică</strong>\n glazurată</td></tr>" +
      "<tr><td>Culoare</td><td></td></tr>" +
      "<tr><td> </td><td>&nbsp;</td></tr>" +
      "</tbody></table>",
  );

  await expect(output).toContainText("Capacitate");
  expect(await output.textContent()).toBe(
    "<p>Specificații:</p>" +
      "<p>Caracteristică – Valoare</p>" +
      "<p>Capacitate – 350 ml</p>" +
      "<p>Material – Ceramică glazurată</p>" +
      "<p>Culoare</p>",
  );
});
