import type { AiTask } from '@/shared/lib/ai/types';

const conversationalPrefix =
  /^(?:(?:and|so|please|could you|can you|would you|а|и|тогда|пожалуйста|можешь|можете|et|alors|peux-tu|pourrais-tu|pouvez-vous|s'il te plaît|s'il vous plaît)[\s,]+|(?:请问|能不能|能否|能帮我|帮我|请)[\s，]*)/iu;

const analysisIntents = [
  /^(?:find(?: out)?|look into|check)\s+(?:why|how (?!to find\b)|whether|if|the (?:cause|reason))\b/iu,
  /^(?:найди(?:те)?|поищи(?:те)?|проверь(?:те)?)\s+(?:почему|зачем|как (?!найти\s)|причину)(?![\p{L}\p{N}_])/iu,
  /^(?:trouve(?:r|z)?|cherche(?:r|z)?|vérifie(?:r|z)?)\s+(?:pourquoi|comment (?!trouver\b)|si|la (?:cause|raison))(?=$|[^\p{L}\p{N}_])/iu,
  /(?:为什么|为何|有什么作用|有什么区别|如何工作)/u,
];

const lookupIntents = [
  /^(?:where|find|locate|search(?: the (?:code|repo(?:sitory)?))?(?: for)?|look for|who calls|which (?:files?|modules?|components?|tests?)|show(?: me)? (?:where|(?:all |the )?(?:call sites?|calls|uses|usages|references|implementations|definitions|tests)))\b/iu,
  /^(?:где|найди(?:те)?|отыщи(?:те)?|поищи(?:те)?|в как(?:ом|их) (?:файл(?:е|ах)|модул(?:е|ях)|компонент(?:е|ах)|мест(?:е|ах))|кто (?:вызывает|использует|импортирует)|как найти|какие (?:файлы|модули|компоненты|тесты)|покажи(?:те)? (?:(?:все|мне) )?(?:где|вызовы|использования|реализацию|объявление|тесты|файлы))(?=$|[^\p{L}\p{N}_])/iu,
  /^(?:où|trouve(?:r|z)?|cherche(?:r|z)?|recherche(?:r|z)?|dans quel(?:le)?s? (?:fichiers?|modules?|composants?)|quel(?:le)?s? (?:fichiers?|modules?|composants?|tests?)|qui (?:appelle|utilise|importe)|(?:montre|montrez)(?:-moi)? (?:où|les (?:appels|utilisations|références|tests)))(?=$|[^\p{L}\p{N}_])/iu,
  /^(?:查找|查一下|搜一下|搜索|找一下|找到|找出|列出(?:所有)?(?:调用|引用|测试)|哪些(?:文件|模块|测试))|(?:在哪(?:里|儿|个|些|一行)|哪里(?:调用|使用|定义|实现)|哪个文件|哪些文件|谁(?:调用|引用|使用))/u,
];

export function inferAiTask(question: string): AiTask {
  let text = question.trim().replace(/\s+/g, ' ');
  while (conversationalPrefix.test(text)) {
    text = text.replace(conversationalPrefix, '');
  }

  return !analysisIntents.some((intent) => intent.test(text)) &&
    lookupIntents.some((intent) => intent.test(text))
    ? 'search'
    : 'discuss';
}
