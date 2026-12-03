# 机会雷达

跨平台有偿机会目录。收录有奖活动、创作者激励和接单兼职渠道。目录可搜索，可按平台、技能、获酬方式和时间状态筛选，并按平台汇总条目。

## 打开目录

直接打开 `docs/index.html`。网页可以离线使用，查看原始来源时需要联网。

修改数据或界面后运行以下命令。需要 Python 3.10 或更新版本。

```sh
python build.py
python build.py --check
```

## 数据维护

- 更新 `data/opportunities.json`。为每条记录保留稳定 ID、主办方页面或公开出处、参与条件、交付物、奖励口径和时间。优先查主办方最新说明。
- 渠道条目指向可找单或投递的入口。实际岗位、商单和任务按站内列表核对。活动与渠道各自计数。
- 区分总奖池、单项奖金和有条件收益。没有明确金额时写规则，金额留给来源核实。
- 截止日期按北京时间。只有日期时，目录在次日把条目标为已截止。活动明确继续征集但尚未公布截止时，可以保留空值并在规则说明中标注。
- 活动的 `startsAt`、`deadline` 分别对应 `startLabel`、`deadlineLabel` 指明的阶段。仅有日期时保留日期，未公布时留空并注明原因。来源有冲突时请在规则说明里写明两种口径。
- `updatedAt` 是目录最近一次内容变更的北京时间；`checkedOn` 是该版整理日期。在线页面在打开、回到标签页以及可见期间每分钟读取一次 GitHub 上的目录，失败时继续显示已载入的版本。离线 HTML 使用构建时的数据。
- 定时采集任务使用网页检索发现公开的有偿活动，核对主办方原文、补录新活动或更正旧条目，并将变化提交到此仓库。按活动和平台去重；保留原文链接与过期记录，区分单笔任务和渠道入口。
- 更新后重新构建，提交数据和生成页面。配置 GitHub 远程后，在每次更新时推送提交。

## 文件

| 路径 | 作用 |
|---|---|
| `data/opportunities.json` | 可复用的结构化目录 |
| `src/` | 页面、样式和筛选逻辑 |
| `build.py` | 数据校验和单页构建 |
| `docs/index.html` | 生成的独立网页，可从 GitHub Pages 的 `/docs` 目录发布 |

## 部署到 Cloudflare Workers

线上网址为 [opradar.opradar.workers.dev](https://opradar.opradar.workers.dev/)。

在 Cloudflare 的 Workers & Pages 中选择 Create application，连接 GitHub 并导入现有仓库 `ReachableX/opportunity-radar`。Worker 名填 `opradar`，生产分支选 `main`，根目录采用默认值，构建命令留空，部署命令填 `npx wrangler deploy`。Wrangler 会按仓库配置调用 Python 构建页面和同域名的 `/data/opportunities.json`。首次部署成功后，使用控制台显示的 workers.dev 网址访问。

以后可以在 GitHub 网页上编辑 `data/opportunities.json` 或 `src/` 并提交。Workers Builds 根据每次提交重新生成并发布，公开搜索和筛选在浏览器内运行。Cloudflare 的部署日志、域名和密钥在控制台管理，直接在控制台修改的 Worker 代码需另行提交到 GitHub，才能随下一次构建保留。

本地用 `python build.py --cloudflare` 生成 `dist/`，再用 `python -m http.server --directory dist` 验证首页和数据。现有采集任务继续更新 GitHub。新增私有收藏、订阅等功能时，可在此 Worker 增加 API、绑定 D1，把数据表迁移文件纳入 Git；用户记录保存在数据库内。若主要读者在亚洲，创建 D1 时可选亚太位置提示 `apac`。
