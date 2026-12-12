import type { DownloadStatus } from './export';
import type { ImageIssue } from './epub';

function sourceLabel(source: string) {
  if (!source) return '未提供地址';
  if (source === '章节内嵌图片') return source;
  if (!/^(?:https?:|\/)/i.test(source)) return source;
  try {
    const url = new URL(source, location.href);
    return url.host + url.pathname;
  } catch { return source; }
}

export function imageDetails(root: ShadowRoot, saved: (status: DownloadStatus) => void) {
  const label = root.querySelector('strong')!;
  const toggle = root.querySelector<HTMLButtonElement>('.inspect')!;
  const batch = root.querySelector<HTMLButtonElement>('.batch')!;
  const panel = document.createElement('section');
  panel.id = 'image-details';
  panel.hidden = true;
  panel.setAttribute('aria-label', '资源详情');
  panel.innerHTML = `<header><b>资源详情</b><button type="button" class="collapse">收起</button></header>
    <ul></ul><footer><span role="status"></span><button type="button" class="save">下载修复版 EPUB</button></footer>`;
  root.querySelector('#download-info')!.append(panel);
  const list = panel.querySelector('ul')!;
  const note = panel.querySelector('[role=status]')!;
  const save = panel.querySelector<HTMLButtonElement>('.save')!;
  const collapse = panel.querySelector<HTMLButtonElement>('.collapse')!;
  let session: DownloadStatus['images'];
  let savedCount = 0;
  let batchProgress = '';
  let pending: ImageIssue | undefined;

  function updateActions() {
    if (!session) return;
    batch.hidden = !batchProgress && !session.issues.some(issue => !issue.repaired && issue.retry);
    batch.disabled = !!pending;
    batch.textContent = batchProgress || '全部重试';
    const repaired = session.issues.filter(issue => issue.repaired).length;
    const dirty = repaired > savedCount;
    const missing = session.issues.filter(issue => !issue.repaired && issue.kind !== 'resource').length;
    if (missing) label.textContent = '有 ' + missing + ' 张插图缺失';
    else if (dirty) label.textContent = '插图已补回';
    toggle.textContent = dirty ? `已补回 ${repaired - savedCount} 处 · 待下载修复版` : '查看资源详情 ›';
    note.textContent = batchProgress || (dirty ? `已补回 ${repaired - savedCount} 处，可下载新版文件` : '');
    save.disabled = !dirty || !!pending;
    list.querySelectorAll('button').forEach((button, index) => {
      const issue = session!.issues[index]!;
      button.closest('li')!.querySelector('.reason')!.textContent = issue.repaired ? '' : issue.reason;
      button.disabled = !!pending || issue.repaired || !issue.retry;
      button.textContent = issue === pending ? '重试中…' : issue.repaired ? '已补回' : issue.retry ? '重试这张图' : '暂不支持';
    });
  }

  function populate() {
    const current = session;
    if (!current || list.childElementCount) return;
    for (const issue of current.issues) {
      const row = document.createElement('li');
      row.innerHTML = `<b></b><span class="image-name"></span><span class="source"></span>
        <div class="issue-actions"><span class="reason"></span><button type="button"></button></div>`;
      row.querySelector('b')!.textContent = issue.location;
      row.querySelector('.image-name')!.textContent = issue.name;
      row.querySelector('.source')!.textContent = sourceLabel(issue.source);
      const button = row.querySelector('button')!;
      button.onclick = () => void retryIssues([issue], false);
      list.append(row);
    }
    updateActions();
  }

  async function retryIssues(issues: ImageIssue[], all: boolean) {
    const current = session;
    if (!current || pending) return;
    const queue = issues.filter(issue => !issue.repaired && issue.retry);
    if (all) expand(true);
    for (const [index, issue] of queue.entries()) {
      pending = issue;
      batchProgress = all ? '重试中 ' + (index + 1) + '/' + queue.length : '';
      updateActions();
      try { await issue.retry!(); }
      catch (error) { issue.reason = error instanceof Error ? error.message : '重试失败'; }
      if (session !== current) return;
    }
    pending = undefined;
    batchProgress = '';
    updateActions();
    if (!panel.hidden) (save.disabled ? collapse : save).focus();
  }
  batch.onclick = () => { if (session) void retryIssues(session.issues, true); };

  function expand(open: boolean) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      populate();
      collapse.focus();
    } else toggle.focus();
  }

  toggle.onclick = () => expand(panel.hidden);
  collapse.onclick = () => expand(false);
  panel.onkeydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); expand(false); }
  };
  save.onclick = () => {
    if (!session || pending || save.disabled) return;
    try { saved(session.save()); }
    catch (error) { note.textContent = error instanceof Error ? error.message : '生成修复版失败，请重试'; }
  };
  return {
    toggle,
    collapse() { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); },
    set(status: DownloadStatus) {
      if (!session && !status.images) return;
      session = status.images;
      pending = undefined;
      batchProgress = '';
      batch.hidden = true;
      list.replaceChildren();
      panel.hidden = true;
      toggle.hidden = !session;
      toggle.setAttribute('aria-expanded', 'false');
      savedCount = session?.issues.filter(issue => issue.repaired).length ?? 0;
      if (session) updateActions();
      toggle.title = status.detail || '';
    },
  };
}
