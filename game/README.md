# 全民空岛：云上岛主 · M1 验收版（画风 C：糖果花园 · 黏土手办 3D）

Q 版冒险建造游戏（背景基于小说《全民空岛：我能无限复制》）的 M1 网页验收版。
纯本地离线：TypeScript + Phaser 3 + Vite，无外部字体或网络请求。
默认画风为「方案 C · 糖果花园 · 春日花海」黏土手办 3D：`public/clay/` 存放 12 张黏土素材（已由 `scripts/optimize-clay.mjs` 压缩为 WebP，总量约 300KB，避免首屏加载慢），
运行时由 `src/game/clay.ts` 自动抠除洋红/浅粉背景、裁切缩放并生成背景 / 地面 / 岛崖 / 岛心 / 建筑 / 岛主 / 吕布 / 猪人 / 云团纹理，
黄昏与夜晚由同一套背景调色生成；`?style=s1|s2|s3` 仍保留旧的像素候选预览（`style-theme.ts` / `style-art.ts`）。
应用图标为选定的 Q 版岛主头像（`design/icon-options/icon-option-02`）。

设计方案见上级目录 `docs/全民空岛_云上岛主_游戏方案_v0.3.1.md`。

## M1 范围（第一日验收）

- 1 座 8×8 空岛、1 个昼夜循环（白昼 60% / 黄昏 10% / 夜晚 30%）、岛心耐久 600
- 抽签：昵称随机编号、1 本命天赋 + 1 岛心特质；输入「江天」必出【无限复制】且不可重抽
- 云海垂钓：五类云团（白/彩/金/雨/黑）、蓄力—咬钩—张力收线（完美区 / 抄网）
- 天赋 3 条可玩路径：无限复制（复印台，数量翻倍、品质降 1 档、冷却 90 秒）、先天钓圣（收线更宽、金云保底第 2 竿）、天工开物（首座建筑免费、其余 -15%）
- 岛心特质：彩云环绕、灵泉
- 4 种建筑：钓台、厨房、仓库、箭塔（B 建造，1–4 选择，点击空地放置）
- 移动建筑（M 移动模式）：点击已建好的建筑，再点岛上空地搬家（不消耗材料，不可压岛心 / 其他建筑 / 越界；右键回退，Esc 取消）
- 英灵吕布：金云保底第 3 竿加入；夜晚猪人夜袭（有吕布 3 只 / 无吕布 2 只）
- 基础动作：Q 锁定、Shift 弹反、Space/右键闪避取消、R/左键技能、Tab 切换领队
- 衣装间（K）：上装 / 下装 / 帽饰 / 饰品 4 部位，7 件衣装；换装后纸娃娃立绘、部位槽位图标、HUD 衣装条、岛上岛主外观同步刷新，并改变生命上限（基础 120 + 加成）
- 码头交易、背包、命盘、操作说明、云海频道（20+ 模板 + 高光事件插播）、自动/手动存档与刷新恢复
- 首日通关总结 → 第 2 日继续经营

## 运行

```bash
npm install
npm run dev        # 开发：http://127.0.0.1:5173/
npm run build      # 类型检查 + 产物输出到 dist/
npm run preview    # 预览产物：http://127.0.0.1:4173/
```

URL 参数：`?mute=1` 静音启动，`?touch=1` / `?touch=0` 强制开关触屏模式。

## 操作

| 键鼠 | 作用 |
| --- | --- |
| F / 点击云团 | 抛竿；按住收线 |
| Space | 咬钩提竿 / 进度 ≥65% 抄网 / 闪避 |
| Q / R / 右键 / Shift / Tab | 锁定 / 大招 / 技能 / 弹反 / 切换领队 |
| B + 1–4 + 点击空地 | 建造模式 / 选建筑 / 放置（Esc 或右键取消） |
| M + 点建筑 + 点空地 | 移动模式 / 选中建筑 / 搬家（Esc 或右键取消） |
| K / C / T / I / N | 衣装间 / 复印台 / 码头交易 / 背包 / 命盘 |
| 1 / H / Esc | 喝鱼汤 / 操作说明 / 关闭弹窗或菜单 |

