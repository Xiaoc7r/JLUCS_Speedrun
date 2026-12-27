# AI Agent

**Agent = LLM + Harness**

我把它看成一个围绕目标运行的受控闭环：模型负责理解目标、拆解任务和做判断，程序负责提供工具、保存状态、校验证据、控制预算、处理失败并决定什么时候结束。

LLM 的能力决定 Agent 的上限，Harness 决定它的下限。

没有状态、边界和验证的 Agent，本质上只是一个不稳定的概率脚本。

总结来说，ReAct 解决 Agent 如何循环行动，RAG 解决模型从哪里获取证据，MCP 解决工具如何标准化接入，Memory 解决信息如何跨步骤保留，Harness 负责给模型加边界，状态管理负责恢复和一致性，可观测性负责证明系统到底发生了什么。DOVideo-AI 的核心不是追求完全自治，而是让模型负责理解和判断，让程序负责证据、状态、预算和终止，这也是我认为更适合生产环境的 Agent 形态。

## ReAct 和固定工作流怎么选？

ReAct 是 Agent 的一种简单基本的运行方式。

模型根据当前目标决定下一步行动，调用工具拿到结果，再根据观察继续判断和行动，直到完成任务。它更适合像 Codex、Claude Code 这类 Agent 工具，执行路径高度不确定的开放任务。

我的 DOVideo-AI 就没有采用无限 ReAct，而是使用 Planner-Executor-Critic 的受控流程，因为视频分析的主流程相对固定，真正需要解决的是目标有没有覆盖、证据是否充分、结果能不能追溯。Critic 发现问题后，系统会补计划、补证据或重写结果，而不是让模型去无限循环。

## RAG 怎么让回答能回到原片？

RAG 的核心是先把原始资料加工成可检索的知识单元，再根据当前问题召回相关内容，最后把证据交给模型。

DOVideo-AI 会把长视频切成 Chunk，结合摘要、关键词和 Embedding 进行混合检索，先召回相关 Chunk，再展开其中的原始语音、OCR 和时间戳证据。

摘要适合定位，原始片段才是事实依据，所以最终结论必须绑定原视频证据。

RAG 能降低模型胡编的概率，但不能保证正确；召回错误时，模型仍然可能基于错误证据给出很有自信的答案。

**追问**　如果把检索返回条数翻倍，答案会更好吗？可以选一批人工标过正确时间段的问题，分别统计「有没有找到原片」和「答案有没有用对原片」。前者差就查分块与召回，后者差就看上下文组织和验证步骤。

## MCP 负责哪一段？

MCP 可以理解为模型和外部工具之间的一套统一协议，就像 Type-C 一样。

它解决的是每接入一个工具都要重新设计调用方式的问题，让模型能够发现工具、理解参数、发起调用并获得结构化结果。它和 RAG、Memory 不是一回事：RAG 解决知识获取，Memory 解决信息留存，MCP 解决工具接入。DOVideo-AI 当前主要通过后端服务直接调用视频检索、Checkpoint 和模型能力，没有单独落地 MCP Server，这里没必要额外引入一层协议。

协议里的 host 可以管理多个 client，分别连接提供工具、资源或提示模板的 server。工具能被发现不代表每次调用都应该放行。写操作还要在应用侧校验参数、范围和权限。

[MCP 架构说明](https://modelcontextprotocol.io/docs/learn/architecture)

## Memory、Checkpoint 和 RAG 有什么区别？

Memory 会区分当前上下文、任务状态、可复用知识和用户长期偏好。

DOVideo-AI 里已经有类似记忆的设计：VideoContext 和 Chunk 可以跨不同分析目标复用，目标级的 Plan、Executor 草稿、Critic 状态和最终结果通过 Checkpoint 保存，用户追问时可以重新加载上下文和历史结果。

这里要注意，Checkpoint 解决的是任务恢复，RAG 索引解决的是知识检索，它们都属于记忆能力的一部分，但不能混成一个概念。

当前项目还没有独立的用户长期偏好记忆库，因此我不会把它包装成完整的长期 Memory 系统。

[LangGraph 中的状态快照与存储](https://docs.langchain.com/oss/python/langgraph/persistence)

## Harness 到底管什么？

Harness 是我认为最重要的概念。它不是某个单独的框架，而是包在模型外面的工程控制层，包括 Prompt 约束、结构化输出校验、证据验证、工具边界、预算、重试、Checkpoint、终止条件和可观测性。

DOVideo-AI 里的 AgentLoop、EvidenceVerification、执行预算、Checkpoint 和 Telemetry 共同构成了一个 Harness。模型可以提出结论，但不能随便改变任务状态；结果必须有结构，证据必须能回到时间戳，循环不能无限执行，失败后还要能够恢复。

我的理解是，Harness 的价值就是把模型的概率性限制在一个可控、可验证、可恢复的范围内。

## 状态管理如何支持断点恢复？

状态管理解决的是 Agent 当前走到哪一步、已经产生了什么、失败后从哪里继续。

DOVideo-AI 的 AgentState 会记录目标、Plan、Result、Critic 反馈和执行轮次，同时把 VideoContext、Chunk、Plan、Executor 草稿、Critic 状态和最终结果按不同粒度持久化。

MySQL 作为恢复事实来源，Redis 负责热点读取。这样 Executor 已经完成但 Critic 失败时，任务重试可以直接从 Critic 继续，不需要重新做完整的视频解析和模型生成。

状态管理的重点不是多设计几个状态枚举，而是保证状态变化有顺序、有持久化、有幂等依据。

**再追一层**　换了分析目标，哪些产物还能复用？视频和解析配置没变，可以考虑复用转写与分块。旧目标的计划和结论要单独判断。若模型调用已经发生、结果尚未落库就中断，恢复也可能产生第二次调用，不能据此承诺零重复计费。

## 可观测性怎么证明回答有用？

可观测性也不能只看接口成功或失败。

Agent 还需要知道每个阶段花了多久、调用了几次模型、消耗了多少 Token、检索最高分是多少、召回了多少 Chunk、Checkpoint 命中了几次、发生了多少降级和重试。

DOVideo-AI 通过 Trace、阶段事件和 SSE 展示 Planner、Executor、Critic 等阶段，同时记录模型调用、检索、上下文长度、Checkpoint 命中和失败原因。

我的观点是，Agent 的可观测性必须同时覆盖系统指标、成本指标和质量指标，否则只能知道“程序跑完了”，不知道结果为什么好或为什么差。

[对照 DOVideo-AI](#note-dovideo) · [Anthropic 对工作流和智能体的区分](https://www.anthropic.com/engineering/building-effective-agents)
