// Add new original quotes to any mood list; the quote engine reads the full list.
export const MOOD_QUOTES = {
  happy: [
    { id: 'happy-01', text: 'Let this small happiness be enough for today.', author: 'A note to yourself' },
    { id: 'happy-02', text: 'Joy often arrives quietly, in the moments we almost miss.', author: 'A note to yourself' },
    { id: 'happy-03', text: 'You are allowed to enjoy the good while it is here.', author: 'A note to yourself' },
    { id: 'happy-04', text: 'A bright day is made of little things noticed well.', author: 'A note to yourself' },
    { id: 'happy-05', text: 'Keep a little of this light for the days that feel cloudy.', author: 'A note to yourself' },
  ],
  sad: [
    { id: 'sad-01', text: 'You do not have to feel better all at once.', author: 'A note to yourself' },
    { id: 'sad-02', text: 'Even a quiet step forward is still movement.', author: 'A note to yourself' },
    { id: 'sad-03', text: 'Give yourself the kindness you would offer someone you love.', author: 'A note to yourself' },
    { id: 'sad-04', text: 'A hard feeling can be real without being forever.', author: 'A note to yourself' },
    { id: 'sad-05', text: 'Rest here for a moment; you can begin again gently.', author: 'A note to yourself' },
  ],
  angry: [
    { id: 'angry-01', text: 'Pause long enough to choose what deserves your energy.', author: 'A note to yourself' },
    { id: 'angry-02', text: 'Your feelings can speak without making every decision.', author: 'A note to yourself' },
    { id: 'angry-03', text: 'One slow breath can make room for a wiser next step.', author: 'A note to yourself' },
    { id: 'angry-04', text: 'You can protect your peace and still speak your truth.', author: 'A note to yourself' },
    { id: 'angry-05', text: 'Let the first wave pass before you decide where to go.', author: 'A note to yourself' },
  ],
  calm: [
    { id: 'calm-01', text: 'There is nothing to prove in a moment of peace.', author: 'A note to yourself' },
    { id: 'calm-02', text: 'Be where your feet are; this moment is already yours.', author: 'A note to yourself' },
    { id: 'calm-03', text: 'Slow is a lovely pace when you are truly present.', author: 'A note to yourself' },
    { id: 'calm-04', text: 'Make space for the quiet things that make you feel whole.', author: 'A note to yourself' },
    { id: 'calm-05', text: 'You can let today unfold one gentle moment at a time.', author: 'A note to yourself' },
  ],
  energy: [
    { id: 'energy-01', text: 'Let your excitement point the way, then take one real step.', author: 'A note to yourself' },
    { id: 'energy-02', text: 'Your effort counts, even when nobody else sees it.', author: 'A note to yourself' },
    { id: 'energy-03', text: 'Begin with what you have; momentum can meet you there.', author: 'A note to yourself' },
    { id: 'energy-04', text: 'You can be ambitious and still take care of yourself.', author: 'A note to yourself' },
    { id: 'energy-05', text: 'A little progress today gives tomorrow somewhere to start.', author: 'A note to yourself' },
  ],
  motivation: [
    { id: 'motivation-01', text: 'You can begin again with one honest line.', author: 'A note to yourself' },
    { id: 'motivation-02', text: 'Your day does not need to be remarkable to be worth remembering.', author: 'A note to yourself' },
    { id: 'motivation-03', text: 'Start small: write down one thing you want to remember.', author: 'A note to yourself' },
    { id: 'motivation-04', text: 'A few words can help you meet yourself where you are.', author: 'A note to yourself' },
    { id: 'motivation-05', text: 'There is no perfect way to begin. Put down the first thought.', author: 'A note to yourself' },
  ],
};

export const MOOD_QUOTE_CATEGORIES = [
  { id: 'happy', title: 'A little joy', moodIds: ['001', '008'] },
  { id: 'sad', title: 'A gentle reminder', moodIds: ['002'] },
  { id: 'angry', title: 'Find your balance', moodIds: ['003'] },
  { id: 'calm', title: 'A quiet moment', moodIds: ['004', '005'] },
  { id: 'energy', title: 'Keep your spark', moodIds: ['006', '007'] },
  { id: 'motivation', title: 'One line is a start', moodIds: [] },
];
