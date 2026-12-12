import { chapterLog } from '../lib/chapter-log';
import { installCatalogAnchor, mountPill, positionDownload, syncReaderTheme } from '../lib/download-pill';
import { imageDetails } from '../lib/image-details';
import type { ImageIssue } from '../lib/epub';
import { Epub } from '../lib/epub';
import { unzipSync, strFromU8 } from 'fflate';
import type { Request } from '../lib/messages';

/** Bundle this module into a local Chromium harness; CSSOM and XMLSerializer must be native. */
export async function runEpubBrowserTests() {
  const checks: string[] = [];
  const check = (condition: unknown, label: string) => {
    if (!condition) throw new Error(label);
    checks.push(label);
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'chrome');
  const calls: string[] = [];
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp1sAAAAASUVORK5CYII=';
  Object.defineProperty(globalThis, 'chrome', { configurable: true, value: { runtime: {
    sendMessage: async (message: Request) => {
      if (message.kind !== 'asset') throw new Error('Unexpected message: ' + message.kind);
      calls.push(message.url);
      if (message.url.endsWith('/repair.png') && !message.retry) return { error: '模拟图片请求失败' };
      return { mime: 'image/png', data: png };
    },
  } } });
  try {
    const shared = 'https://res.weread.qq.com/shared.png';
    const repair = 'https://res.weread.qq.com/repair.png';
    const epub = new Epub();
    const signal = new AbortController().signal;
    await epub.add('第一章', `<p>正文<img class="qqreader-footnote" alt="脚注内容" /></p>
      <img src="${shared}" alt="共享插图" />
      <img src="${repair}" alt="需要补回的正文插图" />
      <div class="repair" style="background-image:url('${shared}')"></div>
      <svg viewBox="0 0 10 10" onload="throw Error('must not execute')">
        <defs><linearGradient id="paint"><stop offset="0" stop-color="red" /></linearGradient><path id="shape" d="M0 0L10 10" /></defs>
        <path d="M0 0L10 10" fill="url(#paint)" stroke="red" />
        <use xlink:href="#shape" />
        <image xlink:href="#shape" />
        <image href="${shared}" width="10" height="10" />
        <use href="https://res.weread.qq.com/remote.svg#shape" />
        <foreignObject><div>不支持的外部内容</div></foreignObject>
        <script>throw Error('must not execute')</script>
      </svg>`, `@import url("https://res.weread.qq.com/external.css");
      @font-face { font-family: Embedded; src:url("https://res.weread.qq.com/font.woff2"); }
      .background {background-image:u\\72l("${shared}")}
      .repair {background-image:url("${repair}")}
      @media (min-width: 1px) {.nested {background-image:url("${shared}")}}
      .quoted::after {content:"url(https://example.com/plain-text) @import example;"}`, signal);
    await epub.add('第二章', `<p>第二章<img src="${shared}" /></p>`, '', signal);
    const book = { bookId: 'browser-fixture', title: '资源检查', author: '测试' };
    const unpack = () => unzipSync(epub.build(book, signal));
    const files = unpack();
    const source = strFromU8(files['EPUB/ch1.xhtml']!);
    const xml = new DOMParser().parseFromString(source, 'application/xhtml+xml');
    check(!xml.querySelector('parsererror'), '章节 XHTML 为有效 XML');
    const svg = xml.querySelector('svg');
    check(svg?.getAttribute('viewBox') === '0 0 10 10', '保留 SVG viewBox');
    check(svg?.querySelector('path[fill]')?.getAttribute('d') === 'M0 0L10 10', '保留 SVG 路径与绘制属性');
    check(svg?.querySelector('path[fill]')?.getAttribute('fill') === 'url(#paint)', '保留本地 SVG 画笔引用');
    check(svg?.querySelector('use')?.getAttribute('href') === '#shape', '保留并规范化 SVG xlink 本地引用');
    check(svg?.querySelector('image')?.getAttribute('href') === '#shape', '保留 SVG image 的本地引用');
    check(!svg?.hasAttribute('onload') && !xml.querySelector('script, foreignObject'), '移除 SVG 活动内容');
    check(!source.includes('remote.svg'), '移除外部 SVG 文档引用');
    check(source.includes('epub:type="footnote"') && source.includes('脚注内容') && source.includes('href="#wr-fn-1"'), '脚注正文与来回链接保留');
    const opf = strFromU8(files['EPUB/book.opf']!);
    check(/href="ch1.xhtml"[^>]*properties="svg"/.test(opf), 'manifest 声明内嵌 SVG');
    check(opf.includes('idref="ch1"') && opf.includes('idref="ch2"') && opf.indexOf('idref="ch1"') < opf.indexOf('idref="ch2"'), 'spine 保留章节顺序');
    check(calls.filter(url => url === shared).length === 1, '正文图片与 SVG 在多章中共享缓存');
    const styleName = Object.keys(files).find(name => name.endsWith('.css'))!;
    const before = strFromU8(files[styleName]!);
    check(!before.includes('shared.png') && !before.includes('repair.png') && before.includes('background-image: none'),
      'CSS 背景图主动移除，保留正常排版样式');
    check(before.includes('plain-text') && !calls.some(url => url.includes('plain-text')), '引号中的 url 文字不作为资源下载');
    check(!/^\s*@(import\b|font-face\s*\{)/mi.test(before), '不支持的字体和样式导入安全移除');
    check(epub.issues.filter(issue => issue.kind === 'resource').length === 4, '字体、导入、不支持 SVG 与外部引用均进入资源提示');
    check(epub.issues.filter(issue => issue.kind === 'resource').every(issue => !issue.retry), '不支持的资源不会显示无效重试操作');
    const missing = epub.issues.find(issue => issue.source === repair);
    check(!!missing?.retry && !missing.repaired && calls.filter(url => url === repair).length === 1,
      '真实正文图片失败仍提示且可单独重试');
    await missing!.retry!();
    const repaired = unpack();
    const after = strFromU8(repaired['EPUB/ch1.xhtml']!);
    check(missing!.repaired && after.includes('src="images/2.png"'), '补回的正文图片反映在重新构建的章节中');
    check(!!repaired['EPUB/images/2.png'] && strFromU8(repaired['EPUB/book.opf']!).includes('href="images/2.png"'), '修复图片字节与 manifest 同时入包');

    const decorationOnly = new Epub();
    const callsBeforeDecoration = calls.length;
    const decorationCss = `.copyright-basemap {background-image:url('../Images/bq.jpg');background-size:cover}
      .bgimg-1 {background-image:url('../Images/bq.jpg')}
      .responsive {background-image:image-set("https://res.weread.qq.com/set-decoration.png" 1x)}`;
    for (let index = 0; index < 33; index++) {
      await decorationOnly.add('章节 ' + index,
        '<p class="bgimg-1" style="background-image:url(../Images/bq.jpg);color:rgb(1,2,3)">需要保留的正文</p>',
        decorationCss, signal);
    }
    check(calls.length === callsBeforeDecoration, '33 章重复的 CSS 背景引用完全不发出下载请求');
    check(decorationOnly.issues.length === 0, '同一背景图不再产生 66 条缺图误报');
    const decorationFiles = unzipSync(decorationOnly.build(book, signal));
    const decorationChapter = strFromU8(decorationFiles['EPUB/ch1.xhtml']!);
    check(decorationChapter.includes('需要保留的正文') && decorationChapter.includes('rgb(1, 2, 3)') &&
      !decorationChapter.includes('bq.jpg'), '忽略行内背景图片，同时保留正文及其他文字样式');
    const decorationStyles = Object.entries(decorationFiles).filter(([name]) => name.endsWith('.css'))
      .map(([, bytes]) => strFromU8(bytes)).join('\n');
    check(!decorationStyles.includes('set-decoration.png'), 'image-set 背景也不会残留外部图片地址');

    const coverUrl = 'https://res.weread.qq.com/book-cover.png';
    const coverBook = { bookId: 'cover-fixture', title: '封面检查', cover: coverUrl };
    const covered = new Epub(coverUrl);
    await covered.add('封面', '<h1 class="frontCover"><img src="../Images/device_phone_frontcover.jpg" alt="封面" /></h1>', '', signal);
    await covered.loadCover(coverBook, signal);
    const coverFiles = unzipSync(covered.build(coverBook, signal));
    const coverPage = new DOMParser().parseFromString(strFromU8(coverFiles['EPUB/ch1.xhtml']!), 'application/xhtml+xml');
    const coverManifest = strFromU8(coverFiles['EPUB/book.opf']!);
    const coverPath = coverPage.querySelector('img')?.getAttribute('src');
    check(!coverPage.querySelector('parsererror') && !!coverPath && !!coverFiles['EPUB/' + coverPath], '封面章节使用真实封面图片且图片已入包');
    check(coverManifest.includes(`href="${coverPath}" media-type="image/png" properties="cover-image"`), '封面章节与 EPUB 封面元数据引用同一图片');
    check(calls.filter(url => url === coverUrl).length === 1 && !calls.some(url => url.includes('device_phone_frontcover')), '占位封面不发出 404 请求，真实封面只获取一次');
    check(covered.issues.length === 0, '成功替换封面后不误报缺图');
    const relativeCover = new Epub(coverUrl);
    const coverMarkup = '<img src="../Images/cover.jpg" alt="封面" />';
    const beforeCover = calls.length;
    await relativeCover.add('封面', coverMarkup, '', signal);
    await relativeCover.loadCover(coverBook, signal);
    const relativeFiles = unzipSync(relativeCover.build(coverBook, signal));
    check(!relativeCover.issues.length && calls.length === beforeCover + 1 && calls[beforeCover] === coverUrl,
      '封面章节的 ../Images/cover.jpg 直接复用书籍封面，只请求一次');
    check(strFromU8(relativeFiles['EPUB/ch1.xhtml']!).includes('src="images/1.png"') &&
      !!relativeFiles['EPUB/images/1.png'] && strFromU8(relativeFiles['EPUB/book.opf']!).includes('properties="cover-image"'),
      '相对路径封面写入章节与封面元数据');
    const otherCover = new Epub(coverUrl);
    await otherCover.add('正文', coverMarkup, '', signal);
    check(otherCover.issues[0]?.source === '../Images/cover.jpg', '正文同名图片保留原始资源路径');
    const retryCover = new Epub(repair);
    await retryCover.add('封面', coverMarkup, '', signal);
    const coverIssue = retryCover.issues[0];
    await coverIssue?.retry?.();
    check(coverIssue?.source === repair && !!coverIssue.repaired && calls.at(-1) === repair,
      '封面加载失败时重试真实地址并恢复章节图片');
    const coverCssPath = coverPage.querySelector('link')?.getAttribute('href');
    check(!!coverCssPath && !!coverFiles['EPUB/' + coverCssPath], '封面有独立的页面适配样式');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'width:600px;height:900px;border:0';
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    const layoutSource = strFromU8(coverFiles['EPUB/ch1.xhtml']!)
      .replace(/<link\b[^>]*\/>/, '<style>' + strFromU8(coverFiles['EPUB/' + coverCssPath]!) + '</style>')
      .replace(`src="${coverPath}"`, `src="data:image/png;base64,${png}"`);
    frame.srcdoc = layoutSource;
    document.body.append(frame);
    await loaded;
    const shownCover = frame.contentDocument!.querySelector('img')!;
    await shownCover.decode();
    const coverBounds = shownCover.getBoundingClientRect();
    check(coverBounds.width >= 599 && Math.abs(coverBounds.height - coverBounds.width) < 1,
      '小尺寸封面随页面放大并保持原始比例');
    check(Math.abs((coverBounds.left + coverBounds.right) / 2 - 300) < 1, '封面在页面中水平居中');
    frame.style.width = '320px';
    check(shownCover.getBoundingClientRect().width <= 320 && shownCover.getBoundingClientRect().width >= 319,
      '窄页面封面自动缩放且不横向溢出');
    frame.remove();
    const unavailable = new Epub();
    await unavailable.add('封面', '<h1><img src="../Images/device_phone_frontcover.jpg" alt="封面" /></h1>', '', signal);
    check(unavailable.issues.length === 1 && unavailable.issues[0]!.reason.includes('未提供可用的封面'), '未提供真实封面时仍保留明确缺图提示');
    const mixed = new Epub(coverUrl);
    await mixed.add('正文', '<p>需要保留的正文</p><img src="../Images/device_phone_frontcover.jpg" />', '', signal);
    check(strFromU8(unzipSync(mixed.build(coverBook, signal))['EPUB/ch1.xhtml']!).includes('需要保留的正文'),
      '封面占位图与正文混排时不替换整章内容');
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    mountPill(root);
    document.body.append(host);
    const reader = document.createElement('div');
    reader.className = 'readerContent';
    reader.innerHTML = '<div class="app_content" style="background:#1c1c1d"></div>';
    document.body.append(reader);
    const start = root.querySelector<HTMLButtonElement>('.start')!;
    start.hidden = false;
    syncReaderTheme(host);
    await Promise.all(start.getAnimations().map(animation => animation.finished));
    check(getComputedStyle(start).backgroundColor === 'rgb(48, 52, 59)', '夜间正文背景下下载按钮显示深灰色');
    reader.firstElementChild!.setAttribute('style', 'background:white');
    syncReaderTheme(host);
    await Promise.all(start.getAnimations().map(animation => animation.finished));
    check(getComputedStyle(start).backgroundColor === 'rgb(255, 255, 255)', '阅读器切换日间模式后按钮恢复浅色');
    const removeAnchor = installCatalogAnchor();
    host.style.position = 'fixed';
    positionDownload(host);
    check(!start.getClientRects().length, '目录未挂载时不显示临时下载入口');
    const controls = document.createElement('div');
    controls.className = 'readerControls';
    controls.style.cssText = 'position:fixed;right:100px;top:160px';
    controls.innerHTML = '<div style="margin-bottom:24px"><div class="readerControls_item catalog" style="width:48px;height:48px;background:#1c1c1d;box-shadow:0 4px 20px #0001"></div></div><div style="height:48px"></div>';
    document.body.append(controls);
    const catalog = controls.querySelector('.catalog')!;
    const original = catalog.getBoundingClientRect();
    positionDownload(host);
    await Promise.all(start.getAnimations().map(animation => animation.finished));
    const bounds = start.getBoundingClientRect();
    check(bounds.width === 48 && bounds.height === 48 && bounds.left === original.left &&
      original.top - bounds.bottom === 24 && catalog.getBoundingClientRect().top === original.top,
      '下载按钮与原生目录对齐，间距 24px 且不移动目录');
    check(getComputedStyle(start).backgroundColor === getComputedStyle(catalog).backgroundColor &&
      getComputedStyle(start).boxShadow === getComputedStyle(catalog).boxShadow, '下载入口沿用目录背景和阴影');
    start.dataset.tip = '重新下载';
    start.focus();
    const tip = getComputedStyle(start, '::after');
    check(tip.left === '54px' && tip.fontSize === '12px' && tip.color === 'rgb(133, 140, 150)' &&
      tip.backgroundColor === 'rgba(0, 0, 0, 0)', '下载提示在图标右侧 6px 显示无底色灰字');
    start.blur();
    const infoBox = root.querySelector<HTMLElement>('#download-info')!;
    infoBox.hidden = false;
    check(infoBox.getBoundingClientRect().right < bounds.left, '详情面板向工具栏左侧展开');
    if (removeAnchor) {
      controls.style.right = '115px';
      check(start.getBoundingClientRect().left === catalog.getBoundingClientRect().left &&
        start.getBoundingClientRect().left === bounds.left - 15, '目录横移 15px 时下载按钮同帧跟随，无需轮询');
      controls.style.right = '100px';
    }
    controls.style.right = '32px';
    positionDownload(host);
    check(host.hasAttribute('data-tip-left'), '右侧空间不足时提示移到左侧');
    controls.style.top = '20px';
    positionDownload(host);
    const compact = start.getBoundingClientRect();
    check(compact.top >= 0 && compact.right <= catalog.getBoundingClientRect().left, '顶部空间不足时避开目录');
    controls.remove();
    removeAnchor?.();
    start.hidden = true;
    reader.remove();
    const pill = root.querySelector('section')!;
    pill.hidden = false;
    pill.style.width = '280px';
    pill.dataset.phase = 'retry';
    root.querySelector('strong')!.textContent = '很长的章节名称'.repeat(8) + '读取失败';
    const retry = root.querySelector<HTMLButtonElement>('.retry')!;
    retry.hidden = false;
    retry.textContent = '重试本章';
    check(pill.scrollWidth <= pill.clientWidth && retry.offsetWidth >= 48 && retry.offsetHeight < 32,
      '窄窗口长章节名保留完整重试按钮');
    retry.hidden = true;
    pill.dataset.phase = 'running';
    root.querySelector('strong')!.textContent = 'EPUB 下载中';
    let resumed = 0;
    const log = chapterLog(root, () => resumed++);
    const toggle = root.querySelector<HTMLButtonElement>('.log-toggle')!;
    const logPanel = root.querySelector<HTMLElement>('#chapter-log')!;
    const rows = () => logPanel.querySelectorAll('li');
    log.start();
    const info = { index: 7, total: 10, book: '测试书籍', title: '第七章' };
    for (let i = 1; i <= 6; i++) log.update({ ...info, index: i, title: '第' + i + '章', state: 'complete' });
    log.update({ ...info, state: 'reading', eta: '预计剩余 1 分钟' });
    check(!toggle.hidden && logPanel.hidden && !rows().length, '下载详情默认收起，不渲染隐藏的章节行');
    root.querySelector('output')!.click();
    check(!logPanel.hidden && rows().length === 6 && rows()[0]?.textContent?.includes('第七章正在下载'),
      '点击进度展开最近六章，当前章节置顶');
    const checkmark = rows()[1]!.querySelector('svg.bi-check-circle-fill');
    check(checkmark?.getBoundingClientRect().width === 14 && !rows()[0]!.querySelector('svg.bi-check-circle-fill'),
      '已完成章节使用 14px 实心对勾，下载中保留进度环');
    const bar = logPanel.querySelector('progress')!;
    check(bar.value === 6 && bar.max === 10 && logPanel.querySelector('.progress-meta')!.textContent === '已完成 6 / 10 项预计剩余 1 分钟',
      '进度条仅计入完成项，显示剩余时间');
    check(getComputedStyle(infoBox).rowGap === '0px' && getComputedStyle(logPanel).borderTopWidth === '0px' &&
      getComputedStyle(pill).boxShadow === 'none' && !logPanel.querySelector('header'),
      '展开后共用实色卡片，移除重复标题');
    check(!logPanel.querySelector('footer span')!.textContent!.includes('0 分') &&
      rows()[1]!.querySelector('.chapter-state')!.getBoundingClientRect().width === 1,
      '不足一分钟仅显示秒数，已完成状态不占用标题列');
    for (const theme of ['dark', 'light']) {
      host.dataset.theme = theme;
      check(getComputedStyle(infoBox).backgroundColor === (theme === 'dark' ? 'rgb(48, 52, 59)' : 'rgb(255, 255, 255)') &&
        getComputedStyle(rows()[0]!).backgroundColor !== getComputedStyle(rows()[1]!).backgroundColor,
        theme + ' 模式下当前章节有独立高亮');
    }
    const closeButton = root.querySelector<HTMLButtonElement>('.close')!;
    const closeStyle = getComputedStyle(closeButton);
    const closeBox = closeButton.getBoundingClientRect();
    const cross = closeButton.querySelector('svg')!.getBoundingClientRect();
    check(closeStyle.borderRadius === '50%' && closeBox.width === closeBox.height &&
      Math.abs(closeBox.left + closeBox.width / 2 - cross.left - cross.width / 2) < 0.5 &&
      parseFloat(getComputedStyle(closeButton, '::before').left) < 0,
      '展开详情时关闭按钮保持圆形，图标居中且分隔线独立');
    log.update({ ...info, state: 'retrying' });
    log.fail('网络连接中断');
    check(rows()[0]?.textContent?.includes('网络连接中断'), '失败行保留具体原因');
    rows()[0]!.querySelector('button')!.click();
    check(resumed === 1, '失败行可触发本章重试');
    log.update({ ...info, state: 'reading' });
    log.update({ ...info, state: 'complete' });
    check(Number(bar.value) === 7 && rows()[0]?.textContent?.includes('重试 2 次后完成') && rows().length === 6, '同一行累计自动与手动重试次数');
    logPanel.querySelector('footer button')!.dispatchEvent(new MouseEvent('click'));
    check(rows().length === 7 && rows()[6]?.textContent?.includes('第1章'), '展开全部记录可回看首章');
    log.update({ ...info, index: 8, title: '<b>第八章</b>'.repeat(10), state: 'reading' });
    log.finish('cancelled');
    check(rows().length === 8 && !rows()[0]!.querySelector('b') && rows()[0]?.textContent?.includes('已取消'),
      '新章节安全显示标题，取消后停止计时并保留记录');
    logPanel.style.width = '280px';
    logPanel.style.animation = 'none';
    const chapterList = logPanel.querySelector('ol')!;
    infoBox.style.setProperty('--info-max', '250px');
    const footer = logPanel.querySelector('footer')!;
    const footerTop = footer.getBoundingClientRect().top;
    const progressTop = bar.getBoundingClientRect().top;
    chapterList.scrollTop = chapterList.scrollHeight;
    check(getComputedStyle(infoBox).overflowY === 'clip' && chapterList.scrollTop > 0 &&
      footer.getBoundingClientRect().top === footerTop && bar.getBoundingClientRect().top === progressTop &&
      footer.getBoundingClientRect().bottom <= infoBox.getBoundingClientRect().bottom &&
      rows()[7]!.getBoundingClientRect().bottom <= footerTop,
      '全部记录仅滚动章节列表，进度和底栏固定且末章可见');
    infoBox.style.removeProperty('--info-max');
    check(chapterList.scrollWidth <= chapterList.clientWidth && logPanel.scrollWidth <= logPanel.clientWidth,
      '窄窗口章节记录没有横向溢出');
    logPanel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    check(logPanel.hidden && toggle.getAttribute('aria-expanded') === 'false', 'Escape 收起详情');
    log.start();
    check(toggle.hidden && logPanel.hidden && !rows().length, '重新下载时清空上一任务的记录');
    const panel = imageDetails(root, () => {});
    const batch = root.querySelector<HTMLButtonElement>('.batch')!;
    const retries: string[] = [];
    const issues: ImageIssue[] = ['失败', '成功', '跳过'].map(name => ({
      name, location: '第一章', source: '', reason: '缺图', repaired: false,
    }));
    issues[0]!.retry = async () => { retries.push('失败'); throw new Error('连接中断'); };
    issues[1]!.retry = async () => { retries.push('成功'); issues[1]!.repaired = true; };
    const status = { label: '缺图', images: { issues, save: () => ({ label: '已保存' }) } };
    panel.set(status);
    batch.click();
    check(batch.disabled, '批量重试期间禁止重复点击');
    await new Promise(resolve => setTimeout(resolve, 0));
    check(retries.join() === '失败,成功' && !root.querySelector<HTMLButtonElement>('.save')!.disabled,
      '单张失败后继续重试，跳过不支持的资源并允许另存修复版');
    issues[1]!.repaired = false;
    batch.click();
    panel.set({ label: '' });
    await new Promise(resolve => setTimeout(resolve, 0));
    check(batch.hidden && retries.length === 3, '关闭提示后停止后续重试');
    host.remove();
    return checks;
  } finally {
    if (previous) Object.defineProperty(globalThis, 'chrome', previous);
    else Reflect.deleteProperty(globalThis, 'chrome');
  }
}

const result = { done: false, passed: 0, checks: [] as string[], error: undefined as string | undefined };
Object.assign(globalThis, { __epubResourceTest: result });
void runEpubBrowserTests().then(checks => {
  Object.assign(result, { done: true, passed: checks.length, checks });
}, error => {
  Object.assign(result, { done: true, error: error instanceof Error ? error.stack || error.message : String(error) });
});
