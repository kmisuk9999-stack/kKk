/* Word (.docx) export built from the same blocks as the preview.
   Deliberately plain: no tables, columns, text boxes, headers or footers,
   because those are the constructs parsers lose. */

import { resumeBlocks } from "./model.js";
import { zipStore } from "./zip.js";

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\u0000/g, "");
}

function rPr(opts = {}) {
  const bits = [];
  if (opts.font) bits.push(`<w:rFonts w:ascii="${opts.font}" w:hAnsi="${opts.font}"/>`);
  if (opts.bold) bits.push("<w:b/>");
  if (opts.italic) bits.push("<w:i/>");
  if (opts.caps) bits.push("<w:caps/>");
  if (opts.color) bits.push(`<w:color w:val="${opts.color}"/>`);
  if (opts.size) bits.push(`<w:sz w:val="${Math.round(opts.size * 2)}"/><w:szCs w:val="${Math.round(opts.size * 2)}"/>`);
  return bits.length ? `<w:rPr>${bits.join("")}</w:rPr>` : "";
}

function run(text, opts = {}) {
  return `<w:r>${rPr(opts)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function para(inner, opts = {}) {
  const bits = [];
  if (opts.keepNext) bits.push("<w:keepNext/>");
  if (opts.spacing) bits.push(`<w:spacing w:before="${opts.before || 0}" w:after="${opts.after || 0}" w:line="${opts.line || 240}" w:lineRule="auto"/>`);
  if (opts.tabs) bits.push(`<w:tabs><w:tab w:val="right" w:pos="${opts.tabs}"/></w:tabs>`);
  if (opts.border) bits.push('<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="D9D5C6"/></w:pBdr>');
  if (opts.indent) bits.push(`<w:ind w:left="${opts.indent}" w:hanging="${opts.hanging || 0}"/>`);
  return `<w:p>${bits.length ? `<w:pPr>${bits.join("")}</w:pPr>` : ""}${inner}</w:p>`;
}

export function buildDocx(resume) {
  const blocks = resumeBlocks(resume);
  const accent = String(resume.accent || "#0f5647").replace("#", "").toUpperCase();
  const letter = resume.pageSize === "letter";
  const pageW = letter ? 12240 : 11906;
  const pageH = letter ? 15840 : 16838;
  const margin = 1134;
  const tab = pageW - margin * 2;
  const body = [];

  blocks.forEach((block) => {
    if (block.type === "name") {
      body.push(para(run(block.text, { size: letter ? 21 : 21, bold: true, color: "1B1C16" }), { spacing: true, after: 40, line: 240, keepNext: true }));
    } else if (block.type === "role") {
      body.push(para(run(block.text, { size: 10.5, color: accent }), { spacing: true, after: 60, keepNext: true }));
    } else if (block.type === "contact") {
      body.push(para(run(block.items.join("  ·  "), { size: 8.5, color: "55564A" }), { spacing: true, after: 160 }));
    } else if (block.type === "section") {
      body.push(para(run(block.text.toUpperCase(), { size: 8, bold: true, color: "44453B" }), {
        spacing: true, before: 200, after: 90, border: true, keepNext: true
      }));
    } else if (block.type === "summary") {
      body.push(para(run(block.text, { size: 10 }), { spacing: true, after: 60, line: 276 }));
    } else if (block.type === "entry") {
      const left = run(block.title, { size: 10, bold: true });
      const right = block.dates ? run(block.dates, { size: 9, color: "6A6B5D" }) : run("");
      body.push(para(left + (block.dates ? "<w:r><w:tab/></w:r>" : "") + right, {
        spacing: true, before: 80, after: 20, tabs: tab, keepNext: Boolean(block.sub)
      }));
      if (block.sub) {
        body.push(para(run(block.sub, { size: 9, color: "55564A" }), { spacing: true, after: 30, keepNext: true }));
      }
    } else if (block.type === "bullet") {
      body.push(para(run(`•  ${block.text}`, { size: 9.5 }), {
        spacing: true, after: 20, line: 264, indent: 320, hanging: 200
      }));
    } else if (block.type === "skill") {
      body.push(para(run(block.label ? `${block.label}: ` : "", { size: 9.5, bold: Boolean(block.label) }) + run(block.text, { size: 9.5 }), {
        spacing: true, after: 30, line: 264
      }));
    } else if (block.type === "cert") {
      body.push(para(run(`•  ${block.text}`, { size: 9.5 }), { spacing: true, after: 20, line: 264, indent: 320, hanging: 200 }));
    }
  });

  body.push(`<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>`);

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>${body.join("")}</w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>
</w:styles>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(resume.name || "Résumé")}${resume.headline ? ` — ${esc(resume.headline)}` : ""}</dc:title>
<dc:creator>${esc(resume.name || "")}</dc:creator>
<cp:lastModifiedBy>Folio</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>
</cp:coreProperties>`;

  const files = [
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rels },
    { name: "docProps/core.xml", data: core },
    { name: "word/document.xml", data: documentXml },
    { name: "word/styles.xml", data: stylesXml },
    { name: "word/_rels/document.xml.rels", data: docRels }
  ];

  return new Blob([zipStore(files)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  });
}
