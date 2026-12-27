# Java 基础与进阶

拿一张记录投递状态的表来想。要按投递顺序翻、按公司去重、按岗位 ID 查，三种访问方式决定了你应该用哪种集合。

## Collection 和 Map 是什么关系？

`Collection` 下常用 List、Set、Queue。List 有位置、可重复，Set 强调元素不重复。Map 单独成体系，用键映射值，键不能重复，值可以。

「不重复」跟「无序」是两件事。HashSet 不保证迭代顺序，LinkedHashSet 保留插入顺序，TreeSet 按比较规则排序。Map 也有对应的三种实现。

## ArrayList 为什么要预估容量？

默认构造的 ArrayList 在常见 OpenJDK 实现中懒分配数组。连续追加触发扩容时，需要分配新数组、复制旧引用。常规增长约为原容量的 1.5 倍，最小需求和容量上限都会影响结果。能估计批量结果的大小，就可以少搬几次数组。

`new ArrayList<>(100)` 得到的 `size()` 依然是 0。容量决定能装下多少元素，大小决定现在能访问多少元素。

## LinkedList 做插入一定快吗？

如果已经握着目标位置的迭代器，双向链表插入只要调整相邻节点。先按下标找第十万个元素，再做一次插入，定位本身就可能花 O(n)。ArrayList 中间插入要搬移引用，但随机访问快，连续存储往往对缓存更友好。

Vector 的常用方法带同步。即使单次调用安全，先判断再删除也是两个操作。并发读多写少时可以考虑 CopyOnWriteArrayList，写线程加锁并复制数组，发布新引用，旧迭代器继续看创建时的快照。代价是写放大和额外内存。

## HashMap.put 从哪一步开始？

以 OpenJDK 21 的常规 put 路径为例。

1. 先扰动散列值，容量为 2 的幂时用 `(n - 1) & hash` 定位桶。
2. 空桶直接放入。非空桶先比较散列值，再比较引用或 `equals`，相同键替换旧值。
3. 不同键沿链表或树查找插入位置。向已有 8 个节点的链表追加新节点时会尝试树化，表容量不足 64 会优先扩容。
4. 新增映射后检查阈值。默认负载因子为 0.75，常规扩容时容量翻倍，旧桶中的节点留在原位置或移动到「原位置 + 旧容量」。

**为什么不一开始就用红黑树？** 短链表节点更省空间。碰撞多时普通二叉搜索树可能退化，红黑树能够约束高度。AVL 平衡条件更严格，插入删除的维护成本不同。B+ 树的高扇出则特别适合以页为单位访问的数据库。

[HashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) · [OpenJDK 源码，查找 putVal 和 treeifyBin](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/util/HashMap.java)

## 为什么并发写要换 ConcurrentHashMap？

两个线程看到同一空桶后各自写入，普通 HashMap 可能丢更新。旧版 ConcurrentHashMap 用 Segment 分段锁。JDK 8 起的典型实现遇到空桶用 CAS，冲突时可能锁住桶头并复查位置，扩容时其他线程也能协助迁移。

扩容时，线程遇到 ForwardingNode 可以识别这个桶正在迁移或已经迁移，查找会沿着新表继续。CAS 操作和桶级同步解决的是不同冲突场景，不能笼统地说整张表无锁。

用并发容器做计数时，`get` 再 `put` 仍可能覆盖别人的结果。按键合并可以用 `counts.merge(key, 1, Integer::sum)`。涉及多个键的一致性，还得另划同步边界。

## 迭代器解决什么需求？

底层可能是数组、链表或哈希桶，调用者只需用 `hasNext()` 和 `next()`。增强 for 用于 Iterable 时会借助迭代器，用于数组时直接按下标遍历。

普通集合遍历时，若迭代器支持删除就用它的 `remove()`。不要依赖 ConcurrentModificationException 保证线程安全，快速失败只是尽力发现错误。

## 泛型擦除后还有类型信息吗？

`List<String>` 让编译器检查写入类型，也减少手动强转。编译时类型变量通常被擦除为上界或 Object，必要处插入转换或生成桥接方法。这让泛型集合能和旧有调用方式共存。

两个不同元素类型的 ArrayList 实例可以有同一个运行时类。声明在字段、方法上的泛型签名仍可能通过反射拿到。别把「实例不保留实参」说成「所有泛型信息都消失」。

## 反射和动态代理怎么串起来？

拿到 Class 后可以查构造器、方法、字段和注解，再创建对象或调用方法。依赖注入、插件加载和测试框架都能用到反射。权限、模块边界、运行时异常和重构风险也需要考虑。

JDK 动态代理生成实现指定接口的代理类，调用交给 InvocationHandler。CGLIB 常通过生成子类覆写可拦截方法，final 类不能被继承，private、final 方法不能靠这种方式覆写。接着看 [Spring 事务是怎么被绕过去的](#note-spring)。

## throw、throws 和异常分类

Throwable 下有 Error 和 Exception。RuntimeException、Error 及其子类属于非受检异常。其他受检异常需要被捕获或继续声明抛出。

`throw new IOException(...)` 在当前路径抛出一个异常对象。方法签名上的 `throws IOException` 声明可能传播的异常。重新包装异常时保留 cause，释放资源优先考虑 try-with-resources。

## String 为什么不可变？

作为 HashMap 的键，内容稳定才能让散列值和相等关系保持稳定。字符串常量池、跨线程共享也受益。final 类限制继承，真正的不可变性还需要内部状态不向外暴露、方法不原地改写。

JDK 8 的常见实现用 char 数组。JDK 9 引入 Compact Strings，常见实现用 byte 数组配合编码标识。反复拼接可用 StringBuilder，StringBuffer 对单次操作做同步，多个调用组成的业务步骤仍要单独考虑并发。

## JDK 版本怎么讲？

JDK 5 可以从泛型、增强 for 和并发包切入。JDK 8 可以演示 Lambda、Stream 和 CompletableFuture。JDK 21 可以沿着一次阻塞调用解释 [虚拟线程和并发限制](#note-jvm)。能给出一段具体使用场景，比把版本特性全背一遍更有用。
