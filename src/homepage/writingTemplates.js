export const WRITING_TEMPLATES = [
  {
    id: 'daily-journal',
    title: 'Daily Journal',
    description: 'A little recap of today, one moment at a time.',
    image: require('../dairy_template/daily_journal_dairy_result.webp'),
    questions: [
      'What happened today?',
      'What was the best part of your day?',
      'Was anything challenging?',
      'What do you want to remember?',
    ],
  },
  {
    id: 'gratitude-diary',
    title: 'Gratitude Diary',
    description: 'Notice the people and little things you appreciate.',
    image: require('../dairy_template/Gratitude_Diary_result.webp'),
    questions: [
      "What are three things you're grateful for?",
      'Who made you smile today?',
      'What simple moment made you happy?',
    ],
  },
  {
    id: 'self-care-diary',
    title: 'Self-Care Diary',
    description: 'Check in with yourself and what you need.',
    image: require('../dairy_template/Self_Care_Diary_result.webp'),
    questions: [
      'How are you really feeling?',
      "What's been bothering you lately?",
      'What do you need more of right now?',
      "What's one kind thing you can do for yourself?",
    ],
  },
  {
    id: 'learning-growth',
    title: 'Learning & Growth',
    description: 'Capture what you learned and how you are growing.',
    image: require('../dairy_template/Learning_Growth_dairy_result.webp'),
    questions: [
      'What new thing did you learn today?',
      'What challenged your understanding?',
      'What progress are you proud of?',
      'What would you like to improve?',
    ],
  },
  {
    id: 'memory-keeper',
    title: 'Memory Keeper',
    description: 'Hold on to a special moment and why it matters.',
    image: require('../dairy_template/Memory_Keeper_dairy_result.webp'),
    questions: [
      'What special moment happened?',
      'Who was with you?',
      'What made this moment meaningful?',
      'How do you want to remember it?',
    ],
  },
  {
    id: 'brain-dump',
    title: 'Brain Dump',
    description: 'Make space by getting all those thoughts out.',
    image: require('../dairy_template/Brain_Dump_dairy_result.webp'),
    questions: [
      "What's occupying your mind right now?",
      'What thoughts keep coming back?',
      'Is there anything you need to let go of?',
    ],
  },
  {
    id: 'letter-to-future-me',
    title: 'Letter to Future Me',
    description: 'Write a note for the person you are becoming.',
    image: require('../dairy_template/future_plan_dairy_result.webp'),
    questions: [
      'Where are you in life right now?',
      'What are you hoping to achieve?',
      'What are you worried about?',
      'What advice would you give your future self?',
      'What do you hope never changes?',
    ],
  },
];

export const TEMPLATE_ANSWERS_BLOCK_ID = 'template_answers';

export const formatTemplateAnswers = (template, answers = {}) =>
  template.questions
    .map((question, index) => {
      const answer = answers[index]?.trim();
      return answer ? `${question}\n${answer}` : null;
    })
    .filter(Boolean)
    .join('\n\n');
