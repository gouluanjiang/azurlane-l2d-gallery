<div align="center">

<img src="desktop/icon.png" width="96" alt="">

# 碧蓝航线 L2D 图鉴

**翻看高清原图，一键试玩 Live2D：《碧蓝航线》全部 L2D 皮肤的本地图鉴。**

[![最新版本](https://img.shields.io/github/v/release/gouluanjiang/azurlane-l2d-gallery?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC)](https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/latest)
![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%20x64%20%7C%20macOS-blue)
[![收录](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fgouluanjiang%2Fazurlane-l2d-gallery%2Fmain%2Fdata%2Fcatalog.json&query=%24.skins.length&label=%E6%94%B6%E5%BD%95&suffix=%20%E6%AC%BE&color=ff69b4)](data/catalog.json)
[![资料更新至](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fgouluanjiang%2Fazurlane-l2d-gallery%2Fmain%2Fdata%2Fcatalog.json&query=%24.updatedTo&label=%E8%B5%84%E6%96%99%E6%9B%B4%E6%96%B0%E8%87%B3&color=2f8f86)](https://github.com/gouluanjiang/azurlane-l2d-gallery/actions/workflows/update.yml)
[![CI](https://github.com/gouluanjiang/azurlane-l2d-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/gouluanjiang/azurlane-l2d-gallery/actions/workflows/ci.yml)
[![自动收录](https://github.com/gouluanjiang/azurlane-l2d-gallery/actions/workflows/update.yml/badge.svg)](https://github.com/gouluanjiang/azurlane-l2d-gallery/actions/workflows/update.yml)

**[下载 Windows 版](https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/latest)** · [Mac 桌面版](#mac-桌面版) · [快速开始](#快速开始) · [使用教程](#使用教程) · [常见问题](#常见问题) · [问题反馈](https://github.com/gouluanjiang/azurlane-l2d-gallery/issues/new/choose)

</div>

收录《碧蓝航线》2017 年至今的全部 L2D、L2D+ 与双形态换装。原图保存在你的电脑上，离线也能看；想知道一款皮肤怎么玩，直接进试玩台点人物、播动作、听语音。新皮肤由云端每周自动收录，程序启动时自动同步。

> [!NOTE]
> 仓库只保存代码和皮肤目录，**不包含任何游戏图片**。原图由程序从公开来源逐张下载到你的电脑并校验；页面上的截图挂在[发行页](https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/tag/v1.8.1)。试玩台的在线模型由 [l2d.su](https://l2d.su/) 提供，需要联网。

## 目录

- [亮点](#亮点)
- [快速开始](#快速开始)
- [使用教程](#使用教程)
  - [浏览图鉴](#浏览图鉴) · [铺满视图](#铺满视图) · [全屏看原图](#全屏看原图) · [试玩台](#试玩台) · [收藏](#收藏) · [更新与设置](#更新与设置) · [键盘快捷键](#键盘快捷键)
- [自动更新](#自动更新)
- [收录范围](#收录范围)
- [常见问题](#常见问题)
- [使用须知](#使用须知)
- [隐私与数据](#隐私与数据)
- [开发](#开发)
- [维护状态](#维护状态)
- [致谢](#致谢) · [免责声明](#免责声明)

## 亮点

- **全部 L2D 皮肤一屏浏览：** 从 2017 年爱宕「盛夏进行曲」到最新一期，原图铺满卡片，最新的排在最前。
- **高清原图离线可看：** 每张原图都下载到本机并核对校验值，全屏查看时可以缩放、拖动、左右翻页。
- **一键进入试玩：** 在线 Live2D 模型和图鉴在同一个窗口，点人物、播动作、听语音；回到图鉴时模型保留，随时继续。
- **双形态皮肤：** 可以在 Live2D 和 Spine 动态立绘之间切换。
- **新皮肤自动出现：** 云端每周两次核对官方公告和 WIKI，程序启动时自动同步并为新皮肤查找试玩模型。
- **键盘也能全程操作：** 搜索、选卡片、看原图、试玩、收藏都有快捷键。

## 快速开始

### Mac 桌面版

在 Mac 上安装 [Node.js](https://nodejs.org/) 22.12 或更高版本（推荐 24），克隆仓库后在项目目录运行以下命令。

```bash
npm ci
npm run desktop:build:mac
open "dist/碧蓝航线图鉴.app"
```

应用按本机 Node.js 的架构打包，已在 Apple Silicon 上验证。构建后可将 `碧蓝航线图鉴.app` 拖到“应用程序”，以后直接双击打开。此构建使用本地临时签名，未经 Apple 公证。开发时可在 `npm ci` 后直接运行 `npm run desktop:dev`。

首次启动会自动下载并校验原图。选中皮肤后按 `P` 或点击“进入试玩”，等模型就绪后可点击人物或播放左侧的动作。试玩需要联网访问 l2d.su，已下载的原图可以离线查看。

Mac 开发模式和打包版共用 `~/Library/Application Support/azurlane-l2d-gallery/`。在“设置与更新 → 图鉴数据文件夹”中可以打开它。皮肤目录和在线模型映射会自动检查。应用本身升级时，请退出应用，用新版源码重新构建并替换 `.app`，原图、收藏和设置都会保留。

### Windows 便携版

1. 到 [Releases](https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/latest) 下载 `azurlane-l2d-gallery-<版本>-win-x64.zip`（约 150 MB）。
2. 解压到普通文件夹，例如 `D:\碧蓝航线图鉴`。不要放进 `C:\Program Files` 这类需要管理员权限的位置。
3. 双击 **`碧蓝航线图鉴.exe`**。首次启动会自动下载并校验全部原图（约 170 MB，网速正常时一两分钟）。最新皮肤的原图先下载，几十张后首屏就能看到图。

> [!TIP]
> 下载中途断网也没关系：已下载的图片会保留，下次启动或点“检查更新”会接着补。

**升级程序**　从 1.8.7 起，点右上角的「新版本」或「设置与更新 → 程序更新 → 检查新版」。选择「下载更新」，确认「下载并重启」即可。下载过程中可以取消。程序会校验发行包，只替换启动器和 `.desktop`，保留皮肤目录、图片、收藏、设置和笔记。

还在使用 1.8.6 或更早版本时，请先关闭图鉴，下载并解压最新版。把里面的 `碧蓝航线图鉴.exe` 和 `.desktop` 一起复制到原图鉴文件夹，替换同名文件即可。请保留原来的 `data`、`assets` 和 `.desktop-data`。以后可直接在程序里升级。

**运行环境：** Windows 10/11 x64。试玩、同步和检查需要联网；已下载的图片离线可用。

## 使用教程

### 浏览图鉴

打开程序就是图鉴首页：左边是全部皮肤的卡片，右边是当前选中皮肤的大图。

<p align="center"><img src="https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/download/v1.8.1/screenshot-gallery.jpg" alt="图鉴首页：左边是全部皮肤，右边是选中皮肤的大图和进入试玩" width="820"></p>

| 想做什么 | 怎么做 |
| --- | --- |
| 找一款皮肤 | 按 `/` 跳到搜索框。角色名和皮肤名可分成多个关键词，用空格分隔，顺序不限。按 `Enter` 看第一张原图，按 `↓` 选中第一张卡片 |
| 只看最近上线的 / 收藏的 | 点搜索框旁的“新上线”或“收藏”；近两个月上线的卡片带 NEW 标记 |
| 按类型、年份筛选，或改排序 | 点“筛选”，选 L2D / L2D+ / 双形态、年份，或改成从早到晚、按角色名；几项可以叠加，生效的条件显示在网格上方，点 × 取消 |
| 查看一款皮肤 | 单击卡片，右侧出现大图、类型和上线日期。窄屏下单击直接看原图 |
| 进入试玩 | 点右侧的“进入试玩”，或把鼠标移到卡片上点 ▶ |
| 搜玩法视频 | 点右侧的“玩法视频”，在浏览器里搜索这款皮肤的 Bilibili 玩法视频 |

筛选条件、视图、选中的皮肤和滚动位置会保留到下次打开。

### 铺满视图

只想翻图时，点右上角的“铺满”（或按 `W`）：右栏收起，原图占满整个窗口。名字和收藏、试玩按钮在鼠标移上去时才出现，单击卡片直接全屏看原图。再点“标准”回到两栏。

<p align="center"><img src="https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/download/v1.8.1/screenshot-wide.jpg" alt="铺满视图：原图占满窗口" width="820"></p>

### 全屏看原图

双击卡片、点右侧大图，或在铺满视图里单击卡片，原图会从卡片的位置放大到全屏。

<p align="center"><img src="https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/download/v1.8.1/screenshot-viewer.jpg" alt="全屏看原图" width="820"></p>

| 操作 | 鼠标 | 键盘 |
| --- | --- | --- |
| 上一款 / 下一款 | 两侧的 ‹ › | `←` `→` |
| 缩放 | 滚轮跟随指针缩放，也可双指捏合或点底部的 − ＋ | `+` `-` |
| 适应窗口 / 原始大小 | 双击图片切换 | `0` / `1` |
| 移动放大后的图片 | 按住拖动。调整窗口时会尽量保留放大倍数和画面中心 | |
| 收藏、进入试玩、搜玩法视频 | 底部工具条 | `F` / `P` |
| 返回图鉴 | 左上角的 ← | `Esc` |

### 试玩台

在线 Live2D 模型：点人物的头部、身体等位置触发互动，或在左侧的“动作”列表里直接播放，能听到语音、看到台词。

<p align="center"><img src="https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/download/v1.8.1/screenshot-tryout.jpg" alt="试玩台：在线 Live2D 模型和动作列表" width="820"></p>

1. **进入：** 在图鉴里点“进入试玩”或卡片上的 ▶。
2. **等待加载：** 顶部状态显示“可以开始试玩”就好了，一般 5～15 秒，取决于网络。网站偶尔卡住时，程序会自动重新载入。
3. **互动：** 点模型，或在左侧动作列表里播放。不知道点哪里时，点工具栏的“搜玩法视频”。
4. **换皮肤：** 点左上角的皮肤名，可以组合搜索角色名和皮肤名（按回车直接玩第一个可试玩结果）、按年份找、只看收藏，最近玩过的排在最上面；工具栏的 ‹ › 直接换上一款、下一款。
5. **双形态皮肤：** 皮肤名旁边会多一个“Live2D / Spine 动态立绘”切换。
6. **回到图鉴：** 点左上角的 ←（或按 `Esc`）。模型不会关掉，图鉴右上角会出现“继续试玩”，点它马上回来，不用重新加载。

右上角的工具栏从左到右是：上一款、下一款、收藏、静音、收起动作栏、画面锐化、重新载入、搜玩法视频、在浏览器打开。鼠标停在图标上会显示名称。

#### 收起动作栏

点工具栏的“收起动作栏”，左侧的动作 / 参数 / 部件栏会收起来，模型占满宽度；再点一次展开。这个选择会记在本机。

<p align="center"><img src="https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/download/v1.8.1/screenshot-tryout-collapsed.jpg" alt="试玩台收起动作栏后，模型占满宽度" width="820"></p>

窗口最大化时，模型上方 l2d.su 的那一行工具条（背景、全屏、主题等）会自动隐藏，让模型铺满窗口；还原窗口后它会回来。

> [!NOTE]
> 动作栏和模型上方的工具条是 l2d.su 网页自己的内容，程序把它切到了网站自带的深色模式。

#### 画面锐化

觉得模型有点糊时，点工具栏的 ✦“画面锐化”，发丝、线条的边缘会清楚一些；再点一次关闭。默认关闭，选择会记在本机。它只是让边缘更分明，不会凭空增加细节，开得太强反而会出白边，所以只提供一档轻度锐化。

### 收藏

把鼠标移到卡片上点 ☆，或在右侧大图下方、全屏看原图、试玩台的工具栏里收藏；再点一次取消。点搜索框旁的“收藏”只看收藏的皮肤，试玩台的“切换皮肤”里也可以只看收藏。

在收藏列表全屏翻图时，取消当前收藏会显示下一张。取消末尾的收藏会显示上一张，列表清空后会退出全屏。

收藏保存在本机的 `.desktop-data/favorites.json`，不会上传。修改已有收藏前，程序会把上一版保存到同目录的 `favorites.json.bak`。如果收藏文件无法读取，程序会暂停写入。请先退出图鉴，保留原文件副本，确认备份内容后将其复制为 `favorites.json`，再重新打开图鉴。

### 更新与设置

平时什么都不用做，程序启动时会自动检查（见[自动更新](#自动更新)）。需要手动操作时，点右上角的设置按钮：

| 位置 | 用来做什么 |
| --- | --- |
| 设置 → 程序更新（Windows 便携版） | 查询新版，确认后下载、校验并重启 |
| 设置 → 皮肤目录 → 检查更新 | 想立刻接收云端已收录的新皮肤 |
| 设置 → 自动更新 | 关闭启动时的自动检查，或关闭自动为新皮肤查找试玩模型 |
| 设置 → 软件文件夹（Mac 上为“图鉴数据文件夹”） / 回退皮肤目录 | 打开图鉴文件夹，或恢复上一次同步前的皮肤目录。程序版本和已下载的图片保持不变 |
| 设置 → 更多 | 维护刚结束、云端还没收录时“从官方公告直接检查”；查看更新记录；快捷键一览 |
| 右上角的状态提示 | 平时不显示；正在检查、下载图片或更新失败时才出现，点它查看更新记录 |
| 右上角的“新版本 x.y.z”（Windows 便携版） | 直接打开程序更新。发行记录可从「设置 → 更多」查看 |

如果自动更新设置文件 `.desktop-data/auto-update.json` 损坏，程序会暂停自动联网检查并保留原文件。修复后请重启图鉴。

首次启动下载图片时，右上角会显示“正在下载图片 x / 总数”，下载好的图片会陆续出现在卡片上，不用等全部完成。

Mac 使用系统标题栏。Windows 可以按住顶栏的空白处拖动窗口，双击最大化。

### 键盘快捷键

| 按键 | 作用 |
| --- | --- |
| `/` 或 Mac 上的 `⌘F` | 跳到搜索框 |
| 方向键 | 在卡片之间移动。在搜索框按 `↓` 选中第一张卡片 |
| `Home` / `End` | 跳到当前列表的第一张 / 最后一张卡片，全屏看图时也可用 |
| `Enter` | 全屏看选中的原图 |
| `P` | 进入试玩 |
| `F` | 收藏 / 取消收藏 |
| `W` | 切换铺满 / 标准视图 |
| `←` `→` | 全屏看原图时翻上一款 / 下一款 |
| `+` `-` `0` `1` | 全屏看原图时放大、缩小、适应窗口、原始大小 |
| `Esc` | 返回（关闭原图、离开试玩台、关闭弹窗） |

## 自动更新

**你不用做任何事。** 新皮肤上线后，通常在下一次周三或周六的云端检查后，打开图鉴时就会自动出现，并且可以直接试玩。

| 环节 | 做什么 | 什么时候 |
| --- | --- | --- |
| 云端收录 | 读取官方维护公告正文，与 WIKI 核对角色、皮肤名、类型和原图；返场不重复收录 | 每周三、周六 北京时间 10:17 |
| 本机同步 | 下载新原图并逐张校验，全部成功才切换目录；失败时保留现有图鉴，可一键回退 | 启动后约 5 秒，最多每 12 小时一次 |
| 试玩开放 | 在后台隐藏窗口里用 l2d.su 自己的搜索查找模型，只有唯一对应才开放 | 每次启动 |
| 新版本提醒（Windows 便携版） | 查询本仓库的最新 Release，有新版本就在右上角提示 | 随本机同步一起，最多每 12 小时一次 |

本机同步和试玩查找都可以在设置里关闭。Windows 便携版关闭启动检查后仍可手动检查程序版本。补图连续失败 3 张时会暂停，恢复网络或腾出空间后再点「检查更新」即可继续。

更新 Windows 便携版程序前，请等待皮肤同步和模型核对结束，并预留约 1 GB 空间。下载或校验失败会保留原程序。安装期间请勿移动文件夹或再次启动。若新版在启动确认前退出，升级助手会尝试恢复原程序。若升级意外中断，可关闭图鉴，按上面的手动升级方式恢复两个程序文件。

<details>
<summary>查看更新流程图</summary>

**① 云端：每周三、周六 北京时间 10:17**

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
  themeVariables:
    fontSize: 16px
---
flowchart TD
  A["📢 官网维护公告"] --> C{"🔍 云端核对<br/>角色 · 皮肤名 · 类型 · 原图"}
  B["📚 WIKI 换装图鉴"] --> C
  C -->|"✅ 能证明的新皮肤"| D[("☁️ GitHub 皮肤目录")]
  C -->|"❓ 无法确认"| R["📝 待核对清单<br/>下次检查再看"]
```

**② 你的电脑：每次打开图鉴**

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
  themeVariables:
    fontSize: 16px
---
flowchart TD
  D[("☁️ GitHub 皮肤目录")] -->|"启动约 5 秒后自动同步<br/>最多每 12 小时一次"| E["🖼️ 你电脑上的图鉴<br/>下载新原图并逐张校验"]
  E -->|"新皮肤还没有试玩模型"| F{"🔎 在 l2d.su 查找<br/>同角色、同名皮肤"}
  F -->|"✅ 唯一对应"| G["🎮 自动开放试玩"]
  F -->|"❓ 找不到或不唯一"| H["📝 保持待核对<br/>3 天后再试"]
```

</details>

## 收录范围

| 项目 | 内容 |
| --- | --- |
| 换装 | 从 2017-09-08 爱宕「盛夏进行曲」起的全部 L2D、L2D+、双形态换装；当前数量和更新日期见顶部徽章，随云端收录自动增加 |
| 本地高清原图 | 每款一张，每张都核对过大小与 SHA-256 |
| 玩法视频 | 每款都可一键搜索 Bilibili 玩法视频 |
| 在线试玩 | 能在 l2d.su 上唯一对应的全部皮肤；双形态可在 Live2D 与 Spine 动态立绘之间切换 |

收录范围与 [WIKI 换装图鉴](https://wiki.biligame.com/blhx/%E6%8D%A2%E8%A3%85%E5%9B%BE%E9%89%B4)中的 L2D、L2D+、双形态换装逐条对应。

## 常见问题

<details>
<summary><b>某款皮肤显示“待核对”，不能试玩？</b></summary>

说明程序没能在 l2d.su 上找到唯一对应的模型：可能网站还没上线这款，或者网站上的皮肤名写法和 WIKI 差得太多。程序会在 3 天后自动再试；也可以[提交反馈](https://github.com/gouluanjiang/azurlane-l2d-gallery/issues/new/choose)。

</details>

<details>
<summary><b>模型一直显示“正在加载”？</b></summary>

如果下方出现 Cloudflare 的“请验证您是真人”，请在试玩台内手动完成验证。等待验证期间程序会暂停自动刷新，网站通过验证后会继续加载。若没有验证提示，等它自动重试一次，仍无法加载时可点“重新尝试”或“在浏览器打开”查看网站状态。

</details>

<details>
<summary><b>试玩台显示“l2d.su 网站暂时无法访问”？</b></summary>

这是提供在线模型的网站连不上或出错（域名解析失败、连接被拒、服务器 5xx 等），不是程序故障；图鉴和原图照常可用。稍后点“重新尝试”，或点“在浏览器打开”确认网站状态。显示“电脑似乎没有联网”时请先检查本机网络。

</details>

<details>
<summary><b>新皮肤多久能出现？</b></summary>

维护当天之后的第一个周三或周六 10:17 云端检查完成后，下次打开图鉴就会自动同步。想马上看，可以打开“设置 → 更多”，点“从官方公告直接检查”。WIKI 还没更新原图时，新皮肤会先进入待核对清单，下一次检查再收录。

</details>

<details>
<summary><b>窗口怎么拖动？</b></summary>

Mac 直接拖动系统标题栏，左上角有关闭、最小化和全屏按钮。Windows 按住顶栏的空白处就能拖动，双击最大化。

</details>

<details>
<summary><b>能在 Mac 或浏览器里用吗？</b></summary>

[Mac 桌面版](#mac-桌面版)支持试玩、收藏、自动同步和模型核对。浏览器只能浏览图鉴。用浏览器时，在仓库目录运行 `npm run sync` 将图片下载到该目录的 `assets`，再打开 `index.html`。Mac 桌面版的数据目录与网页分开。

</details>

## 使用须知

- **在线模型来自第三方网站：** l2d.su 可能改版或暂时不可用，届时试玩会受影响，图鉴本身不受影响。
- **只收录能证明的皮肤：** 云端只收录官方公告和 WIKI 能对上的新皮肤；试玩模型也只在网站上唯一对应时才开放。对不上的会显示“待核对”，不会猜测。
- **整个文件夹一起搬：** `碧蓝航线图鉴.exe` 依赖同目录的 `.desktop` 运行环境和 `data`、`assets`，不能只拷贝 exe。
- **不要放进沙盒工具的目录：** 被 Codex 等沙盒工具加过访问权限的文件夹里，程序可能报“图鉴启动失败 ERR_FAILED”或直接退出，移到普通文件夹即可。
- **不再提供玩法图解：** 2026 年 11 月起图鉴不再下载和显示玩法图解（原先只有 68 款有，且不再更新）。以前下载过的图解还在 `assets/guides` 文件夹里，程序不会再用到，可以手动删除，约能腾出 650 MB。

## 隐私与数据

- 程序不需要任何账号，也不收集或上传使用数据。
- 原图、自动核对结果、收藏、设置和本机生成的卡片小图（`.desktop-data/thumbs`，约 20 MB，删掉会自动重新生成）保存在本机。Windows 存在便携版文件夹内，Mac 存在 `~/Library/Application Support/azurlane-l2d-gallery/`。
- **联网只访问这些地址：** GitHub（皮肤目录，以及本仓库最新 Release 的版本号 `api.github.com/repos/gouluanjiang/azurlane-l2d-gallery/releases/latest`）、WIKI 图床 `patchwiki.biligame.com`（原图）、Bilibili 官网与 WIKI（本机检查）、l2d.su（在线模型与自动核对）。下载地址必须是 HTTPS 且在已核对的图床名单内。
- **程序更新**　后台只查版本。确认后才从本仓库的 GitHub Release 下载 Windows x64 便携包，允许跳转到 `release-assets.githubusercontent.com`，并按 GitHub 发行元数据校验文件大小和 SHA-256。无需登录或管理员权限。

## 开发

<details>
<summary>从源码构建 Windows 便携版</summary>

安装 [Node.js 22.12](https://nodejs.org/) 或更新版本，克隆本仓库后在项目文件夹里执行：

```powershell
npm ci
npm run desktop:build   # 生成 碧蓝航线图鉴.exe 与 .desktop 运行环境
npm run release:pack    # 可选：生成便携版压缩包
```

之后双击 `碧蓝航线图鉴.exe`，同样会自动下载图片。日常使用不需要 Node.js，也不需要登录 GitHub。

</details>

| 组成 | 位置 |
| --- | --- |
| 桌面端（Electron 44） | `desktop/`：主进程、更新进程、图鉴界面 |
| 试玩台 | `desktop/tryout/`：模型视图、映射、站点查找与自动核对 |
| 云端与本机更新 | `scripts/`：公告与 WIKI 核对、事务式同步与回退、校验、补录 |
| 皮肤目录 | `data/catalog.json` 与供离线页面读取的镜像 `data/skins-data.js` |
| 试玩映射 | `desktop/tryout/online-mapping.json`、`online-mapping-supplement.json` |
| 测试 | `tests/`（`npm test`）；打包后的试玩实测 `desktop/run-batch-tests.ps1` |

```powershell
npm test                 # 单元测试
npm run validate         # 校验目录元数据
npm run validate:local   # 同时校验本地图片
npm run desktop:dev      # 运行 Electron 图鉴与试玩台
npm run desktop:build:mac # 在 Mac 上构建 .app
npm run desktop:build    # 按当前系统打包 Windows 或 Mac 桌面版
npm run release:pack     # 生成便携版压缩包
```

CI 在 Windows 与 Linux 上运行单元测试和目录校验。

- **反馈问题、报告缺漏或错误的皮肤：** 请使用 [Issue 模板](https://github.com/gouluanjiang/azurlane-l2d-gallery/issues/new/choose)。
- **提交代码：** 请先阅读[贡献说明](CONTRIBUTING.md)。开发背景与历次验收见[开发记录](PROJECT_HANDOFF.md)。

## 维护状态

项目处于稳定维护状态（2026 年 11 月发布 1.8 系列后）：新皮肤由云端每周自动收录、程序启动时自动同步，不再计划新功能。遇到问题或皮肤缺漏请[提交反馈](https://github.com/gouluanjiang/azurlane-l2d-gallery/issues/new/choose)，会在维护范围内修复（例如 l2d.su 改版、收录失败）。

## 致谢

- **数据：** [碧蓝航线 WIKI](https://wiki.biligame.com/blhx/)（换装图鉴与原图）、[碧蓝航线官网](https://game.bilibili.com/blhx/)（维护公告）。
- **在线模型：** [l2d.su](https://l2d.su/)。本项目只使用其公开页面与站内搜索，不读取或解析其加密数据。
- **框架：** [Electron](https://www.electronjs.org/)。

## 免责声明

本项目是非官方的爱好者工具，与《碧蓝航线》的开发与运营方、WIKI 及 l2d.su 没有关联，也不托管或分发任何游戏图片与模型。原图由使用者从公开来源下载到本机，在线模型由第三方网站提供，相关版权归原权利人所有。

请仅在当地法律和相关网站条款允许的范围内使用。
