import checkIcon from 'bootstrap-icons/icons/check-circle-fill.svg?raw';
import type { DownloadStatus } from './export';

type Chapter = NonNullable<DownloadStatus['chapter']>;
type RecordItem = {
  index: number;
  title: string;
  state: Chapter['state'] | 'failed' | 'cancelled';
  started: number;
  ended?: number;
  retries: number;
  error?: string;
};

export function chapterLog(root: ShadowRoot, retry: () => void) {
  const toggle = root.querySelector<HTMLButtonElement>('.log-toggle')!;
  const panel = document.createElement('section');
  panel.id = 'chapter-log';
  panel.hidden = true;
  panel.setAttribute('aria-label', '下载详情');
  panel.innerHTML = `<div class="book-title"></div>
    <progress aria-label="章节下载进度"></progress>
    <div class="progress-meta"><span></span><span></span></div>
    <ol tabindex="0" aria-label="章节记录"></ol>
    <footer><span></span><button type="button">全部记录</button></footer>`;
  root.querySelector('#download-info')!.append(panel);
  const progress = panel.querySelector('progress')!;
  const completed = panel.querySelector('.progress-meta span')!;
  const eta = panel.querySelector('.progress-meta span:last-child')!;
  const more = panel.querySelector('footer button') as HTMLButtonElement;
  const elapsed = panel.querySelector('footer span')!;
  const list = panel.querySelector('ol')!;
  const book = panel.querySelector<HTMLElement>('.book-title')!;
  const records: RecordItem[] = [];
  let started = 0;
  let ended: number | undefined;
  let timer: number | undefined;
  let all = false;

  function tick() {
    const now = performance.now();
    const seconds = Math.floor(((ended ?? now) - started) / 1000);
    const minutes = Math.floor(seconds / 60);
    elapsed.textContent = '已用时 ' + (minutes ? minutes + ' 分 ' : '') + seconds % 60 + ' 秒';
    const current = records.at(-1);
    const time = list.firstElementChild?.querySelector('time');
    if (current && time) time.textContent = duration(current, now);
  }

  function duration(item: RecordItem, now: number) {
    return (((item.ended ?? now) - item.started) / 1000).toFixed(1) + ' 秒';
  }

  function row(item: RecordItem) {
    const li = document.createElement('li');
    li.dataset.index = String(item.index);
    li.dataset.state = item.state;
    li.innerHTML = '<i aria-hidden="true"></i><span class="chapter-name"></span><span class="chapter-state"></span><time></time>';
    if (item.state === 'complete') li.querySelector('i')!.innerHTML = checkIcon;
    const name = li.querySelector('.chapter-name')!;
    name.textContent = item.title;
    li.title = '第 ' + item.index + ' 章 · ' + item.title;
    const state = li.querySelector('.chapter-state')!;
    const count = item.retries;
    state.textContent = {
      reading: count ? '重试中' : '正在下载',
      retrying: '自动重试 ' + count + ' 次',
      complete: count ? '重试 ' + count + ' 次后完成' : '已完成',
      failed: '读取失败',
      cancelled: '已取消',
    }[item.state];
    if (!count && (item.state === 'reading' || item.state === 'complete')) state.classList.add('sr-only');
    if (count && item.state === 'complete') state.classList.add('recovered');
    li.querySelector('time')!.textContent = duration(item, performance.now());
    if (item.state === 'failed') {
      const error = document.createElement('div');
      error.className = 'chapter-error';
      error.textContent = item.error || '读取失败';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '重试本章';
      button.onclick = () => { toggle.focus(); retry(); };
      error.append(button);
      li.append(error);
    }
    return li;
  }

  function render(rebuild = false) {
    if (panel.hidden) return;
    const latest = records.at(-1);
    if (!latest) return;
    if (rebuild) {
      list.replaceChildren(...records.slice(all ? 0 : -6).reverse().map(row));
      list.scrollTop = 0;
    } else if (list.firstElementChild?.getAttribute('data-index') !== String(latest.index)) {
      const atTop = list.scrollTop === 0;
      list.prepend(row(latest));
      if (atTop) list.scrollTop = 0;
      if (!all && list.childElementCount > 6) list.lastElementChild?.remove();
    } else {
      list.firstElementChild?.replaceWith(row(latest));
    }
    more.hidden = records.length <= 6;
    more.textContent = all ? '仅看最近 6 章' : '全部记录';
    tick();
  }

  function expand(open: boolean) {
    window.clearInterval(timer);
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = toggle.ariaLabel = open ? '收起下载详情' : '查看下载详情';
    if (open) {
      render(true);
      if (ended === undefined) timer = window.setInterval(tick, 500);
      toggle.focus();
    } else {
      list.replaceChildren();
      all = false;
    }
  }

  function close() { expand(false); toggle.focus(); }
  toggle.onclick = () => expand(panel.hidden);
  root.querySelector<HTMLElement>('.pill')!.addEventListener('click', event => {
    if (toggle.hidden || !(event.target instanceof Element) || event.target.closest('button')) return;
    if (panel.hidden) expand(true);
    else close();
  });
  more.onclick = () => { all = !all; render(true); };
  panel.onkeydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  };

  function clear() {
    expand(false);
    records.length = 0;
    toggle.hidden = true;
    book.textContent = '';
    ended = undefined;
  }

  return {
    clear,
    collapse() { if (!panel.hidden) expand(false); },
    start() { clear(); started = performance.now(); },
    update(ch: Chapter) {
      progress.max = ch.total;
      progress.value = ch.index - Number(ch.state !== 'complete');
      completed.textContent = '已完成 ' + progress.value + ' / ' + ch.total + ' 项';
      eta.textContent = ch.eta || '';

      let item = records.at(-1);
      if (!item || item.index !== ch.index) {
        item = { index: ch.index, title: ch.title, state: ch.state, retries: 0, started: performance.now() };
        records.push(item);
        if (toggle.hidden) {
          book.title = book.textContent = '《' + ch.book + '》';
          toggle.hidden = false;
        }
      }
      if (item.state === 'failed' && item.ended !== undefined) {
        // Do not charge the time waiting for a manual retry to this chapter.
        item.started += performance.now() - item.ended;
      }
      if (ch.state === 'retrying' || item.state === 'failed') item.retries++;
      item.state = ch.state;
      item.ended = ch.state === 'complete' ? performance.now() : undefined;
      render();
    },
    fail(message: string) {
      eta.textContent = '';
      const item = records.at(-1);
      if (!item) return;
      item.state = 'failed';
      list.scrollTop = 0;
      item.error = message;
      item.ended = performance.now();
      render();
    },
    finish(phase: 'done' | 'failed' | 'cancelled') {
      eta.textContent = '';
      ended = performance.now();
      window.clearInterval(timer);
      const item = records.at(-1);
      if (item && item.state !== 'complete' && phase === 'cancelled') {
        item.state = 'cancelled';
        item.ended = ended;
      }
      render();
    },
  };
}
