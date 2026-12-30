import AsyncStorage from '@react-native-async-storage/async-storage';

import { getAllDayMoods, getDateKey, getEntries } from './storage';
import { MOOD_QUOTES, MOOD_QUOTE_CATEGORIES } from './quotes';

const QUOTE_STATE_KEY = '@daily_mirror_mood_quote_state_v1';

const getCategoryForMood = moodId =>
  MOOD_QUOTE_CATEGORIES.find(category => category.moodIds.includes(moodId))?.id;

const asLocalDate = dateKey => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const writtenDayKeys = entries => new Set((entries || [])
  .filter(entry => entry.date && (
    entry.title?.trim() || entry.text?.trim() || entry.imageUris?.length ||
    entry.audioAttachments?.length || entry.imageUri || entry.audioUri
  ))
  .map(entry => getDateKey(entry.date)));

const getDaysSinceLastEntry = (targetKey, writtenDays) => {
  const targetDate = asLocalDate(targetKey);
  const lastWrittenDate = [...writtenDays]
    .filter(dateKey => dateKey <= targetKey)
    .sort()
    .at(-1);
  if (!lastWrittenDate) return Infinity;
  return Math.round((targetDate - asLocalDate(lastWrittenDate)) / 86400000);
};

const getRecentMoodCategory = (targetDate, moods) => {
  const recentCategories = [1, 2].map(daysAgo => {
    const date = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate() - daysAgo);
    return getCategoryForMood(moods[getDateKey(date)]);
  }).filter(Boolean);

  if (!recentCategories.length) return 'happy';
  if (recentCategories[0] === recentCategories[1]) return recentCategories[0];
  return recentCategories[0]; // When they differ, follow the most recent saved mood.
};

const loadQuoteState = async () => {
  const saved = await AsyncStorage.getItem(QUOTE_STATE_KEY);
  const state = saved ? JSON.parse(saved) : {};
  return {
    daily: state.daily || {},
    seenByCategory: state.seenByCategory || {},
  };
};

export const getMoodQuoteForDate = async (targetDate = new Date()) => {
  try {
    const date = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    const dateKey = getDateKey(date);
    const state = await loadQuoteState();
    if (state.daily[dateKey]) return state.daily[dateKey];

    const [moods, entries] = await Promise.all([getAllDayMoods(), getEntries()]);
    const writtenDays = writtenDayKeys(entries);
    const categoryId = getDaysSinceLastEntry(dateKey, writtenDays) >= 2
      ? 'motivation'
      : getRecentMoodCategory(date, moods);
    const quotes = MOOD_QUOTES[categoryId] || MOOD_QUOTES.happy;
    const seen = state.seenByCategory[categoryId] || [];
    let available = quotes.filter(quote => !seen.includes(quote.id));

    // Restart a category's cycle only after all of its quotes have been used.
    if (!available.length) available = quotes;
    const quote = available[Math.floor(Math.random() * available.length)];
    const result = { ...quote, categoryId };
    state.daily[dateKey] = result;
    state.seenByCategory[categoryId] = available === quotes
      ? [quote.id]
      : [...seen, quote.id];
    await AsyncStorage.setItem(QUOTE_STATE_KEY, JSON.stringify(state));
    return result;
  } catch (error) {
    console.error('Error choosing daily mood quote:', error);
    return { ...MOOD_QUOTES.motivation[0], categoryId: 'motivation' };
  }
};

export const getTodayMoodQuote = () => getMoodQuoteForDate(new Date());

// Prepare a rolling week of one-time notifications with one consistent quote per day.
export const prepareUpcomingMoodQuotes = async (dayCount = 7) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrowKey = getDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  const state = await loadQuoteState();

  Object.keys(state.daily).forEach(dateKey => {
    if (dateKey >= tomorrowKey) delete state.daily[dateKey];
  });

  // Rebuild consumed IDs from the retained quote history before reserving next week's quotes.
  const seenByCategory = {};
  Object.entries(state.daily)
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([, quote]) => {
      if (!quote?.categoryId || !quote?.id) return;
      const seen = seenByCategory[quote.categoryId] || [];
      seenByCategory[quote.categoryId] = seen.includes(quote.id)
        ? [quote.id]
        : [...seen, quote.id];
    });
  state.seenByCategory = seenByCategory;
  await AsyncStorage.setItem(QUOTE_STATE_KEY, JSON.stringify(state));

  const quotes = [];
  for (let dayOffset = 0; dayOffset <= dayCount; dayOffset += 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + dayOffset);
    quotes.push({ date, quote: await getMoodQuoteForDate(date) });
  }
  return quotes;
};
