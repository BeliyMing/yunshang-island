# 全民空岛：云上岛主

以小说《全民空岛：我能无限复制》为背景的 Q 版冒险建造游戏（M1 验收版 v0.2.0，画风 C「糖果花园 · 春日花海」黏土手办 3D + 深蓝描金 UI）。
纯本地离线：TypeScript + Phaser 3 + Vite，黏土美术素材随包本地加载（`game/public/clay/`，已压缩为 WebP，约 300KB），无外部素材与网络请求；
应用图标采用选定的 Q 版岛主头像（`game/design/icon-options/icon-option-02`），由 `game/scripts/make-icons.mjs` 统一生成 Web / Electron / Android 全尺寸图标。

- 在线试玩（GitHub Pages，直接运行完整游戏包，不做网页简化）：https://beliyming.github.io/yunshang-island/
  线上部署的是 `game/dist` 完整构建，与 exe / apk 打包的是同一份产物（exe 打包 `dist/**/*`、apk 的 `webDir` 为 `dist`），功能完全一致。
- 详细设计方案：[docs/全民空岛_云上岛主_游戏方案_v0.3.1.md](docs/全民空岛_云上岛主_游戏方案_v0.3.1.md)
- 游戏源码与运行/测试/打包说明：[game/README.md](game/README.md)

## 目录结构

```
docs/                设计方案文档
game/                M1 游戏工程（Vite + Phaser 3 + TypeScript）
  src/               游戏逻辑、场景、UI、程序化美术
  tests/             Vitest 单元测试（logic / fishing / save）
  scripts/           无头静音 E2E（Playwright Core）与打包脚本
  electron/          Electron 桌面壳（便携 exe）
  android/           Capacitor Android 工程（apk）
  release/           本地打包产物（不入库）
.github/workflows/   GitHub Pages 自动部署（push main 触发）
```

## 本地开发

```bash
cd game
npm install
npm run dev        # http://127.0.0.1:5173/
npm run test       # 45 项单元测试
npm run build      # 类型检查 + 产出 dist/
```

更多操作说明、测试与打包命令见 [game/README.md](game/README.md)。

## M1 范围

1 岛 8×8、1 日循环、云团垂钓（张力/完美区/五云）、4 建筑（B 建造 / M 移动布局）、吕布与猪人夜袭、
随机天赋（含江天彩蛋）+ 岛心特质、衣装间换装联动 UI、云海频道、存读档。
v0.2.0 画风 C「糖果花园 · 春日花海」：整套黏土手办 3D 场景贴图（薄荷绿花屋顶岛心小屋、粉花草地、面包厨房摊、爱心谷仓、粉色风车箭塔、Q 版花环岛主与金甲吕布、奶油云团、层叠陶土岛崖），
运行时自动抠像并生成昼/黄昏/夜晚背景与云团变色；深蓝描金 HUD 与全部弹窗保持不变；手机端竖屏触屏控件与钓鱼大面板移入画布下方拇指区，钓鱼改为一键提竿 + 按住收线 + 65% 抄网。
