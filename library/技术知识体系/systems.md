# 分布式与系统设计

先问清楚一次请求经过哪些机器，再讨论应该加锁、限流、换消息队列，还是根本不用做分布式。

## CAP 为什么不能简单背成三选二？

> 假设两个节点之间断网，A 接受了写入，B 无法知道最新结果。这时 B 若必须立即成功返回，就可能读到旧值；想保证线性一致性，就可能需要拒绝或等待。网络分区实际发生时，这个取舍才变得尖锐。
>
> CAP 中的可用性有具体定义，不能直接拿月度 SLA 来替换。一家店的展示信息允许短暂陈旧，支付和库存则需要有明确的写入边界与冲突处理。同一个产品里不同操作可以有不同取舍。

CAP 定理

CAP 定理：一个分布式系统最多只能同时满足一致性(Consistency)、可用性(Availability)和分区容错性(Partition tolerance) 这三项中的两项。

- 一致性(C)：每次读取都会收到最新的写入数据或错误信息。(强一致性)
- 可用性(A)：每个请求都会收到（非错误的）响应，但不能保证响应包含最新的写入数据。
- 分区容错性(P)：发生网络分区或节点故障时，系统仍然能够继续运行。

进一步理解，根据 CAP 定理，分布式系统在网络分区发生时，必须在一致性（C）和可用性（A）之间二选一

- CP系统（如ZooKeeper、HBase分布式存储系统）：
   - 分区发生时，优先保证数据一致性。
   - 例如，如果主节点发现自己无法与多数节点通信，会停止写入服务（牺牲可用性A），避免数据不一致。
- AP 思路（举一个允许分区写入的服务为例，不能把所有 Redis 部署都归到这里）：
   - 分区发生时，优先保证可用性。
   - 例如，允许每个分区继续接受读写请求（牺牲一致性C），后续再恢复数据一致。

无论选择CP还是AP，系统都实现了分区容错性（P），即网络分区发生时系统仍能运行，只是策略不同。

应用场景要落到具体操作。金融、支付的扣款往往优先保证一致性，社交信息流的展示则可能容忍短暂旧数据。

## 固定窗口为什么可能瞬间放过两倍流量？

