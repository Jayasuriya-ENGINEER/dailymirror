import React, { useCallback, useState } from 'react';
import {
  Image,
  ImageBackground,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { getAllDayMoods, getDateKey } from '../utils/storage';
import { getTodayMoodQuote } from '../utils/quoteEngine';
import { MOOD_QUOTE_CATEGORIES } from '../utils/quotes';
import { getMoodSticker, getMoodStyle } from '../stickerpack/moodStickers';
import useTheme from '../theme/useTheme';

const CATEGORY_COLORS = {
  happy: { background: '#DCEBFA', ink: '#334C67', glow: '#F8E9C4', hill: '#8DB7BC', hillDark: '#346F7D' },
  sad: { background: '#E5E5F3', ink: '#45445F', glow: '#F4F1F7', hill: '#A8A7C4', hillDark: '#666B91' },
  angry: { background: '#F4E3DA', ink: '#62443E', glow: '#F8D8C2', hill: '#D6A18C', hillDark: '#8C5D57' },
  calm: { background: '#E4EEE8', ink: '#3C554C', glow: '#F4EDCE', hill: '#9FBFAD', hillDark: '#527C72' },
  energy: { background: '#F4E8D5', ink: '#594630', glow: '#F9D99A', hill: '#D8AA78', hillDark: '#8E7550' },
};

export default function DailyQuotesScreen({ navigation }) {
  const { colors, backgroundImage } = useTheme();
  const [quote, setQuote] = useState(null);
  const [recentMoodIds, setRecentMoodIds] = useState([]);
  const [moodStyle, setMoodStyle] = useState('cloud');

  useFocusEffect(useCallback(() => {
    const parent = navigation.getParent();
    parent?.setOptions({ tabBarStyle: { display: 'none' } });
    let active = true;
    const load = async () => {
      const [dailyQuote, moods, style] = await Promise.all([
        getTodayMoodQuote(),
        getAllDayMoods(),
        getMoodStyle(),
      ]);
      const today = new Date();
      const ids = [1, 2].map(daysAgo => {
        const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
        return moods[getDateKey(date)];
      }).filter(Boolean);
      if (active) {
        setQuote(dailyQuote);
        setRecentMoodIds(ids);
        setMoodStyle(style);
      }
    };
    load();
    return () => {
      active = false;
      parent?.setOptions({ tabBarStyle: undefined });
    };
  }, [navigation]));

  const category = MOOD_QUOTE_CATEGORIES.find(item => item.id === quote?.categoryId);
  const art = CATEGORY_COLORS[quote?.categoryId] || CATEGORY_COLORS.happy;
  const textColor = quote ? art.ink : colors.text;

  const shareQuote = async () => {
    if (!quote) return;
    await Share.share({ message: `“${quote.text}”\n— ${quote.author}` });
  };

  return (
    <View style={[styles.screen, { backgroundColor: art.background }]}>
      <StatusBar hidden />
      {backgroundImage && (
        <ImageBackground source={backgroundImage} resizeMode="cover" style={StyleSheet.absoluteFill} imageStyle={styles.themeImage} />
      )}
      <View style={[styles.tint, { backgroundColor: art.background }]} />
      <View style={[styles.sun, { backgroundColor: art.glow }]} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            onPress={() => navigation.goBack()}
            style={styles.iconButton}
          >
            <Ionicons name="arrow-back" size={25} color={textColor} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: textColor }]}>A NOTE FOR TODAY</Text>
          <View style={styles.iconButton} />
        </View>

        <View style={styles.quoteArea}>
          <View style={styles.moodRow}>
            {recentMoodIds.length > 0 ? recentMoodIds.map((moodId, index) => (
              <Image
                key={`${moodId}-${index}`}
                source={getMoodSticker(moodId, moodStyle)}
                style={[styles.moodSticker, index > 0 && styles.secondSticker]}
                accessibilityLabel="Recent mood sticker"
              />
            )) : <Ionicons name="sparkles-outline" size={23} color={textColor} />}
            <Text style={[styles.categoryLabel, { color: textColor }]}>
              {category?.title || 'A little reminder'}
            </Text>
          </View>
          <Text style={[styles.quoteMark, { color: textColor }]}>{'“'}</Text>
          <Text style={[styles.quoteText, { color: textColor }]}>
            {quote?.text || 'A kind thought is on its way.'}
          </Text>
          <Text style={[styles.author, { color: textColor }]}>— {quote?.author || 'A note to yourself'}</Text>
        </View>

        <View style={styles.bottomArea}>
          <View style={[styles.backHill, { backgroundColor: art.hill }]} />
          <View style={[styles.frontHill, { backgroundColor: art.hillDark }]} />
          <View style={styles.bottomActions}>
            <View style={styles.context}>
              <Text style={[styles.contextTitle, { color: '#FFFFFF' }]}>A MOMENT FOR YOURSELF</Text>
              <Text style={styles.contextText}>A little thought to carry with you</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Share today's quote"
              onPress={shareQuote}
              style={styles.shareButton}
            >
              <Ionicons name="share-social-outline" size={23} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  safeArea: { flex: 1 },
  themeImage: { opacity: 0.12 },
  tint: { ...StyleSheet.absoluteFillObject, opacity: 0.72 },
  sun: { position: 'absolute', width: 240, height: 240, borderRadius: 120, left: -95, bottom: 115, opacity: 0.58 },
  topBar: { height: 54, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 11, letterSpacing: 2.2, fontWeight: '700' },
  quoteArea: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 31, paddingBottom: 24 },
  moodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 26, minHeight: 34 },
  moodSticker: { width: 31, height: 31, resizeMode: 'contain' },
  secondSticker: { marginLeft: -7 },
  categoryLabel: { marginLeft: 9, fontSize: 12, letterSpacing: 1.4, fontWeight: '700', textTransform: 'uppercase' },
  quoteMark: { fontFamily: 'Georgia', fontSize: 64, lineHeight: 65, opacity: 0.48, height: 46 },
  quoteText: { fontFamily: 'Georgia', fontSize: 32, lineHeight: 43, textAlign: 'center', fontWeight: '500' },
  author: { marginTop: 28, fontFamily: 'Georgia', fontSize: 17, fontWeight: '600' },
  bottomArea: { height: 180, justifyContent: 'flex-end' },
  backHill: { position: 'absolute', bottom: 32, left: -30, right: -20, height: 105, borderTopLeftRadius: 120, borderTopRightRadius: 95, transform: [{ skewY: '-5deg' }], opacity: 0.9 },
  frontHill: { position: 'absolute', bottom: -45, left: -40, right: -25, height: 125, borderTopLeftRadius: 110, borderTopRightRadius: 130, transform: [{ skewY: '4deg' }] },
  bottomActions: { zIndex: 1, minHeight: 91, paddingHorizontal: 25, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  context: { flex: 1, paddingRight: 12 },
  contextTitle: { fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  contextText: { color: 'rgba(255,255,255,0.82)', fontSize: 12, marginTop: 7 },
  shareButton: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.17)' },
});
