export const repo = 'https://github.com/Xiaoc7r/JLUCS_Speedrun';
export const guide = '就业攻略',
  course = '课程资料',
  tech = '技术知识体系';
export const categories = [guide, tech, '项目实战', '简历求职', '工具与资源', course];
export const groups = [
  ['写在前面', 'file', ['intro']],
  ['本科就业指南', 'book', ['part-1', 'part-2', 'part-3', 'part-4', 'afterword'], guide],
  [
    tech,
    'layers',
    ['basics', 'java', 'jvm', 'mysql', 'redis', 'spring', 'mq', 'systems', 'agent'],
    tech,
  ],
  ['我的项目', 'code', ['dovideo', 'cityhub'], '项目实战'],
  ['简历与面试', 'case', ['history', 'resume', 'deep-dive', 'interviews'], '简历求职'],
  ['工具与资源', 'box', ['tools', 'courses'], '工具与资源'],
];
export const related = {
  intro: ['s-1-1', 's-3-4', 'note-agent', 'courses'],
  'part-1': ['s-2-1', 's-3-1', 'note-interviews'],
  'part-2': ['note-java', 'note-cityhub', 'note-agent', 'note-dovideo'],
  'part-3': ['note-history', 'note-resume', 'note-deep-dive', 'note-interviews'],
  'part-4': ['note-deep-dive', 'note-tools'],
  'note-agent': ['note-dovideo', 'note-mq', 'note-deep-dive'],
  'note-redis': ['note-cityhub', 'note-mysql', 'note-systems'],
  'note-mq': ['note-cityhub', 'note-dovideo', 'note-redis'],
  'note-jvm': ['note-java', 'note-basics', 'note-dovideo'],
  'note-java': ['note-jvm', 'note-spring', 'note-systems'],
  'note-basics': ['note-jvm', 'courses'],
  'note-spring': ['note-mysql', 'note-java', 'note-systems'],
  'note-mysql': ['note-cityhub', 'note-spring', 'note-redis'],
  'note-systems': ['note-cityhub', 'note-mq', 'note-redis'],
  'note-dovideo': ['note-agent', 'note-mq', 'note-deep-dive'],
  'note-cityhub': ['note-redis', 'note-mysql', 'note-deep-dive'],
  'note-history': ['s-3-4', 'note-resume', 'note-dovideo'],
  'note-resume': ['s-3-5', 'note-tools', 'note-history'],
  'note-deep-dive': ['s-3-9', 'note-dovideo', 'note-cityhub'],
  'note-interviews': ['s-3-7', 's-3-11', 'note-deep-dive'],
  courses: ['note-basics', 'note-java', 'note-tools'],
};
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
          title: key === 'java' ? 'Java' : key.replace('logisim', ' Logisim '),
          text: descriptions[key] || folder,
          meta: year + ' · ' + term,
          href: repo + '/tree/main/' + encodeURIComponent(folder),
        },
      ];
    })
    .sort(
      (a, b) =>
        '一二三四'.indexOf(a.term[1]) - '一二三四'.indexOf(b.term[1]) ||
        a.term.charCodeAt(2) - b.term.charCodeAt(2) ||
        a.title.localeCompare(b.title, 'zh-CN'),
    );
}

export const seeAlso = {
  's-2-6': ['note-dovideo', 'note-cityhub', 'note-java'],
  's-2-8': ['note-agent', 'note-dovideo'],
  's-3-4': ['note-history', 'note-resume', 'note-tools'],
  's-3-7': ['note-interviews'],
  's-3-9': ['note-deep-dive', 'note-mq'],
};
