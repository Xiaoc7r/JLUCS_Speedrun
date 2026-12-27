# 分布式与系统设计

先问清楚一次请求经过哪些机器，再讨论应该加锁、限流、换消息队列，还是根本不用做分布式。

## CAP 为什么不能简单背成三选二？

假设两个节点之间断网，A 接受了写入，B 无法知道最新结果。这时 B 若必须立即成功返回，就可能读到旧值；想保证线性一致性，就可能需要拒绝或等待。网络分区实际发生时，这个取舍才变得尖锐。

CAP 中的可用性有具体定义，不能直接拿月度 SLA 来替换。一家店的展示信息允许短暂陈旧，支付和库存则需要有明确的写入边界与冲突处理。同一个产品里不同操作可以有不同取舍。

## 固定窗口、滑动窗口、漏桶、令牌桶

假设每分钟允许 60 次。固定窗口在上一分钟最后一秒放行 60 次，下一分钟第一秒又能放行 60 次。窗口内没有超额，下游却在两秒里收到了 120 次。

- 滑动窗口按最近一段时间统计，可以记录时间戳，也可以划分小格近似计数。粒度越细，存储和更新成本越高。
- 漏桶用相对稳定的速度放行，队列满了要拒绝或丢弃，适合保护处理速度固定的服务。
- 令牌桶按速率补充令牌，桶容量决定可容忍的短时突发。桶空时就要等待或拒绝。

[CityHub](#note-cityhub) 的抢券入口还要区分按用户限流与保护整个服务。单机都放行 60 次，十台机器合起来就可能放行 600 次。

## 分布式锁与业务幂等

互斥约束同一时刻谁能做，幂等约束重复执行会得到什么结果。上一次操作已经完成并释放锁，重试照样能拿到锁。下单可以用业务唯一约束，状态变更可以用条件更新，外部调用需要可查询的业务流水。

沿着 [消息队列](#note-mq) 做一次失败推演。数据提交前宕机、提交后回执丢失、超时后旧任务恢复，各写出一条判断「下一次能不能继续」的依据。

## 单例模式，什么时候初始化？

设计模式的价值在于控制代码变化范围。单例和工厂方法处理对象创建，代理改变对象组合与访问方式，责任链与策略组织行为。业务很简单时直接实现即可。

下面五段代码分别放进 Singleton.java，独立编译。

饿汉式可用静态成员或静态代码块。枚举单例适合简单场景，静态内部类利用类初始化时机延迟创建。双重检查需要安全发布，下面的 volatile 不能随意删掉。单例作用域还受类加载器影响，更不能拿它当集群范围的锁。

**饿汉式 · 静态字段**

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

**饿汉式 · 静态代码块**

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

**枚举**

```java
public enum Singleton {
    INSTANCE;  // 外界调用时使用 Singleton.INSTANCE 即可
}
```

**懒汉式 · 双重检查**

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

**懒汉式 · 静态内部类**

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

## 工厂方法，谁决定创建哪种支付对象？

业务只依赖支付接口，具体工厂决定生成支付宝还是微信支付实现。多一层工厂的代价是类型与装配变多。只有一两种稳定实现时，先考虑直接注入。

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

## 代理模式，怎样把日志放到调用前后？

静态代理显式持有目标对象并实现同一接口。动态代理在运行时构造代理类，可以把相同的拦截逻辑用于多组接口。回到 [Spring AOP](#note-spring)，关键是这一次调用到底经过了谁。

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

## 责任链，谁来批准这张假条？

请求顺序经过多个处理者，每个处理者决定接手还是交给下一个。写之前先定好无人处理、顺序变更和中途失败的语义。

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

## 策略模式，不同用户的折扣怎么算？

把普通折扣和会员折扣放到同一个接口下。调用方选策略，计算器负责调用。和工厂方法对比，前者关注算法如何替换，后者关注对象如何创建。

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
