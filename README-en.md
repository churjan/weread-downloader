<p align="center">
  <img src="public/icons/128.png" width="72" height="72" alt="WeRead Downloader">
</p>

<h1 align="center">WeRead Downloader</h1>

<p align="center">
  <strong>This Chrome extension automatically detects the book format on WeRead. Download an EPUB, a TXT file, or the original PDF provided by WeRead with one click.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome_Extension-4285F4?style=flat&amp;logo=googlechrome&amp;logoColor=white" alt="Chrome Extension">
  <img src="https://img.shields.io/badge/Manifest_V3-3B82F6?style=flat" alt="Manifest V3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22A06B?style=flat" alt="MIT License"></a>
</p>

<p align="center"><a href="README.md">简体中文</a> · English</p>

<p align="center">
  <img src="docs/images/button-states.webp" width="896" alt="Download controls, chapter progress, retry options, and download status in light and dark modes">
</p>

## Installation

1. Use **Chrome 116+**. Download the extension ZIP from the [release assets](https://github.com/churjan/weread-downloader/releases). Skip the **Source code** archives.
2. Extract the ZIP to a permanent folder. Open `chrome://extensions/` and enable **Developer mode** in the upper right.
3. Click **Load unpacked** and select the folder containing `manifest.json`. Keep the folder in place after installation.

**To update**, extract the new ZIP over the existing folder, click **Reload** on the extension card, then refresh the WeRead tab.

## Download a book

Sign in to [WeRead](https://weread.qq.com/), open a book, and click the **download icon** above the table of contents in the right toolbar. Keep the reading tab open until the download finishes.

> The screenshots show v1.1.0 with sample data. In v1.0.0, click “下载本书” (Download this book) in the lower-right corner of the reading page.

- **Check progress.** Click the blue progress ring. For EPUB and TXT, the panel shows the estimated time remaining, chapter timings, and retries for the last six chapters. Click “全部记录” (All records) to see every chapter in this download.
- **Collapse or cancel.** Click the chevron to collapse the chapter list or click outside the panel to hide it. The download continues. To cancel, click × in the upper-right corner of the panel.
- **Retry a chapter.** If automatic retries fail, click “重试本章” (Retry chapter) to resume from that chapter.
- **Download again.** The extension stores download history locally in your browser. Reopen a book and click “重新下载” (Download again) to download another copy.

## Restore missing EPUB images

Click “全部重试” (Retry all) or open “查看资源详情” (Resource details) to retry individual images. Once images are restored, click **“下载修复版 EPUB” (Download repaired EPUB)** to save a new file. The original download stays unchanged.

<p align="center">
  <img src="docs/images/repair-epub.webp" width="896" alt="Retrying missing images on the left and saving a repaired EPUB on the right">
</p>

## Notes

- Available content depends on your account's reading access and the resources WeRead provides. Original PDFs are available only for books that WeRead offers in that format.
- “已提交下载” means the extension has handed the file to your browser. Check your browser's downloads to confirm it was saved.

## License

[MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
