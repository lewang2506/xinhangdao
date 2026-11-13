import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Heading} from '@astryxdesign/core/Heading';
import {Stack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import {navigate} from '../App';
import {useStore} from '../store';

/** 入口页：选择端 */
export function Entry() {
  const {resetAll} = useStore();
  return (
    <Center minHeight="100vh" padding={4}>
      <Stack gap={6} width="100%" maxWidth={760}>
        <Stack gap={2}>
          <Heading level={1}>博雅表达力测评中心</Heading>
          <Text type="large" color="secondary">
            演讲视频 AI 打分平台 · 演示环境（选择要进入的端）
          </Text>
        </Stack>
        <Stack gap={4} direction="horizontal" wrap="wrap">
          {(
            [
              ['学生端', '上传演讲视频、查看历史与教师定稿报告', '/student', 'primary'],
              ['教师端', '待批改队列、AI 报告批改定稿、学生视图', '/teacher', 'secondary'],
              ['管理端', '学生白名单、教师账号、班级关系、操作日志', '/admin', 'secondary'],
            ] as const
          ).map(([title, desc, path, variant]) => (
            <Card key={path} padding={5} width={224}>
              <Stack gap={3}>
                <Heading level={3}>{title}</Heading>
                <Text color="secondary" size="sm">
                  {desc}
                </Text>
                <Button label={`进入${title}`} variant={variant} onClick={() => navigate(path)} />
              </Stack>
            </Card>
          ))}
        </Stack>
        <Button label="重置演示数据" variant="ghost" size="sm" onClick={resetAll} />
      </Stack>
    </Center>
  );
}
