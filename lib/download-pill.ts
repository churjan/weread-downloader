import closeIcon from 'bootstrap-icons/icons/x.svg?raw';
import styles from './download-pill.css?inline';

export function mountPill(root: ShadowRoot) {
  root.innerHTML = `<style>${styles}</style>
    <button type="button" class="start" hidden></button>
    <button type="button" class="status" aria-controls="download-info" aria-expanded="false" hidden>
      <span class="symbol" aria-hidden="true"><svg class="ring" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.5" pathLength="100"/></svg><span class="glyph"></span></span>
    </button>
    <div id="download-info" hidden>
    <section class="pill" hidden>
      <output aria-live="polite" aria-atomic="true"><span class="headline"><strong></strong><span class="count"></span></span><span class="detail"></span><button type="button" class="inspect" aria-expanded="false" aria-controls="image-details" hidden></button></output>
      <button type="button" class="log-toggle" aria-controls="chapter-log" aria-expanded="false" hidden>
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 10l5-5 5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button type="button" class="batch" hidden>全部重试</button>
      <button type="button" class="retry" hidden></button>
      <button type="button" class="close"><span aria-hidden="true">${closeIcon}</span></button>
    </section></div>`;
}

// Use the reading surface even when a dialog or an illustration covers the viewport center.
export function syncReaderTheme(host: HTMLElement) {
  const surface = document.querySelector('.readerContent .app_content');
  let node = surface ?? document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  let dark = matchMedia('(prefers-color-scheme: dark)').matches;
  while (node) {
    const color = getComputedStyle(node).backgroundColor;
    const rgb = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    if (rgb) {
      dark = Number(rgb[1]) * .299 + Number(rgb[2]) * .587 + Number(rgb[3]) * .114 < 128;
      break;
    }
    node = node.parentElement;
  }
  const theme = dark ? 'dark' : 'light';
  if (host.dataset.theme !== theme) host.dataset.theme = theme;
}

// Anchor in the page's CSS scope, outside the extension's shadow tree.
// The browser then moves both buttons in the same layout pass.
const anchorName = '--weread-downloader-catalog';
const supportsAnchor = CSS.supports('left', 'anchor(' + anchorName + ' left)');

export function positionDownload(host: HTMLElement) {
  const catalog = document.querySelector<HTMLElement>('.readerControls .readerControls_item.catalog');
  const rect = catalog?.getBoundingClientRect();
  if (!catalog || !rect || !rect.width || !rect.height || getComputedStyle(catalog).visibility === 'hidden') {
    host.style.display = 'none';
    return;
  }
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const size = rect.width;
  const next = catalog.parentElement?.nextElementSibling?.getBoundingClientRect();
  const step = next && next.top > rect.bottom ? next.top - rect.top : size * 1.5;
  let x = rect.left;
  let y = rect.top - step;
  if (y < 8) {
    x = rect.right + size + 12 <= width ? rect.right + 8 : rect.left - size - 8;
    y = rect.top;
  }
  const style = getComputedStyle(catalog);
  host.style.setProperty('--tool-bg', style.backgroundColor);
  host.style.setProperty('--tool-shadow', style.boxShadow);
  const anchored = supportsAnchor && style.getPropertyValue('anchor-name') === anchorName;
  // A fixed-position anchor must precede the anchored element in layout order.
  if (anchored && host.isConnected && (host.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    document.body.append(host);
  }
  x = Math.max(4, Math.min(x, width - size - 4));
  y = Math.max(4, Math.min(y, height - size - 4));
  host.style.left = anchored ? 'calc(anchor(' + anchorName + ' left) + ' + (x - rect.left) + 'px)' : x + 'px';
  host.style.top = anchored ? 'calc(anchor(' + anchorName + ' top) + ' + (y - rect.top) + 'px)' : y + 'px';
  host.style.display = 'block';
  host.style.setProperty('--tool-size', size + 'px');
  const rightSpace = width - x - size - 12;
  const tipLeft = rightSpace < 52 && x > rightSpace;
  host.toggleAttribute('data-tip-left', tipLeft);
  host.style.setProperty('--tip-width', Math.min(180, tipLeft ? x - 12 : rightSpace) + 'px');
  const panelWidth = Math.min(332, width - 24);
  const fitsLeft = x >= panelWidth + 24;
  host.style.setProperty('--info-x', (fitsLeft ? x - panelWidth - 12 : width - panelWidth - 12) + 'px');
  const above = !fitsLeft && y > height / 2;
  const top = fitsLeft ? Math.max(12, Math.min(y, height - 450)) : above ? 12 : y + size + 8;
  host.style.setProperty('--info-y', top + 'px');
  host.style.setProperty('--info-max', (above ? y - 8 : height - 12) - top + 'px');
  host.style.setProperty('--info-width', panelWidth + 'px');
}

export function installCatalogAnchor() {
  if (!supportsAnchor) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('.readerControls .readerControls_item.catalog { anchor-name: ' + anchorName + ' }');
  document.adoptedStyleSheets.push(sheet);
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
  };
}
