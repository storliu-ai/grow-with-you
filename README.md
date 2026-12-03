# 伴宝成长

`grow-with-you` 是伴宝成长的 React Native + TypeScript Android 工程。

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

## 发布版本

```sh
cd android
./gradlew :app:assembleRelease
```

安装包位于 `android/app/build/outputs/apk/release/GroWithYou-<版本>.apk`。在 `android/gradle.properties` 设置 `gwyVersionName` 和 `gwyVersionCode`，每次发布时递增 `gwyVersionCode`，并更新 npm 包版本。验收后为源码添加对应的 Git 标签，例如 `v1.0.0`。
