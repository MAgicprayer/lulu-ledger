# 噜噜 UI 素材与选图证据

用户要求：以指定的「水豚噜噜」IP 做 UI，不使用通用水豚或生成角色，并且在重做前至少实际搜索和查看200张图片。

## 已完成的图库研究

2026-12-12 实际展开、加载并视觉检查6个表情合集，共295张来源图片。全部图片保存在旁边的 `../噜噜素材研究/images/`，每张都有稳定编号、合集链接、图片链接、尺寸和摘要。

- 295份文件的内容/规范化像素摘要均不相同。
- 使用64位差分摘要作辅助检查，汉明距离≤3时标记为相似；得到293个近似分组。不同文件可能仍来自同一场景或不同动画帧，不把这个数量当作295种不同动作。
- 第六组首次有部分图片未加载；滚动至底部后重新检查95/95加载完成，只使用完整批次计数。
- 来源是社区分享的图片合集，不标作官方原画或官方授权。
- 来源提供的是128×128缩略图；多数是APNG动画。文件原样复制，不去水印、不重绘、不冒充高清原图。
- UI只使用下列18张无配字动图，其他277张不随应用加载；生成图与手绘简化图标均已移出部署目录。

参考图库：[查看全部295张及精选结果](../噜噜素材研究/index.html)。来源清单：[CSV](../噜噜素材研究/图片来源清单.csv)。

## 实际使用的素材