> 假设每分钟允许 60 次。固定窗口在上一分钟最后一秒放行 60 次，下一分钟第一秒又能放行 60 次。窗口内没有超额，下游却在两秒里收到了 120 次。
>
> - 滑动窗口按最近一段时间统计，可以记录时间戳，也可以划分小格近似计数。粒度越细，存储和更新成本越高。
> - 漏桶用相对稳定的速度放行，队列满了要拒绝或丢弃，适合保护处理速度固定的服务。
> - 令牌桶按速率补充令牌，桶容量决定可容忍的短时突发。桶空时就要等待或拒绝。
>
> [CityHub](#note-cityhub) 的抢券入口还要区分按用户限流与保护整个服务。单机都放行 60 次，十台机器合起来就可能放行 600 次。

**前两种由于存在明显硬伤，通常作为特定场景的保底或直接被淘汰：**

固定窗口

逻辑极其简单，在临界点会有允许两倍流量的临界问题。

比如限制每秒 100 个请求，恶意用户在第 0.99 秒和第 1.01 秒分别打满 100 个请求，系统在短短 0.02 秒内承受了 200 个并发，直接被击穿。

## 漏桶为什么不适合突发流量？

漏桶算法核心是请求以固定的速率被处理，不管请求的突发性。它的工作方式类似于一个底部有孔的桶，水请求以任意速率流入桶中，但只能以恒定的速率流出。如果桶满了，多余的请求会被丢弃。

它追求绝对平滑，但彻底丧失了处理突发流量的能力。严重伤害用户体验。

## 滑动窗口如何给秒杀请求限流？

将一个大的时间窗口 切分成多个更小的时间格。统计滑动窗口内的总请求数。随着时间推移，窗口向前滑动，旧的小窗口数据过期。

它完美规避了固定窗口的临界点突发问题，控制精度极高。更重要的是，它严格锁死了任何一个滑动周期内的绝对请求总数上限。面对脉冲攻击，无论攻击者在哪个瞬间发力，滑动窗口都能精准拦截掉超出阈值的流量，防卫能力远超令牌桶。这也是我在CityHub项目中最终选择它的核心原因。

对于 CityHub这个秒杀优惠券的秒杀场景，我关注的是‘业务公平性’与‘严格风控’

假设我限制 1 分钟 60 次。黄牛可以休眠 59 秒，攒满 60 个令牌，然后在第 60 秒的一瞬间打出 60 个并发请求。如果是令牌桶，这 60 个请求会全部通过，这对普通用户极不公平。

## 令牌桶如何允许短暂突发？

系统以固定的速率往桶里放入令牌，请求到来时必须先拿到令牌才能放行。

它天然允许一定程度的突发流量。只要桶里攒下了令牌，瞬间爆发的请求就可以一次性把令牌拿走并得到处理。但如果桶中积累了令牌，恶意用户可以利用这些令牌在瞬间发送大量请求，也就是所谓的脉冲攻击，导致其他用户无令牌可用。

允许合理的突发流量对于用户的体验感很好，实现了处理流量场景的弹性。

## 创建型、结构型和行为型模式各解决什么？

**设计模式是软件工程中针对特定场景的最佳实践解决方案，核心分为三大类：**

- 创建型模式：专注对象创建过程，解耦对象实例化逻辑，例如单例模式、工厂方法模式。
- 结构型模式：专注对象组合结构，实现功能复用或扩展，例如代理模式。
- 行为型模式：专注对象间通信、职责分配，例如责任链模式、策略模式。

设计模式的价值在于控制代码变化范围。业务很简单时直接实现即可；当对象创建复杂、算法频繁变化、公共逻辑重复或处理流程不断增加时，再引入对应模式。

## 怎么理解单例的饿汉式和懒汉式？

同一个类加载器下，让调用者共用这个类的一个实例。跨类加载器或跨 JVM 要另看。

好处：对象复用，避免了频繁创建和销毁对象的开销，减少内存占用和 GC 压力

**实现方式：**

- 饿汉式：在类加载时就初始化对象
   - 好处：①天然线程安全，无需额外控制；
   - 坏处：①拖慢启动速度；②如果后续未使用则导致资源浪费
- 懒汉式：在需要调用对象时，才初始化对象。
   - 好处：按需加载，避免资源浪费
   - 坏处：需要额外的控制保证线程安全

## 静态字段、静态代码块和枚举怎么实现单例？

1. 饿汉式-静态成员变量的方式

在类加载时直接创建实例。JVM 的类加载机制可以保证实例只初始化一次，因此天然线程安全。

```java
public class Singleton {
    //1、私有构造方法:外界无法使用构造方法来创建本类的实例对象
    private Singleton(){}

    //2、静态成员变量的方式: 创建本类对象
    private static Singleton instance = new Singleton();

    //3、提供一个获取单例的入口，注意是 public 和 static
    public static Singleton getInstance(){
        return instance;
    }
}
```

2. 饿汉式-静态代码块的方式

本质和静态成员变量一样，都是类加载时创建实例。区别是静态代码块适合编写比较复杂的初始化逻辑。

```java
public class Singleton {
    //1、私有构造方法:外界无法使用构造方法来创建本类的实例对象
    private Singleton(){}

    private static final Singleton instance;

    static {
        instance = new Singleton();
    }

    //3、提供一个获取单例的入口，注意是 public 和 static
    public static Singleton getInstance(){
        return instance;
    }
}
```

3. 饿汉式-枚举方式-极力推荐

枚举实例由 JVM 在类加载时创建，天然保证线程安全。

```java
public enum Singleton {
    INSTANCE;  // 外界调用时使用 Singleton.INSTANCE 即可
}
```

**枚举单例还有两个额外优点：**

- 普通反射无法正常创建新的枚举实例。
- 反序列化时不会重新创建对象。

因此，如果不要求懒加载，枚举是非常安全、简单的单例实现方式。

需要注意，枚举属于饿汉式，会在类初始化时创建实例，仍然存在一定的启动和内存成本。

枚举类型在编译后会被转换为一个继承自 java.lang.Enum 的 final 类。

每个枚举常量是该类的静态实例，且在类加载时初始化

## 双重检查锁为什么需要 volatile？

1. 懒汉式-双重检查锁+volatile的方式

双重检查锁通过 synchronized 保证只有一个线程创建对象，通过 volatile 保证对象发布的可见性和初始化安全。

```java
public class Singleton {
   //1、私有构造方法:外界无法使用构造方法来创建本类的实例对象
    private Singleton(){}

    //2、声明一个成员变量  注意 volatile是为了防止指令重排序导致对象未初始化就被使用
    private static volatile Singleton instance;

    //3、提供一个获取单例的入口，注意是 public 和 static
    public static Singleton getInstance(){
        // 第一次检查: 如果instance不为null,不需要抢占锁,可以直接返回对象
        if(instance == null){
            // 如果为null, 说明首次访问需要创建实例对象，使用synchronized同步代码块
            // 锁对象:当前类的字节码对象
            synchronized (Singleton.class){
                // 某个线程抢到锁之后,需要再次判断instance是否为null,保证单例安全
                if(instance == null){
                    instance = new Singleton();
                }
            }
        }
        return instance;
    }
}
```

## 静态内部类如何实现延迟初始化？

```java
public class Singleton {
    //1、私有构造方法
    private Singleton(){}

    //2、定义一个静态内部类
    private static class SingletonHolder{
        // 在内部类中声明并初始化外部类的对象
        // 加final关键字是 为了防止外界对其进行修改
        private static final Singleton INSTANCE = new Singleton();
    }

    //3、提供一个获取单例的入口，注意是 public 和 static
    public static Singleton getInstance(){
        return SingletonHolder.INSTANCE;
    }
}
```

实例由静态内部类创建

由于 JVM 在加载外部类的过程中，是不会加载静态内部类的，只有内部类的 属性/方法 被调用时才会初始化加载静态内部类。JVM 在加载和初始化类时，可以确保同一时刻只有一个线程能执行类的初始化逻辑。所以本质上是通过JVM的类加载机制来保证单例的线程安全

静态内部类单例模式是一种优秀的单例模式，是开源项目中比较常用的一种单例模式。在没有加任何锁的情况下，保证了多线程下的安全，并且没有任何性能影响和空间的浪费。

项目将 Agent 服务、模式配置和线程池交给 Spring 容器统一管理，同一个应用实例内复用同一对象，避免每次请求重复创建资源，保证配置和运行状态一致。多实例部署时，每个 JVM 各自维护一个实例。

## 工厂方法怎么扩展支付方式？

它定义一个创建对象的方法，但不由业务代码直接创建具体对象，而是交给不同的具体工厂来创建。

**好处：**

- ①将对象的创建和使用分离，解耦；
- ②新增产品时，只需要增加对应的产品类和工厂类，减少对原有代码的修改；
- ③对象创建过程比较复杂时，可以统一交给工厂处理。

**坏处：**

- ①会增加工厂接口、具体工厂等类，代码量变多；
- ③业务简单且产品种类很少时，使用工厂方法可能显得复杂。

**核心组成：**

- 产品接口：规定所有产品必须具备的功能；
- 具体产品：真正完成具体功能的类；
- 工厂接口：规定创建产品的方法；
- 具体工厂：负责创建具体产品。

**实现方式：**

以支付方式为例。

```java
// 产品接口
interface Payment {
    void pay();
}

// 具体产品 AliPay
class AliPay implements Payment {
    public void pay() {
        System.out.println("支付宝支付");
    }
}

// 具体产品 WechatPay
class WechatPay implements Payment {
    public void pay() {
        System.out.println("微信支付");
    }
}

// 工厂接口
interface PaymentFactory {
    Payment createPayment();
}

// 具体工厂
class AliPayFactory implements PaymentFactory {
    public Payment createPayment() {
        return new AliPay();
    }
}

class WechatPayFactory implements PaymentFactory {
    public Payment createPayment() {
        return new WechatPay();
    }
}

// 业务代码
class Demo {
    public static void main(String[] args) {
        PaymentFactory factory = new AliPayFactory();
        Payment payment = factory.createPayment();
        payment.pay();
    }
}
```

Payment 是产品接口，规定所有支付方式都要有 pay() 方法。

AliPay 和 WechatPay 是具体产品，分别实现支付宝支付和微信支付。

PaymentFactory 是工厂接口，规定所有工厂都要提供 createPayment() 方法。

AliPayFactory 和 WechatPayFactory 是具体工厂，分别负责创建支付宝对象和微信对象。

真正执行 new AliPay() 的代码放在 AliPayFactory 中，业务代码不直接创建具体支付对象，只通过工厂获取 Payment。

**以后增加银行卡支付，只需要增加：**

- BankPay；
- BankPayFactory。

原有业务代码不需要修改。

**注意：**

- 一个工厂内部通过 if-else 或 switch 判断创建哪种对象，属于简单工厂；
- 不同产品由不同的具体工厂负责创建，属于工厂方法模式。

**工厂方法模式的核心价值：**

将对象的创建交给具体工厂，将对象的使用交给业务代码，从而降低业务代码与具体实现类之间的耦合。

项目中的线程池创建适合采用工厂化思路，把线程池初始化和公共参数集中管理，不让业务代码到处创建和配置线程池。以后增加新的任务线程池，只需增加对应配置，减少重复代码和修改范围。

## 静态代理和动态代理如何给调用加日志？

它为目标对象创建一个代理对象，由代理对象代替外部代码访问目标对象，并在调用目标方法前后增加额外功能。

**好处：**

- ①不修改目标对象原有代码，就可以增加日志、权限、事务、缓存等功能；
- ②将公共功能和核心业务分离，解耦；
- ③可以控制外部代码对目标对象的访问。

**坏处：**

- ①增加了代理对象，代码结构变复杂；
- ②静态代理需要为每个目标类编写代理类，容易产生大量重复代码；
- ③代理逻辑过多时，问题排查会变困难。
1. 静态代理

静态代理需要手动编写代理类，代理类和目标类实现相同的接口。

```java
// 抽象主题：目标对象和代理对象共同实现的接口
interface UserService {
    void save();
}

// 目标对象：真正执行核心业务
class UserServiceImpl implements UserService {
    public void save() {
        System.out.println("保存用户");
    }
}

// 代理对象：调用目标对象前后增加额外逻辑
class UserServiceProxy implements UserService {
    private UserService target;

    public UserServiceProxy(UserService target) {
        this.target = target;
    }

    public void save() {
        System.out.println("记录日志");
        target.save();
        System.out.println("方法执行结束");
    }
}

// 外部代码使用代理对象
class Demo {
    public static void main(String[] args) {
        UserService service =
                new UserServiceProxy(new UserServiceImpl());

        service.save();
    }
}
```

UserService 是目标对象和代理对象共同实现的接口。

UserServiceImpl 是目标对象，负责真正执行保存用户的核心业务。

UserServiceProxy 是代理对象，它内部保存了一个目标对象，并且也实现了 UserService 接口，因此外部代码可以像使用目标对象一样使用代理对象。

调用 service.save() 时，先进入代理对象，记录日志，再调用 target.save() 执行真正的保存用户业务，最后执行后置逻辑。

代理对象主要负责增加公共功能，目标对象负责执行核心业务。

2. 动态代理

动态代理不需要程序员手动编写代理类，而是在程序运行期间由 JVM 自动生成代理对象。

JDK 动态代理要求目标类实现接口；CGLIB 动态代理通过继承目标类生成代理对象，不要求目标类实现接口。

Spring AOP 通常通过动态代理实现，在调用 @Transactional、@Cacheable 等方法时，外部代码拿到的往往是 Spring 创建的代理对象。代理对象可以在真正执行目标方法前开启事务、进行权限校验或记录日志，方法执行成功后提交事务，出现异常时进行回滚。

**代理模式的核心价值：**

代理对象和目标对象提供相同的功能，代理对象负责控制访问，并在目标方法前后增加公共逻辑，从而实现核心业务和附加功能的解耦。

项目中的事务、数据库访问、鉴权等公共逻辑可以交给 Spring 和 MyBatis 生成的代理对象处理。业务代码只关注核心分析和数据操作，代理负责事务提交回滚、SQL 执行和权限拦截，实现公共能力与业务代码解耦。

## 责任链怎么处理逐级审批？

它将多个处理对象按顺序连接成一条链，请求沿着这条链传递，每个处理对象决定自己处理请求，或者将请求交给下一个处理对象。

**好处：**

- ①将请求发送者和具体处理者解耦；
- ②每个处理者只负责自己的处理范围，符合单一职责；
- ③增加、删除或调整处理者时，不需要修改请求发送者。

**坏处：**

- ①请求可能经过整条链仍然没有被处理；
- ②链条过长时会影响执行效率和问题排查；
- ③处理顺序发生变化时，可能影响最终结果。

**核心组成：**

- 抽象处理者：规定处理请求的方法，并保存下一个处理者；
- 具体处理者：判断自己能否处理请求，不能处理时交给下一个处理者；
- 客户端：负责组装责任链并发起请求。

**实现方式：**

以请假审批为例，组长最多审批 3 天，经理最多审批 7 天，超过 7 天继续交给后面的审批人。

```java
// 抽象处理者
abstract class Approver {
    protected Approver next;

    public void setNext(Approver next) {
        this.next = next;
    }

    public abstract void approve(int days);

    protected void pass(int days) {
        if (next != null) {
            next.approve(days);
        } else {
            System.out.println("没有审批人可以处理");
        }
    }
}

// 具体处理者
class Leader extends Approver {
    public void approve(int days) {
        if (days <= 3) {
            System.out.println("组长审批通过");
        } else {
            pass(days);
        }
    }
}

class Manager extends Approver {
    public void approve(int days) {
        if (days <= 7) {
            System.out.println("经理审批通过");
        } else {
            pass(days);
        }
    }
}

// 组装责任链
class Demo {
    public static void main(String[] args) {
        Approver leader = new Leader();
        Approver manager = new Manager();

        leader.setNext(manager);
        leader.approve(5);
    }
}
```

Approver 是抽象处理者，里面的 next 保存下一个审批人。

Leader 只能处理 3 天以内的请假，超过范围就调用 pass()，把请求交给经理。

Manager 可以处理 7 天以内的请假，超过范围就继续向后传递。

调用 leader.approve(5) 时，请求会先到组长，组长无法处理，再传递给经理，最后由经理审批。

**责任链模式的核心价值：**

将多个处理者按顺序连接起来，让请求沿着链传递，每个处理者只处理自己负责的部分，避免把所有判断逻辑集中在一个类中。

分析请求进入系统后，可以依次经过鉴权、参数校验、限流和权限检查，任何一层失败就立即终止，全部通过后再进入 Agent。这样后续增加校验规则时只需增加处理节点，避免 Controller 堆积大量判断。

## 策略模式怎么替换商品折扣算法？

它定义一系列完成同一目标的算法，将每种算法单独封装起来，并且可以在运行期间互相替换。

**好处：**

- ①将不同算法分开，避免大量 if-else；
- ②新增算法时，只需要增加新的策略类；
- ③每个策略类只负责一种算法，便于维护。

**坏处：**

- ③策略种类很少且逻辑简单时，使用策略模式会显得复杂。

**核心组成：**

- 策略接口：规定所有策略必须实现的方法；
- 具体策略：实现不同的算法；
- 环境类：保存策略对象，并调用策略执行算法。

**实现方式：**

以商品折扣计算为例。

```java
// 策略接口
interface DiscountStrategy {
    double calculate(double price);
}

// 具体策略
class NoDiscount implements DiscountStrategy {
    public double calculate(double price) {
        return price;
    }
}

class VipDiscount implements DiscountStrategy {
    public double calculate(double price) {
        return price * 0.8;
    }
}

// 环境类
class PriceCalculator {
    private DiscountStrategy strategy;

    public PriceCalculator(DiscountStrategy strategy) {
        this.strategy = strategy;
    }

    public double calculate(double price) {
        return strategy.calculate(price);
    }
}

// 使用策略
class Demo {
    public static void main(String[] args) {
        PriceCalculator calculator =
                new PriceCalculator(new VipDiscount());

        System.out.println(calculator.calculate(100));
    }
}
```

DiscountStrategy 是策略接口，规定所有折扣算法都要提供 calculate() 方法。

NoDiscount 和 VipDiscount 是具体策略，分别表示不打折和 VIP 八折。

PriceCalculator 是环境类，它不自己计算折扣，而是保存一个策略对象，并调用策略对象完成计算。

例如 ThreadPoolExecutor 的构造函数需要 传入 任务拒绝策略参数

RejectedExecutionHandler 是一个接口（策略接口），有四个具体实现类（具体策略类）

使用哪一种实现类（具体策略类），是在客户端创建ThreadPoolExecutor (环境类) 时去指定的

项目中不同分析模式可以作为可替换策略，由路由结果选择通用、学习、审查或创作规则，Agent 主流程保持不变。以后增加新模式只增加对应规则，不需要复制整套 Planner、Executor、Critic 流程。

## 分布式锁与业务幂等

互斥约束同一时刻谁能做，幂等约束重复执行会得到什么结果。上一次操作已经完成并释放锁，重试照样能拿到锁。下单可以用业务唯一约束，状态变更可以用条件更新，外部调用需要可查询的业务流水。

沿着 [消息队列](#note-mq) 做一次失败推演。数据提交前宕机、提交后回执丢失、超时后旧任务恢复，各写出一条判断「下一次能不能继续」的依据。
