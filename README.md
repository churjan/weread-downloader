<p align="center">
  <img src="public/icons/128.png" width="72" height="72" alt="微信读书下载">
</p>

<h1 align="center">微信读书下载</h1>

<p align="center">
  <strong>微信读书网页版下载插件，自动识别书籍格式，支持一键下载 EPUB、TXT 或平台提供的原版 PDF。</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome_Extension-4285F4?style=flat&amp;logo=googlechrome&amp;logoColor=white" alt="Chrome Extension">
  <img src="https://img.shields.io/badge/Manifest_V3-3B82F6?style=flat" alt="Manifest V3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22A06B?style=flat" alt="MIT License"></a>
</p>

<p align="center">简体中文 · <a href="README-en.md">English</a></p>

<p align="center">
  <img src="docs/images/button-states.webp" width="896" alt="浅色和深色模式下的下载入口、章节进度、失败重试和下载提示">
</p>

## 安装

1. 使用 **Chrome 116+**，前往 [Releases](https://github.com/churjan/weread-downloader/releases) 下载附件中的扩展 ZIP，跳过 **Source code** 源码包。
2. 将 ZIP 解压到固定目录。打开 `chrome://extensions/`，开启右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。安装后请保留该文件夹。

**更新扩展**时，将新版解压到原目录，点击扩展卡片上的「重新加载」，再刷新微信读书页面。

## 下载书籍

登录 [微信读书](https://weread.qq.com/) 并打开一本书，点击右侧工具栏「目录」上方的**下载图标**。下载期间请保持阅读页打开。

> 截图展示 v1.1.0 的界面，使用示例数据。使用 v1.0.0 时，请在阅读页右下角点击「下载本书」。

- 点击**蓝色进度环**查看下载进度。下载 EPUB 或 TXT 时，面板会显示预计剩余时间、最近 6 章的耗时和重试情况。点击「全部记录」可查看本次下载的所有章节。
- 点击箭头收起章节列表，或点击面板外部隐藏面板，下载会继续。要**取消下载**，请点击面板右上角的 ×。
- 如果自动重试后仍无法读取章节，点击「重试本章」即可继续。
- 下载记录仅保存在当前浏览器中。再次打开同一本书时，点击「重新下载」即可再下载一份。

## 修复 EPUB 缺图

看到缺图提示时，点击「全部重试」，或打开「查看资源详情」逐张重试。补回插图后，点击「**下载修复版 EPUB**」另存新文件。已下载的原文件不会自动更新。

<p align="center">
  <img src="docs/images/repair-epub.webp" width="896" alt="左侧为插图请求超时和重试入口，右侧为补回插图后另存修复版 EPUB">
</p>

## 注意事项

- 可下载的内容取决于账号的阅读权限和平台提供的资源。仅当平台提供原版 PDF 时才能下载该格式。
- 「已提交下载」表示文件已交给浏览器。请在浏览器下载记录中确认保存结果。

## 许可

[MIT](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
