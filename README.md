# 伴宝成长

伴宝成长是一款 Android 宝宝照护记录 App。可以快速记录喂养、睡眠和换尿布，回看照护时间线和趋势，也可以邀请家人加入家庭组，通过同一 Wi-Fi 加密同步共享宝宝的记录。项目使用 React Native + TypeScript 开发。

[下载最新版 Android APK](https://github.com/storliu-ai/grow-with-you/releases/latest) · [本地开发](#本地开发)

## 界面与交互

以下截图来自 Android 1.0.12，使用虚构宝宝档案和演示记录。点击截图可查看大图。

| 今日照护 | 快速记喂养 |
| :---: | :---: |
| <a href="docs/screenshots/home.jpg"><img src="docs/screenshots/home.jpg" width="220" alt="首页显示宝宝待办、今日奶量、睡眠和尿布信息"></a> | <a href="docs/screenshots/feeding.jpg"><img src="docs/screenshots/feeding.jpg" width="220" alt="喂养面板显示奶量刻度、快捷选项和保存按钮"></a> |
| 首页汇总当天照护，底部可快速记录。 | 点选常用奶量，也可拖动刻度或输入精确数值。 |

| 补奶提醒 | 宝宝待办 |
| :---: | :---: |
| <a href="docs/screenshots/supplement.jpg"><img src="docs/screenshots/supplement.jpg" width="220" alt="喂养面板展开补奶提醒，可调整间隔并选择通知提醒或闹钟"></a> | <a href="docs/screenshots/reminders.jpg"><img src="docs/screenshots/reminders.jpg" width="220" alt="宝宝待办列表显示到期时间和标为完成按钮"></a> |
| 记录喂养时可设置补奶提醒，滑动选择间隔，按需选择通知或闹钟。 | 首页预览待办，进入列表查看全部事项并标为完成。 |

| 家庭组同步 | 夜间睡眠计时 |
| :---: | :---: |
| <a href="docs/screenshots/family-sync.jpg"><img src="docs/screenshots/family-sync.jpg" width="220" alt="家庭组显示共享宝宝、同 Wi-Fi 自动同步、成员列表和邀请家人入口"></a> | <a href="docs/screenshots/sleep.jpg"><img src="docs/screenshots/sleep.jpg" width="220" alt="夜间模式显示睡眠计时、结束按钮和夜奶入口"></a> |
| 邀请家人加入，查看共享宝宝、家庭成员和同步状态。 | 点「睡着了」开始计时，醒来时一键结束。 |

| 照护时间线 | 照护洞察 |
| :---: | :---: |
| <a href="docs/screenshots/timeline.jpg"><img src="docs/screenshots/timeline.jpg" width="220" alt="按日期、类别和时段查看照护记录，可在空白时段补记"></a> | <a href="docs/screenshots/insights.jpg"><img src="docs/screenshots/insights.jpg" width="220" alt="洞察页显示近七天照护日均、奶量图表和每日明细"></a> |
| 按日期和类型筛选，在空白时段补记。 | 查看奶量和睡眠趋势，点进某天看明细。 |

## 本地开发

使用 Node.js 22.13 或更新的受支持版本、JDK 17、Android SDK Platform 36、Build Tools 36.0.0 和 NDK 27.1.12297006。将 `ANDROID_HOME` 指向本机 SDK，并启动 Android 模拟器或连接已开启 USB 调试的设备。

```sh
npm ci
npm start
```

在另一个终端运行 `npm run android`。类型检查、代码检查和启动页测试分别使用 `npm run typecheck`、`npm run lint` 和 `npm test`。

[产品需求](docs/PRD.md) · [开发执行计划](docs/DEVELOPMENT-PLAN.md)

## 离线验收包

```sh
cd android
./gradlew :app:assembleDebug -PbundleDebug=true
```

APK 位于 `android/app/build/outputs/apk/debug/app-debug.apk`。该参数将 JS 打入 APK，可脱离 Metro 验证建档、记录和恢复。使用开发调试签名。

## 模拟器邀请真机

Android 模拟器的虚拟 Wi-Fi 地址只能在虚拟网络内访问。模拟器作为邀请人时，在 Mac 上开启临时转发，将两个参数分别替换为 Mac 的局域网 IP 和真机所在的 Wi-Fi 网段。

```sh
python3 android/scripts/family-emulator-relay.py "MAC_LAN_IP" "WIFI_CIDR"
```

在模拟器里重新打开「邀请家人」，复制邀请或扫码。App 校验转发后的设备证书，再把 Mac 的局域网地址写入邀请。保持模拟器 App 和转发开启即可测试。转发默认运行 10 分钟，退出时会恢复模拟器上的原设置。

## 发布版本

```sh
cd android
./gradlew :app:assembleRelease
```

安装包位于 `android/app/build/outputs/apk/release/GroWithYou-<版本>.apk`。在 `android/gradle.properties` 设置 `gwyVersionName` 和 `gwyVersionCode`，每次发布时递增 `gwyVersionCode`，并更新 npm 包版本。验收后为源码添加对应的 Git 标签，例如 `v1.0.0`。

## 友情链接

- [LINUX DO - 新的理想型社区](https://linux.do/)
