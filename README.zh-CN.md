# PixelBrief 图片标注

[English](README.md)

PixelBrief 是一个开源浏览器扩展，可以在 AI 生成图片上直接标注修改区域，并将视觉反馈整理成结构化局部修改指令。

它会在 ChatGPT 网页图片上提供专用标注工作区。设计师可以划定允许修改的区域、明确保护的区域，并分别描述修改结果。图片和标注数据不会上传到其他服务。

> PixelBrief 是独立开源项目，与 OpenAI 无隶属、合作或官方背书关系。

![PixelBrief 标注台预览](docs/editor-preview.png)

## 功能

- 矩形、自由套索、画笔、点位、箭头和点击擦除工具。
- 将标注区分为“修改区”和“保护区”。
- 生成指令时默认锁定所有未标注内容。
- 红、黄、蓝、黑、白、绿六种高区分度颜色。
- 四档线宽、复制、删除、撤销、重做和方向键微调。
- 画布缩放、适应和拖动。
- 100%、120%、140% 三档界面大小，大字号使用双列工具栏。
- 按图片在本地恢复未完成草稿。
- 自动把你实际选择的原图附带到当前消息，修改前面任意一张历史图片时不会误用最近一张图。
- 复制结构化指令或带标记的参考图。
- 将指令回填到 ChatGPT，但不会自动发送。

## 隐私与权限

图片识别、标注、指令生成和导出全部在浏览器本地完成。

- 不创建账号，不使用统计分析。
- 不上传图片或标注数据。
- 不申请永久网站访问权限。
- 不读取 ChatGPT Cookie、登录凭证或私有接口。
- 不自动发送消息。

扩展只申请 `activeTab`、`scripting` 和 `clipboardWrite` 权限。详情见[隐私说明](PRIVACY.zh-CN.md)。

## 安装

### Release 安装包

1. 从[最新版本](https://github.com/sbp79wz4rv-cmyk/pixelbrief/releases/latest)下载 `PixelBrief-*.zip` 安装包。
2. 解压 ZIP，不能直接选择压缩包。
3. 打开 `edge://extensions` 或 `chrome://extensions`。
4. 开启“开发人员模式”。
5. 点击“加载解压缩的扩展”，选择解压后的文件夹。
6. 将 PixelBrief 固定到浏览器工具栏。

### 源码安装

克隆本仓库，然后将仓库根目录作为解压缩扩展加载。

## 使用方法

1. 打开 `https://chatgpt.com/`。
2. 点击浏览器工具栏中的 PixelBrief 图标，为当前标签页启用扩展。
3. 将鼠标移到生成图片上，点击“标注修改”。
4. 添加修改区或保护区。
5. 为每个修改区填写目标结果。
6. 点击“附带所选原图并回填”，确认输入框中附带的是刚才选择的目标原图，再决定是否发送。

顶部 `A-` 和 `A+` 可以调整界面大小，PixelBrief 会为当前网站记住设置。

## 快捷键

| 按键 | 功能 |
| --- | --- |
| `V` | 选择 |
| `H` | 移动画布 |
| `R` | 矩形 |
| `L` | 套索 |
| `B` | 画笔 |
| `E` | 擦除 |
| `M` | 点位 |
| `A` | 箭头 |
| `Delete` / `Backspace` | 未聚焦输入框时删除选中标注 |
| `Ctrl/Cmd + Z` | 撤销 |
| `Ctrl/Cmd + Shift + Z` | 重做 |
| `Alt + Shift + A` | 启用或关闭当前标签页中的 PixelBrief |

在修改要求输入框内按 `Backspace` 或 `Delete` 只会编辑文字，不会删除整个标注。

## 开发

PixelBrief 没有构建依赖，可以直接加载源码目录。

启动本地测试页：

```bash
python3 -m http.server 4173
```

然后打开 `http://127.0.0.1:4173/demo/`。

运行自动检查：

```bash
node --check content.js
node tests/smoke.mjs
```

## 已知限制

- ChatGPT 网页结构可能变化，图片识别和指令回填需要持续兼容。
- 跨域图片可能阻止直接导出，PixelBrief 会使用可见页面快照作为后备。
- 通过“加载解压缩的扩展”安装的本地文件不会在不同电脑之间自动同步。

## 参与贡献

欢迎提交问题和范围明确的 Pull Request。请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，安全问题请按照 [SECURITY.md](SECURITY.md) 私下报告。

## 商标说明

ChatGPT、GPT、OpenAI 及相关标识是 OpenAI 的商标。PixelBrief 只在描述兼容性时使用这些名称，本项目没有获得 OpenAI 的赞助、认证或背书。

## 许可证

[MIT](LICENSE)
