import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

register('./tsx-loader.mjs', import.meta.url);
const { PdfPagePreview, TextPageFallback } = await import('../app/pdf-page-preview.tsx');

test('PDF preview retains page, scale and loading state on first render', () => {
  const html = renderToStaticMarkup(createElement(PdfPagePreview, { blob: new Blob(), page: 7, zoom: 135 }));
  assert.match(html, /PDF 7ページ/);
  assert.match(html, /width:135%/);
  assert.match(html, /ページを表示しています/);
});

test('missing local PDF preserves extracted text as plain text or prompts to reattach', () => {
  const fallback = text => renderToStaticMarkup(createElement(TextPageFallback, { page: 4, text }));
  assert.match(fallback('<x>'), /4ページの抽出テキスト.*&lt;x&gt;/);
  assert.match(fallback(), /同じPDFをもう一度追加/);
});
