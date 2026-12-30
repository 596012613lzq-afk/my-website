# 老头电视 · 播放源备份

备份时间：2026-12-30
来源：iptv-org 公开频道列表（https://github.com/iptv-org/iptv）

## 文件说明

| 文件 | 原始地址 | 条目 |
|---|---|---|
| 国内频道-165台.m3u | https://iptv-org.github.io/iptv/countries/cn.m3u | 165 个台（含港台/地方台） |
| 中文频道.m3u | https://iptv-org.github.io/iptv/languages/zho.m3u | 中文语言频道合集 |
| 全量-全部国家.m3u | https://iptv-org.github.io/iptv/index.m3u | 11136 条，各国频道 |
| 老头精选-24台.m3u | 由上面国内频道整理 | CCTV-1～17、4K + 主要卫视，中文台名，逐个验活 |
| 老头精选-不用小云朵-8台.m3u | 同上筛选 | 不开小云朵（WARP）也能通的 8 个台 |
| 精简-国内频道-132条.m3u | 同上去重 | 原始 165 条去重、去掉地区限制/非 24 小时标记 |
| 频道页面.html | 本地生成 | 频道按钮页，配合局域网静态服务用 |

## 备注

- 2026-12-30 实测：在国内直连情况下 43 个候选台通过 8 个；开启小云朵（WARP）后通过 25 个。
  说明这类"国内台"多数实际托管在境外，需要代理出口才能出画面。
- 节目单（EPG）：https://epg.pw/xmltv/epg_CN.xml （XML，不是 m3u，TCL 浏览器 IPTV 播放器没有导入入口）
- 公开列表随时可能失效，建议每月重新下载更新一次。