触屏：左侧摇杆移动，右侧 8 个按钮（锁定/切换/互动/弹反/闪避/攻击/技能/大招）。
竖屏手机上摇杆与按钮自动排布在画布下方拇指区，不遮挡游戏画面。钓鱼时画布下方弹出大面板：
等待咬钩 → 「叮！提竿！」大按钮 → 按住「收线」把指针稳在绿区（放宽绿区/降速/2.2 秒咬钩窗口）→ 进度 ≥65% 出现「抄网！」一键收鱼。

## 测试（全部无头、静音、无系统弹窗）

```bash
npm run test       # Vitest 单测：45 项（logic / fishing / save）
npm run build      # tsc --noEmit + vite build
npm run preview &  # 启动 127.0.0.1:4173
npm run test:e2e   # Playwright Core 无头 Edge/Chrome：29 步（桌面 24 + 移动端 5，含钓鱼大面板与建筑移动）
```

E2E 默认使用 `?mute=1`、`--mute-audio`、无头模式，所有游戏弹窗均为自绘 DOM；
运行时校验 `dialog` 事件为 0、页面错误为 0，并在 `scripts/shots/` 输出 18 张验收截图。

## 存档

localStorage 键：`yunshang_m1_save_v1`（正式存档）、`yunshang_m1_draft_v1`（抽签草稿）、
`yunshang_m1_name_v1`（昵称）、`yunshang_m1_muted_v1`（静音偏好）。旧档缺字段会自动补齐默认衣装与装备。

## 打包（exe / apk）

```bash
npm run electron:smoke   # Electron 无头冒烟（隐藏窗口 + 静音）：江天→无限复制→进入游戏
npm run dist:win         # 产出 release/exe/YunshangIsland-M1-0.2.0-win-x64.exe（便携版，免安装）
npm run dist:android     # cap sync + gradlew assembleDebug → release/android/YunshangIsland-M1-0.2.0-debug.apk
```

- exe：Electron 45 + electron-builder 26 portable 目标；主进程入口 `electron/main.cjs`，
  `YUNSHANG_SMOKE=1` 时以隐藏窗口运行功能冒烟并可通过 `YUNSHANG_SMOKE_OUT` 输出结果文件。
  `electronDist` 指向 `node_modules/electron/dist`（本机通过 npmmirror 镜像下载的 45.8.2 运行时）。
  可执行文件图标由 `build/icon.ico` 写入（rcedit）；`build/icon.ico`、`build/icon.png`、`public/favicon*` 与 Android mipmap 图标
  均由 `node scripts/make-icons.mjs [--bg=#46aedf]` 从选定源图一键生成。
- apk：Capacitor 6（`capacitor.config.json`，appId `com.yunshang.island`，webDir `dist`）+ JDK 17 +
  Android SDK platform 34 / build-tools 34.0.0（位于 `C:\Users\mmhm\.qoder\tmp\842143a8-tools\android-sdk`）。
  `android/local.properties` 指向该 SDK；Gradle wrapper 与 Maven 仓库已切到腾讯/阿里云镜像。
  当前为 debug 签名（Android Debug 证书），可直接侧载试玩；正式上架需另配 release keystore。
- iOS：Windows 无法构建，待有 macOS/Xcode 环境或通过后续 CI 方案处理。
- GitHub Pages：push main 自动跑单测 + `npm run build` 并部署 `game/dist`。线上在线试玩即完整游戏包，
  与 exe（`files: dist/**/*`）和 apk（Capacitor `webDir: dist`）打包的是同一份 `dist` 构建产物，功能完全一致，不做网页简化/裁剪。

## 已知边界（M1）

- 仅 1 岛 8×8、第 1 日验收内容；40×40 主岛、6 辅城、45 建筑、18 英雄、八幕为 M2+ 范围
- 衣装仅对岛主生效，英雄装备在后续版本开放
- exe 已换用自定义图标但未做代码签名（首次运行可能出现 SmartScreen 提示）；apk 为调试签名
