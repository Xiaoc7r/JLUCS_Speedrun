# Spring

同一个方法，Controller 调它能回滚，另一个方法里直接调用却没有预期的事务。先把调用经过的对象画出来，再看注解。

## IoC、DI 和 AOP 分别做什么？

IoC 把对象的创建与装配交给容器。依赖注入是实现方式，例如构造器声明 PaymentService 需要一个 OrderRepository，容器负责找到合适的实现。测试时可以直接传入替身。

AOP 把事务、监控等横切逻辑放到切面。常见调用是「外部调用者 → 代理 → 拦截器链 → 目标方法」，返回或抛异常时再由拦截器处理提交、回滚、计时等工作。JDK 动态代理和 CGLIB 的区别见 [Java 基础](#note-java)。

## Bean 从定义到销毁经历什么？

先注册 BeanDefinition，再选择构造方法、实例化、注入依赖，触发适用的 Aware 回调。初始化前后由 BeanPostProcessor 参与，常用初始化点有 @PostConstruct、afterPropertiesSet 和自定义 init 方法。代理也可能在后处理阶段生成。

容器关闭时，托管的单例可以执行 @PreDestroy 等回调。prototype 对象交付后一般由调用方负责清理。循环依赖也要看注入方式，两个构造器互相要求对方已经创建好，优先考虑拆分职责。

## @Transactional 为什么没有按预期生效？

```java
public void checkout() {
    this.createOrder();
}

@Transactional
public void createOrder() {
    // 写入订单和明细
}
```

默认代理模式下，this 调用没有再次穿过代理。如果 checkout 在事务外执行，内层注解不会凭空创建事务。若外层已有事务，内层可能仍在外层事务里，但它自己的 REQUIRES_NEW 等配置没有被拦截器应用。

再检查五件事。对象是不是容器管理的？调用的方法能不能被所用代理拦截？异常有没有被方法内部吃掉？回滚规则包含这类异常吗？实际写入是不是换了线程或数据源？

默认 RuntimeException 和 Error 触发回滚，受检异常可以配置 rollbackFor。Spring 6 的类代理可支持部分非 public 方法，不能把「非 public 都无效」当作通用规则。private 方法不能被子类覆写。

[Spring 声明式事务](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html) · [代理机制](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)

## REQUIRED 和 REQUIRES_NEW 怎么选？

REQUIRED 在有事务时加入，没有时新建。内部操作标记 rollback-only 后，外层即使捕获了异常也可能在提交时收到 UnexpectedRollbackException。REQUIRES_NEW 使用独立的物理事务，要考虑额外的数据库连接和外层仍然持有的锁。

## 一个 MVC 请求如何到达 Controller？

DispatcherServlet 收到请求，HandlerMapping 找处理器，HandlerAdapter 负责调用。参数解析、类型转换和校验发生在调用前。返回对象可以交给消息转换器序列化，也可以解析视图再渲染。抛异常时由异常解析器尝试处理。排查 400 要看参数绑定，排查 415 要看请求媒体类型和转换器。

## Spring Boot 如何优雅停机？

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 2m
```

收到正常关闭信号后，Web 服务器停止接收或处理新的请求，并给在途请求留下完成时间。这里配置的是每个关闭阶段的上限。部署平台给进程的宽限时间也要够用。后台消费者还要停止拉新、保存进度，不能指望 HTTP 停机配置替它完成任务恢复。

[Spring Boot 停机行为](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
