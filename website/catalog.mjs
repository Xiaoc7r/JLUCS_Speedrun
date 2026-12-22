export const repo = 'https://github.com/Xiaoc7r/JLUCS_Speedrun';
export const guide = '就业攻略',
  course = '课程资料';
export const categories = [guide, '项目实战', '面试八股', '简历求职', course];

const descriptions = {
  数据结构: 'PTA 题解、栈与队列、字符串匹配、图和树的课程讲义。',
  计组logisim实验: 'Logisim 电路文件和 MIPS 指定指令 CPU 设计报告。',
  操作系统: '操作系统上机实验，按实验目录查阅相关文件。',
  计算机系统结构: '期末问答题、简答题整理和往年复习资料。',
  数据结构实践: 'PTA 实践题、实验报告与报告模板。',
  算法设计与分析: '课程讲义和课后作业，包含分治法等专题。',
  微机系统: '微机系统实验报告，涵盖七次实验。',
  硬件设计: '环境配置、RISC 与 CISC、一级和二级缓存实验。',
  java: 'Java 上机练习与 LAB1 实验文件。',
  Linux: '课程教学安排和 Linux 实验报告。',
  编译原理: '编译原理与实现课程资料及实验文件。',
  计算机图形学: '实验报告、程序文件和图形效果示例。',
  计算机网络: '计算机网络课程作业文档。',
  企业级数据库调优: '实验报告、国产数据库技术与发展综述。',
  嵌入式系统: '嵌入式系统实验报告、课件和打印资料。',
  数据库: '数据库系统概论复习资料、练习与往年试题。',
  微机接口: '微机接口课程的分组文本资料。',
};

export function courses(folders) {
  return folders
    .flatMap((folder) => {
      const match = folder.match(/^(20\d\d)-(大[一二三四][上下])-(.+)$/);
      if (!match) return [];
      const [, year, term, key] = match;
      return [
        {
          id: 'course-' + folder,
          category: course,
          term,
          title: key === 'java' ? 'Java' : key,
          text: descriptions[key] || folder,
          meta: year + ' · ' + term,
          href: repo + '/tree/main/' + encodeURIComponent(folder),
        },
      ];
    })
    .sort((a, b) => a.meta.localeCompare(b.meta, 'zh-CN'));
}

export function arrange(chapters, notes, materials) {
  const summaries = [
    ['本科就业方向的选择与冲突', '保研、考研、留学和直接就业，几条路什么时候开始互相挤占时间？'],
    ['本科就业视角下应该卷什么', '绩点、竞赛、项目、实习和算法，哪些准备更贴近你的目标岗位？'],
    ['可执行的本科就业实践路线', '从投出第一份简历，到实习转正、面试和秋招 Offer 选择。'],
    ['本科就业中的常见误区与决策错误', '聊聊等准备好了才投递、只看公司名气和过早停止面试的代价。'],
  ];
  const items = chapters.map((c, i) => ({
    category: guide,
    id: c.id,
    title: c.title.replace(/^\d+\.\s*/, ''),
    text: summaries.find(([name]) => c.title.includes(name))?.[1] || c.excerpt,
    meta:
      c.id === 'intro'
        ? '前言'
        : c.id === 'afterword'
          ? '后记'
          : '第 ' + i + ' 章 · ' + c.headings.filter((h) => h.depth === 3).length + ' 节',
  }));
  Object.assign(items[0], {
    title: '吉大本科就业攻略',
    text: '从放弃考研到暑期转正，写给吉大学弟学妹的求职经历和一路上的选择。',
    meta:
      chapters.length -
      2 +
      ' 章 · ' +
      chapters.flatMap((c) => c.headings).filter((h) => h.depth === 3).length +
      ' 节',
  });
  const order = [
    'intro',
    'note-dovideo',
    'note-redis',
    'note-resume',
    'course-2024-大二上-数据结构',
    'note-cityhub',
  ];
  const rank = (c) => (order.indexOf(c.id) < 0 ? order.length : order.indexOf(c.id));
  return [...notes, ...items, ...materials].sort((a, b) => rank(a) - rank(b));
}
