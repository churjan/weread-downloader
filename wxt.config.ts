import { defineConfig } from 'wxt';
import { hostPermissions } from './lib/hosts';

export default defineConfig({
  manifest: {
    name: '微信读书下载',
    minimum_chrome_version: '116',
    description: '微信读书网页版下载插件，自动识别书籍格式，支持一键下载 EPUB、TXT 或平台提供的原版 PDF。',
    icons: {
      16: 'icons/16.png',
      32: 'icons/32.png',
      48: 'icons/48.png',
      128: 'icons/128.png',
    },
    action: {
      default_title: '微信读书下载',
      default_icon: {
        16: 'icons/16.png',
        32: 'icons/32.png',
        48: 'icons/48.png',
        128: 'icons/128.png',
      },
    },
    permissions: ['downloads', 'storage'],
    host_permissions: hostPermissions,
  },
});
