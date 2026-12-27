# Spring

同一个方法，Controller 调它能回滚，另一个方法里直接调用却没有预期的事务。先把调用经过的对象画出来，再看注解。

## IoC 和依赖注入怎样解耦？

> IoC 把对象的创建与装配交给容器。依赖注入是实现方式，例如构造器声明 PaymentService 需要一个 OrderRepository，容器负责找到合适的实现。测试时可以直接传入替身。
>
> AOP 把事务、监控等横切逻辑放到切面。常见调用是「外部调用者 → 代理 → 拦截器链 → 目标方法」，返回或抛异常时再由拦截器处理提交、回滚、计时等工作。JDK 动态代理和 CGLIB 的区别见 [Java 基础](#note-java)。

IOC 和 AOP

IOC 即控制反转，它是 Spring 框架的核心思想。

它的本质是将 对象的创建权和管理权 从业务代码中剥离，全权交由 Spring 容器来负责。我们只需要在需要的地方接收容器注入的对象即可。

这样做主要的目的就是解耦

- 传统开发中业务逻辑依赖具体的实现类，替换组件时改动成本极高。在 IOC 模式下，业务代码只需依赖接口，通过配置或注解指定具体实现，实现底层代码的解耦。

## AOP 底层怎么选代理？

AOP 即面向切面编程，是在不改业务代码的前提下 把那些通用逻辑抽出来统一处理 的一种思想。

在实际开发中，像权限验证、操作日志记录、Spring 声明式事务这些逻辑，往往散落在各个业务模块中。AOP 的作用就是将这些横切逻辑抽离出来单独管理，让业务逻辑保持纯粹，极大地提升了代码的复用性和可维护性。

Spring AOP 通过代理实现。以下按常见默认选择说明，配置强制使用类代理后，有接口也可以走 CGLIB。

1. JDK 动态代理：当目标类实现了接口时，Spring 会基于该接口生成一个代理对象。
2. CGLIB 代理：当目标类没有实现任何接口时，Spring 会通过 CGLIB 在内存中动态生成目标类的子类，并重写方法完成逻辑增强。

## 编程式事务和声明式事务怎么选？

编程式事务 核心机制：基于 Spring 底层 API，手动编写代码控制事务的开启、提交与回滚。 优势：事务边界极度清晰，控制粒度精细到代码块，能有效剥离非数据库操作，避免长事务。 劣势：代码侵入性强，增加开发维护成本。

声明式事务 核心机制：基于 AOP 机制，通过 @Transactional 注解对目标方法进行拦截，自动接管事务管理。 优势：对业务逻辑零侵入，开发效率极高。 劣势与隐患：

1. 粒度较粗：最小作用范围限制在方法级别，无法精确到代码块。
2. 长事务风险：开发者易忽略注解上下文，在事务方法中混入 RPC、文件读写等耗时操作，导致数据库连接长期被占用，极易耗尽连接池。
3. 一致性风险：外部接口调用无法随本地事务回滚，容易引发分布式系统的数据不一致。

## 哪些情况下 @Transactional 看起来失效了？

> ```java
> public void checkout() {
>     this.createOrder();
> }
>
> @Transactional
> public void createOrder() {
>     // 写入订单和明细
> }
> ```
>
> 默认代理模式下，this 调用没有再次穿过代理。如果 checkout 在事务外执行，内层注解不会凭空创建事务。若外层已有事务，内层可能仍在外层事务里，但它自己的 REQUIRES_NEW 等配置没有被拦截器应用。
>
> 再检查五件事。对象是不是容器管理的？调用的方法能不能被所用代理拦截？异常有没有被方法内部吃掉？回滚规则包含这类异常吗？实际写入是不是换了线程或数据源？
>
> 默认 RuntimeException 和 Error 触发回滚，受检异常可以配置 rollbackFor。Spring 6 的类代理可支持部分非 public 方法，不能把「非 public 都无效」当作通用规则。private 方法不能被子类覆写。
>
> [Spring 声明式事务](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html) · [代理机制](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)

1. 方法不能被代理拦截。比如 private 方法。Spring 6 的类代理默认还可以拦截 protected 和包可见方法，接口代理要求 public 接口方法。
2. static 方法不经实例代理，final 方法不能被子类代理重写。
3. 异常被 try-catch 内部消化 如果在事务方法内部手动 catch 了异常且没有重新向上抛出，Spring 代理层接收不到报错信号。系统会认为方法平稳执行结束，导致该回滚的数据被错误提交。
4. rollbackFor 属性配置错误 Spring 默认只在遇到 RuntimeException 时触发回滚。如果业务代码抛出了普通的检查型异常（如 IOException），事务将不会回滚。必须显式配置 @Transactional(rollbackFor = Exception.class) 来扩大回滚范围。
5. 事务内开启了多线程 Spring 使用 ThreadLocal 机制来存储数据库连接和事务上下文。多线程环境下的 ThreadLocal 变量是严格隔离的，新开启的线程完全获取不到主线程的事务上下文，导致新线程内的数据库操作脱离了原有的事务管控。

## Bean 的生命周期有哪些扩展点？

> 先注册 BeanDefinition，再选择构造方法、实例化、注入依赖，触发适用的 Aware 回调。初始化前后由 BeanPostProcessor 参与，常用初始化点有 @PostConstruct、afterPropertiesSet 和自定义 init 方法。代理也可能在后处理阶段生成。
>
> 容器关闭时，托管的单例可以执行 @PreDestroy 等回调。prototype 对象交付后一般由调用方负责清理。循环依赖也要看注入方式，两个构造器互相要求对方已经创建好，优先考虑拆分职责。

Spring Bean的生命周期是指Bean从创建到销毁的整个过程分为以下几个阶段：

1. 实例化：Spring容器通过反射（调用构造器）创建Bean实例。
2. 属性赋值：对Bean的成员变量进行填充，包括依赖注入。
3. Aware接口回调：如果Bean实现了特定的Aware接口，Spring会调用相应方法注入容器相关对象。
4. BeanPostProcessor前置处理：在Bean初始化前，调用所有BeanPostProcessor的 postProcessBeforeInitialization方法，可以对Bean进行自定义加工。
5. 初始化： 如果Bean实现了InitializingBean接口，调用其afterPropertiesSet()方法。 如果配置了自定义的init-method（比如XML中指定或@Bean(initMethod = "...")）， 则调用该方法。
6. BeanPostProcessor后置处理：调用所有BeanPostProcessor的 postProcessAfterInitialization方法，此时Bean已经准备就绪，可以对外提供服务。
7. 使用中：Bean驻留在容器中，被应用程序使用。
8. 销毁：当容器关闭时，如果Bean实现了DisposableBean接口，调用其destroy()方法；如果配 置了自定义的destroy-method，则调用该方法。

## Spring Boot 怎么设置优雅停机？

> ```yaml
> server:
>   shutdown: graceful
> spring:
>   lifecycle:
>     timeout-per-shutdown-phase: 2m
> ```
>
> 收到正常关闭信号后，Web 服务器停止接收或处理新的请求，并给在途请求留下完成时间。这里配置的是每个关闭阶段的上限。部署平台给进程的宽限时间也要够用。后台消费者还要停止拉新、保存进度，不能指望 HTTP 停机配置替它完成任务恢复。
>
> [Spring Boot 停机行为](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)

Spring Boot中其实提供了内置功能来优雅地处理应用程序的关闭的能力。

优雅停机：是以受控方式终止应用程序的过程，允许它完成任何正在进行的任务，释放资源，并确保数据的完整性。与突然终止应用程序不同，优雅停机确保所有进程都得到优雅停止，以防止潜在的数据损坏或丢失。

想要启用优雅停机很简单，只需在application.properties 文件中添加一行代码

```properties
server.shutdown=graceful
```

通过这个设置，当停止服务器时，它将不再接受新的请求。并且服务器也不会立即关闭，而是等待正在进行的请求处理完。这个等待的时间我们是可以自定义的:

```properties
spring.lifecycle.timeout-per-shutdown-phase=2m
```

默认的等待时长是30秒，通过以上配置可以将这个等待时长延长到 2分钟

## 一个 MVC 请求怎样到达 Controller？

> DispatcherServlet 收到请求，HandlerMapping 找处理器，HandlerAdapter 负责调用。参数解析、类型转换和校验发生在调用前。返回对象可以交给消息转换器序列化，也可以解析视图再渲染。抛异常时由异常解析器尝试处理。排查 400 要看参数绑定，排查 415 要看请求媒体类型和转换器。

MVC是一种软件架构思想。它的核心目的只有一个：把接收请求、处理业务逻辑、展示页面这三件事彻底解耦，让系统各层代码各司其职。

1. 用户发出请求到前端控制器DispatcherServlet
2. DispatcherServlet收到请求调用HandlerMapping（处理器映射器）
3. HandlerMapping找到具体的处理器，返回处理器执行链（包括处理器和拦截器）给DispatcherServlet
4. DispatcherServlet调用HandlerAdapter（处理器适配器）
5. HandlerAdapter经过适配调用具体的处理器（Handler即Controller的某个方法）
6. 在方法上添加了@ResponseBody，因此通过HttpMessageConverter来返回结果转换为JSON并响应

## REQUIRED 和 REQUIRES_NEW 怎么选？

REQUIRED 在有事务时加入，没有时新建。内部操作标记 rollback-only 后，外层即使捕获了异常也可能在提交时收到 UnexpectedRollbackException。REQUIRES_NEW 使用独立的物理事务，要考虑额外的数据库连接和外层仍然持有的锁。