|编号|页面/状态用途|应用文件|来源|
|---|---|---|---|
|G1-001|平静正脸，用于品牌头像|`static/assets/lulu-avatar.png`|[合集](https://www.sigstick.com/pack/V8L4LlChGIvKjnMEgJZ8-水豚噜噜) · [图片](https://cdn2.cdnstep.com/V8L4LlChGIvKjnMEgJZ8/0-1.thumb128.png)|
|G3-017|抱杯子，个人首页|`static/assets/lulu-home.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/16-2.thumb128.png)|
|G5-068|两只噜噜，共同账本|`static/assets/lulu-shared.png`|[合集](https://www.sigstick.com/pack/YZb6bGuOSWWK88UMIN5N-水豚噜噜表情包-@shuitunlulu999-❤️) · [图片](https://cdn2.cdnstep.com/YZb6bGuOSWWK88UMIN5N/67.thumb128.webp)|
|G3-004|被小猫围着的噜噜，无配字，账单页|`static/assets/lulu-entries.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/3-1.thumb128.png)|
|G6-001|金币堆，预算计划|`static/assets/lulu-budget.png`|[合集](https://www.sigstick.com/pack/EQzZ6R9yCeACOLpDNPIb-水豚噜噜第九弹→-@wydb-@wybqb) · [图片](https://cdn2.cdnstep.com/EQzZ6R9yCeACOLpDNPIb/0.thumb128.webp)|
|G3-007|泡泡浴，无配字，等待结算|`static/assets/lulu-settle.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/6-1.thumb128.png)|
|G1-024|躺着休息，暂无记录|`static/assets/lulu-empty.png`|[合集](https://www.sigstick.com/pack/V8L4LlChGIvKjnMEgJZ8-水豚噜噜) · [图片](https://cdn2.cdnstep.com/V8L4LlChGIvKjnMEgJZ8/23-2.thumb128.png)|
|G1-016|开心的噜噜，保存成功|`static/assets/lulu-happy.png`|[合集](https://www.sigstick.com/pack/V8L4LlChGIvKjnMEgJZ8-水豚噜噜) · [图片](https://cdn2.cdnstep.com/V8L4LlChGIvKjnMEgJZ8/15-2.thumb128.png)|
|G3-010|向日葵，个人设置|`static/assets/lulu-profile.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/9-2.thumb128.png)|
|G3-014|张开双手，无配字，登录欢迎|`static/assets/lulu-login.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/13-2.thumb128.png)|
|G2-001|两只噜噜同行，共同页随机素材|`static/assets/lulu-together.png`|[合集](https://www.sigstick.com/pack/XCoObbsfpU0zznxRfm14-水豚噜噜) · [图片](https://cdn2.cdnstep.com/XCoObbsfpU0zznxRfm14/0-1.thumb128.png)|
|G5-067|撑伞的两只噜噜，共同页随机素材|`static/assets/lulu-umbrella.png`|[合集](https://www.sigstick.com/pack/YZb6bGuOSWWK88UMIN5N-水豚噜噜表情包-@shuitunlulu999-❤️) · [图片](https://cdn2.cdnstep.com/YZb6bGuOSWWK88UMIN5N/66.thumb128.webp)|
|G6-009|财富主题，预算随机素材|`static/assets/lulu-gold.png`|[合集](https://www.sigstick.com/pack/EQzZ6R9yCeACOLpDNPIb-水豚噜噜第九弹→-@wydb-@wybqb) · [图片](https://cdn2.cdnstep.com/EQzZ6R9yCeACOLpDNPIb/8.thumb128.webp)|
|G3-002|安静发呆，无配字，账单随机素材|`static/assets/lulu-calm.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/1-1.thumb128.png)|
|G3-016|夏日装扮，无配字，首页随机素材|`static/assets/lulu-summer.png`|[合集](https://www.sigstick.com/pack/xoLJkasJ91HFGHt1cL5o-水豚噜噜) · [图片](https://cdn2.cdnstep.com/xoLJkasJ91HFGHt1cL5o/15-2.thumb128.png)|
|G6-075|拿扇子的噜噜，首页随机素材|`static/assets/lulu-fan.png`|[合集](https://www.sigstick.com/pack/EQzZ6R9yCeACOLpDNPIb-水豚噜噜第九弹→-@wydb-@wybqb) · [图片](https://cdn2.cdnstep.com/EQzZ6R9yCeACOLpDNPIb/74.thumb128.webp)|
|G6-067|阳光下打盹，空状态随机素材|`static/assets/lulu-sunny.png`|[合集](https://www.sigstick.com/pack/EQzZ6R9yCeACOLpDNPIb-水豚噜噜第九弹→-@wydb-@wybqb) · [图片](https://cdn2.cdnstep.com/EQzZ6R9yCeACOLpDNPIb/66.thumb128.webp)|
|G6-078|荷叶上休息，空状态随机素材|`static/assets/lulu-leaf.png`|[合集](https://www.sigstick.com/pack/EQzZ6R9yCeACOLpDNPIb-水豚噜噜第九弹→-@wydb-@wybqb) · [图片](https://cdn2.cdnstep.com/EQzZ6R9yCeACOLpDNPIb/77.thumb128.webp)|

## UI中的使用方式

- 个人首页：抱杯子的噜噜，搭配个人消费与共同承担额。
- 共同首页：两只噜噜，配合共同账本入口。
- 账单页：小猫围绕、安静发呆等无配字形象。
- 预算页：金币主题，呼应预算与存钱。
- 分账页：泡澡、抱杯子或拿扇子等轻松形象。
- 空状态：睡觉的噜噜，不使用责备或焦虑文案。
- 保存成功：开心的噜噜出现在轻量提示中。
- 我的设置：向日葵形象。
- 登录：张开双手、向日葵或抱杯子的欢迎形象。
- 品牌头像：实际角色正脸，不使用重绘的通用水豚。

图片只按接近原尺寸的范围展示，避免把128px图片放大成全屏背景。独立预览内嵌这18份图片，不依赖外站热链。

## 随机与无配字规则

- 图片先按页面建立人工挑选的候选池；不从295张图库中无限制抽图。
- 每次打开、重新访问该页面时随机选择，记录上一次的图片名以避免立即重复。停留与同步时固定当前图片。
- 图片名以外的任何账单、邮箱或金额不会写入这份偏好存储。
- 已移除带表情包字幕、明显英文字样和配字的候选，包括「我爱学习」与「LOVE」款；也不再在图片下添加装饰英文字幕。
- 对候选的首、中间与尾帧作了视觉抽查，不只看封面。原文件完整保留，没有裁字、去水印或重绘。
- 品牌头像保持固定，页面中的主要角色动图随机。浏览器禁止本地存储时，当前访问内仍可避开连续重复；跨重启记忆取决于浏览器存储可用性。

## 字体更新

中文界面使用Noto Sans SC变量字体，数字使用Nunito变量字体，均来自Google Fonts的OFL开源字体仓库。字体以WOFF随网站本地提供，不依赖外部字体请求。Noto Sans SC按当前界面用字裁剪，用户输入的其他汉字由设备中文字体补充。字体原始来源与许可证：

- [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc)，本地`static/fonts/noto-sans-sc-ui.woff`与`noto-sans-sc-ui-OFL.txt`。
- [Nunito](https://github.com/google/fonts/tree/main/ofl/nunito)，本地`static/fonts/nunito.woff`与`nunito-OFL.txt`。

总计209,728字节字体数据，独立预览已内嵌。

## 最终选择：3号站酷快乐体

用户在四种字体实际预览中选择3号。主界面与本地账号设置页的中文均改为站酷快乐体（`static/fonts/zcool-kuaile-ui.woff`，71,692字节），来源为[Google Fonts官方字体仓库](https://github.com/google/fonts/tree/main/ofl/zcoolkuaile)，OFL许可原文随包提供。Noto Sans SC保留为补字后备；主要金额继续使用Nunito。字体均本地加载，独立预览内嵌。

1.3更新：站酷快乐体子集已补齐分类管理界面用字，当前WOFF为70,560字节；emoji使用设备系统绘制，可选64个，不引入外部图标请求。

1.4：站酷快乐体子集补齐删除/恢复/排序界面用字，当前WOFF为71,176字节；未新增图片。

1.5：字体补齐钱包编辑/删除等界面用字，当前WOFF为68,772字节；18张动图未改。
