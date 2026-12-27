# 维护 JLUCS Speedrun

[在线阅读](https://xiaoc7r.github.io/JLUCS_Speedrun/) · [写文章](https://xiaoc7r.github.io/JLUCS_Speedrun/#write)

## 添加文章

1. 在左侧目录底部点「写文章」，手机上先打开左上角目录。选择分类，首行用 `# 标题`，`## 小节` 会进入目录。技术知识体系中的二级标题会自动变成可折叠的问答。
2. 左侧编辑 Markdown，右侧核对预览。草稿仅保存在当前浏览器，每篇已有文章各有一份草稿，新文章共用一份草稿。换设备前可下载备份。
3. 点「提交到 GitHub」，打开 GitHub，粘贴已复制的全文并确认提交。网站本身不会代你授权或推送。没有仓库写权限的人只能按 GitHub 的流程提出修改。
4. 合入 main 后，Pages 自动更新目录、正文、搜索和分类。确认上线后，可以重置本机草稿再写下一篇。

也可以直接在仓库 `library/分类名/文件名.md` 新建文件。支持就业攻略、技术知识体系、项目实战、简历求职、工具与资源、课程资料六个目录。文件名在所有分类中要唯一，发布后尽量保持不变，以保留旧链接和收藏。请仅提交可公开内容。新文章使用标准 Markdown，图片使用公开的 HTTPS 地址，预览窗口禁止访问外部图片。

## 修改已有资料

- 就业指南的「编辑」打开根目录 README 的 GitHub 编辑页。保留原来的 details 结构、章节顺序和编号，避免旧书签失效。
- 拓展文章的「编辑」在网页里载入正文。完成后核对 GitHub 最新版本，全选原文再粘贴替换。
- 课程按仓库根目录的「年份-学期-课程名」自动收录。课程简介、侧栏顺序与相关阅读在 `website/catalog.mjs`。课程文件保留在原目录，站点只生成链接。
- 原文两张图的本地副本和来源见 `assets/SOURCES.md`。`vendor` 内包含 Marked 及其许可证。

## 本地检查

在 Git 工作区使用 Node.js 22 或更新版本，无需安装依赖。

```sh
node website/build.mjs
node --test website/check.mjs
python -m http.server 8080 --directory website/dist
```

工作流在 `.github/workflows/pages.yml`，站点发布目录为 `website/dist`。新增课程目录需先提交到 Git，构建时通过 HEAD 读取目录名。
