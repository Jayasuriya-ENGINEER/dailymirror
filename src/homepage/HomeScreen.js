import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Dimensions,
  ScrollView,
  TouchableWithoutFeedback,
  Image,
  ImageBackground,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import {
  getEntries,
  getAllDayMoods,
} from '../utils/storage';

import {
  MOODS,
  getMoodSticker,
  getMoodStyle,
} from '../stickerpack/moodStickers';

import ThemeSelector from './ThemeSelector';
import useTheme from '../theme/useTheme';
import { getImageRegionTextColor } from '../theme/imageRegionContrast';


const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const PEEK_HEIGHT = 72;
const PANEL_HEIGHT = SCREEN_HEIGHT * 0.85;

const OPEN_Y = 0;
const CLOSED_Y = PANEL_HEIGHT - PEEK_HEIGHT;

// WATER RIPPLE SETTINGS
const RIPPLE_DURATION = 1900;
const RIPPLE_START_OPACITY = 0.7;
const RIPPLE_END_SCALE = 1.7;

const clamp = (v, min, max) =>
  Math.min(Math.max(v, min), max);

// MOOD CHART COLORS

const MOOD_COLORS = [
  '#FF8C8C',
  '#A98AEF',
  '#F5C66D',
  '#75D9B5',
  '#82B9E8',
  '#F29AC2',
  '#B9D978',
  '#E6A17D',
];

const HOME_WRITING_PROMPTS = [
  'What happened today?',
  "What's on your mind today?",
  "Let's start writing something...",
  'What would you like to remember?',
];


// HORIZONTAL MOOD BAR CHART

function MoodBarChart({ data, total, colors, moodStyle }) {
  const maxCount = Math.max(1, ...data.map(mood => mood.count));
  const sortedMoods = [...data].sort((first, second) => second.count - first.count);

  return (
    <View style={styles.moodBars}>
      {total === 0 && (
        <Text style={[styles.emptyChartText, { color: colors.textSecondary }]}>
          No moods recorded this month
        </Text>
      )}

      {sortedMoods.map(mood => {
        const color = MOOD_COLORS[Number(mood.id) - 1] || '#AAAAAA';
        const sticker = getMoodSticker(mood.id, moodStyle);
        const relativeWidth = Math.round((mood.count / maxCount) * 100);
        const share = total > 0 ? Math.round((mood.count / total) * 100) : 0;

        return (
          <View key={mood.id} style={styles.moodBarRow}>
            <View style={styles.moodBarHeading}>
              <View style={styles.moodBarIdentity}>
                {sticker && (
                  <Image source={sticker} style={styles.moodBarSticker} resizeMode="contain" />
                )}
                <Text
                  numberOfLines={1}
                  style={[styles.moodBarName, { color: colors.text }]}
                >
                  {mood.name}
                </Text>
              </View>
              <Text style={[styles.moodBarMetric, { color: colors.textSecondary }]}>
                {mood.count} · {share}%
              </Text>
            </View>
            <View style={[styles.moodBarTrack, { backgroundColor: colors.surfaceSecondary }]}>
              <View
                style={[
                  styles.moodBarFill,
                  { width: `${relativeWidth}%`, backgroundColor: color },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}


// HOME SCREEN

export default function HomeScreen({ navigation }) {

  const [latestNote, setLatestNote] = useState(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [typedPrompt, setTypedPrompt] = useState('');
  const promptOpacity = useRef(new Animated.Value(1)).current;
  const [rippleOneScale] = useState(() => new Animated.Value(1));
  const [rippleOneOpacity] = useState(() => new Animated.Value(RIPPLE_START_OPACITY));
  const [rippleTwoScale] = useState(() => new Animated.Value(1));
  const [rippleTwoOpacity] = useState(() => new Animated.Value(RIPPLE_START_OPACITY));

  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const [playingNoteId, setPlayingNoteId] = useState(null);

  // Theme selector
  const [showThemeSelector, setShowThemeSelector] = useState(false);

  // Current theme
  const { colors, backgroundImage, isDark, accent, navbarAppearance } = useTheme();
  const moodBoardColors = navbarAppearance === 'dark'
    ? {
        ...colors,
        surface: '#202530',
        text: '#F5F6FA',
        textSecondary: '#C5CAD4',
        muted: '#9299A8',
        border: '#3A414F',
      }
    : colors;
  const safeAreaInsets = useSafeAreaInsets();
  const fallbackTextColor = isDark ? '#FFFFFF' : '#222222';
  const [imageLayout, setImageLayout] = useState(null);
  const [screenContentLayout, setScreenContentLayout] = useState(null);
  const [backgroundContainerLayout, setBackgroundContainerLayout] = useState(null);
  const [topBarLayout, setTopBarLayout] = useState(null);
  const [themeButtonLayout, setThemeButtonLayout] = useState(null);
  const [dateLayout, setDateLayout] = useState(null);
  const [centerLayout, setCenterLayout] = useState(null);
  const [regionTextColors, setRegionTextColors] = useState(null);
  const homeTextColor = regionTextColors?.center || fallbackTextColor;

  useFocusEffect(useCallback(() => {
    if (isPanelOpen) return undefined;

    const makeRipple = (scale, opacity) => Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(scale, {
          toValue: RIPPLE_END_SCALE,
          duration: RIPPLE_DURATION,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: RIPPLE_DURATION,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(scale, { toValue: 1, duration: 0, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: RIPPLE_START_OPACITY, duration: 0, useNativeDriver: true }),
    ]));

    const firstRipple = makeRipple(rippleOneScale, rippleOneOpacity);
    const secondRipple = makeRipple(rippleTwoScale, rippleTwoOpacity);
    firstRipple.start();
    // Start the second ring half a cycle later so the two stay evenly spaced
    const secondRippleTimer = setTimeout(() => secondRipple.start(), RIPPLE_DURATION / 2);

    return () => {
      clearTimeout(secondRippleTimer);
      firstRipple.stop();
      secondRipple.stop();
    };
  }, [isPanelOpen, rippleOneOpacity, rippleOneScale, rippleTwoOpacity, rippleTwoScale]));

  useEffect(() => {
    let cancelled = false;
    setRegionTextColors(null);
    if (!backgroundImage || !imageLayout || !screenContentLayout || !backgroundContainerLayout || !topBarLayout || !themeButtonLayout || !dateLayout || !centerLayout) return () => { cancelled = true; };

    // Child onLayout coordinates are relative to their immediate parent. Include
    // both nested offsets so the crop maps to the visible photo under the safe area.
    const offsetY = safeAreaInsets.top + (screenContentLayout.y || 0) + (backgroundContainerLayout.y || 0);
    const viewport = { width: imageLayout.width, height: imageLayout.height };
    Promise.all([
      getImageRegionTextColor(backgroundImage, viewport, { ...themeButtonLayout, y: themeButtonLayout.y + topBarLayout.y + offsetY }),
      getImageRegionTextColor(backgroundImage, viewport, { ...dateLayout, y: dateLayout.y + topBarLayout.y + offsetY }),
      getImageRegionTextColor(backgroundImage, viewport, {
        ...centerLayout,
        y: centerLayout.y + offsetY,
      }),
    ]).then(([themeButton, date, center]) => {
      if (!cancelled) setRegionTextColors({ themeButton, date, center });
    });
    return () => { cancelled = true; };
  }, [backgroundImage, imageLayout, safeAreaInsets.top, screenContentLayout, backgroundContainerLayout, topBarLayout, themeButtonLayout, dateLayout, centerLayout]);

  // Audio player
  const audioPlayer = useAudioPlayer();
  const audioStatus = useAudioPlayerStatus(audioPlayer);

  useEffect(() => {
    if (audioStatus.didJustFinish) {
      setPlayingNoteId(null);
    }
  }, [audioStatus.didJustFinish]);

  // Panel animation
  const panY = useRef(
    new Animated.Value(CLOSED_Y)
  ).current;

  const settledY = useRef(CLOSED_Y);

  const dragStartY = useRef(CLOSED_Y);


  // MOOD DATA

  const [dailyMoods, setDailyMoods] = useState({});

  const [moodStyle, setMoodStyle] = useState('cloud');

  const [selectedMonth, setSelectedMonth] = useState(
    () => new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      1
    )
  );

  const [monthEntries, setMonthEntries] = useState([]);

  useFocusEffect(
    useCallback(() => {
      let timeoutId;
      let characterCount = 0;
      let active = true;
      const prompt = HOME_WRITING_PROMPTS[promptIndex];

      setTypedPrompt('');
      promptOpacity.setValue(1);

      const tick = () => {
        if (!active) return;

        characterCount += 1;
        setTypedPrompt(prompt.slice(0, characterCount));

        if (characterCount >= prompt.length) {
          timeoutId = setTimeout(() => {
            Animated.timing(promptOpacity, {
              toValue: 0,
              duration: 650,
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (active && finished) {
                setTypedPrompt('');
                setPromptIndex(index => (index + 1) % HOME_WRITING_PROMPTS.length);
              }
            });
          }, 2500);
        } else {
          timeoutId = setTimeout(tick, 42);
        }
      };

      timeoutId = setTimeout(tick, 250);
      return () => {
        active = false;
        clearTimeout(timeoutId);
        setTypedPrompt('');
        promptOpacity.stopAnimation();
      };
    }, [promptIndex])
  );


  // LOAD HOME DATA

  useFocusEffect(
    useCallback(() => {

      let active = true;

      const loadData = async () => {

        try {

          const [entries, moods, style] = await Promise.all([
            getEntries(),
            getAllDayMoods(),
            getMoodStyle(),
          ]);

          if (!active) return;

          setLatestNote(
            entries.length > 0 ? entries[0] : null
          );

          setDailyMoods(moods);

          setMoodStyle(style);

          setMonthEntries(
            entries.filter(entry => {

              if (!entry.date) return false;

              const date = new Date(entry.date);

              return (
                date.getMonth() === selectedMonth.getMonth() &&
                date.getFullYear() === selectedMonth.getFullYear()
              );
            })
          );

        } catch (error) {

          console.error(
            'Home data loading error:',
            error
          );

        }
      };

      loadData();

      return () => {
        active = false;
      };

    }, [selectedMonth])
  );


  // MONTH NAVIGATION

  const changeMonth = (direction) => {

    setSelectedMonth(previous =>
      new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      )
    );
  };


  const displayedMonth = selectedMonth.toLocaleDateString(
    'en-US',
    {
      month: 'long',
      year: 'numeric',
    }
  );


  // MONTHLY STATISTICS

  const moodTotal = Object.keys(dailyMoods).filter(key => {

    const [year, month] = key.split('-').map(Number);

    return (
      year === selectedMonth.getFullYear() &&
      month === selectedMonth.getMonth() + 1
    );

  }).length;


  const photoTotal = monthEntries.reduce(
    (total, entry) => {

      return total + (
        entry.imageUris?.length ||
        (entry.imageUri ? 1 : 0)
      );

    },
    0
  );


  // INDIVIDUAL MOOD COUNTS

  const moodDistribution = MOODS.map(mood => ({

    ...mood,

    count: Object.entries(dailyMoods).filter(
      ([dateKey, moodId]) =>

        dateKey.startsWith(
          `${selectedMonth.getFullYear()}-${String(
            selectedMonth.getMonth() + 1
          ).padStart(2, '0')}-`
        ) && moodId === mood.id

    ).length,

  }));


  // AUDIO PLAYBACK

  const playNoteAudio = async (audioUri, noteId) => {

    if (!audioUri) return;

    try {

      if (playingNoteId === noteId) {

        audioPlayer.pause();
        await audioPlayer.seekTo(0);

        setPlayingNoteId(null);

        return;
      }

      if (playingNoteId) {
        audioPlayer.pause();
      }

      audioPlayer.replace({
        uri: audioUri,
      });

      audioPlayer.play();

      setPlayingNoteId(noteId);

    } catch (error) {

      console.error('Error playing audio:', error);

    }
  };


  // PANEL ANIMATION

  const snapPanel = useCallback(
    (toValue) => {

      settledY.current = toValue;

      setIsPanelOpen(toValue === OPEN_Y);

      Animated.spring(panY, {
        toValue,
        useNativeDriver: true,
        bounciness: 4,
        speed: 12,
      }).start();

    },
    [panY]
  );


  // DRAG GESTURE

  const panResponder = useRef(
    PanResponder.create({

      onStartShouldSetPanResponder: () => true,

      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dy) > 5 &&
        Math.abs(g.dy) > Math.abs(g.dx),

      onPanResponderGrant: () => {

        panY.stopAnimation(v => {
          dragStartY.current = v;
        });

      },

      onPanResponderMove: (_, g) => {

        panY.setValue(
          clamp(
            dragStartY.current + g.dy,
            OPEN_Y,
            CLOSED_Y
          )
        );

      },

      onPanResponderRelease: (_, g) => {

        const endY = clamp(
          dragStartY.current + g.dy,
          OPEN_Y,
          CLOSED_Y
        );

        if (Math.abs(g.dy) < 5 && Math.abs(g.vy) < 0.1) {

          snapPanel(
            settledY.current === OPEN_Y
              ? CLOSED_Y
              : OPEN_Y
          );

        } else if (g.vy < -0.5) {

          snapPanel(OPEN_Y);

        } else if (g.vy > 0.5) {

          snapPanel(CLOSED_Y);

        } else {

          snapPanel(
            endY < CLOSED_Y / 2
              ? OPEN_Y
              : CLOSED_Y
          );

        }

      },

      onPanResponderTerminate: () => {
        snapPanel(settledY.current);
      },

    })
  ).current;


  const backdropOpacity = panY.interpolate({
    inputRange: [OPEN_Y, CLOSED_Y],
    outputRange: [0.35, 0],
    extrapolate: 'clamp',
  });


  const plusOpacity = panY.interpolate({
    inputRange: [OPEN_Y, CLOSED_Y],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });


  // HOME UI

  return (

    <ImageBackground
      key={backgroundImage?.uri || backgroundImage}
      source={backgroundImage}
      style={[
        styles.container,
        !backgroundImage && { backgroundColor: colors.background },
      ]}
      resizeMode="cover"
      onLayout={({ nativeEvent }) => setImageLayout(nativeEvent.layout)}
    >
      {backgroundImage && (
        <View pointerEvents="none" style={styles.imageOverlay} />
      )}

      <SafeAreaView
        style={styles.screenContent}
        edges={['top']}
        onLayout={({ nativeEvent }) => setScreenContentLayout(nativeEvent.layout)}
      >

      {/* BACKGROUND HOME SCREEN */}

      <View
        style={styles.backgroundContainer}
        onLayout={({ nativeEvent }) => setBackgroundContainerLayout(nativeEvent.layout)}
      >

        {/* TOP BAR */}

          <View style={styles.topBar} onLayout={({ nativeEvent }) => setTopBarLayout(nativeEvent.layout)}>

          {/* THEME BUTTON */}

          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setShowThemeSelector(true)}
            onLayout={({ nativeEvent }) => setThemeButtonLayout(nativeEvent.layout)}
          >

            <Ionicons
              name="color-palette-outline"
              size={26}
              color={regionTextColors?.themeButton || fallbackTextColor}
            />


          </TouchableOpacity>


          <Text style={[
            styles.dateText,
            { color: regionTextColors?.date
              ? (regionTextColors.date === '#FFFFFF' ? '#F3F3F3' : '#666666')
              : (isDark ? '#F3F3F3' : '#666666') },
             // {textAlign: 'center', flex: 1, marginHorizontal: 12}
          ]}
            onLayout={({ nativeEvent }) => setDateLayout(nativeEvent.layout)}
          >

            {new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}

          </Text>


        </View>


        {/* CENTER CONTENT */}

        <View style={styles.centerContent} onLayout={({ nativeEvent }) => setCenterLayout(nativeEvent.layout)}>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${HOME_WRITING_PROMPTS[promptIndex]} Start writing`}
            accessibilityHint="Opens a new diary entry with this writing prompt."
            activeOpacity={0.85}
            onPress={() => navigation.navigate('FreshNote', {
              writingPrompt: HOME_WRITING_PROMPTS[promptIndex],
            })}
            style={styles.promptTapTarget}
          >
            <Animated.Text style={[
              styles.promptText,
              { color: homeTextColor, opacity: promptOpacity },
            ]}>
              {typedPrompt}
            </Animated.Text>
          </TouchableOpacity>

        </View>

      </View>


      {/* BACKDROP */}

      {latestNote && (

        <TouchableWithoutFeedback
          onPress={() => snapPanel(CLOSED_Y)}
        >

          <Animated.View
            pointerEvents={isPanelOpen ? 'auto' : 'none'}
            style={[
              StyleSheet.absoluteFill,
              styles.backdrop,
              { opacity: backdropOpacity },
            ]}
          />

        </TouchableWithoutFeedback>

      )}


      {/* SLIDE-UP PANEL */}

      {latestNote && (

        <Animated.View

          style={[
            styles.panelContainer,
            {
              backgroundColor: moodBoardColors.surface,
              borderTopColor: moodBoardColors.border,
            },
            { transform: [{ translateY: panY }] },
          ]}

          {...(isPanelOpen ? {} : panResponder.panHandlers)}

        >

          {/* DRAG HANDLE */}

          <View
            style={[
              styles.dragHandleArea,
              { borderBottomColor: moodBoardColors.border },
            ]}
            {...panResponder.panHandlers}
          >

            <View style={[
              styles.dragIndicator,
              { backgroundColor: moodBoardColors.muted },
            ]} />

            <Text style={[
              styles.noteDate,
              { color: accent },
              { textAlign: 'center' },
            ]}>
              MOOD BOARD
            </Text>

          </View>


          {/* MOOD BOARD SCROLL VIEW */}

          <ScrollView

            style={styles.panelContent}

            contentContainerStyle={{
              paddingBottom: 120,
            }}

            showsVerticalScrollIndicator={false}

            scrollEnabled={isPanelOpen}

            bounces={false}

          >

            {/* MONTH HEADER */}

            <View style={styles.monthHeader}>

              <View style={styles.monthSelector}>

                <TouchableOpacity
                  onPress={() => changeMonth(-1)}
                  style={styles.monthArrow}
                >

                  <Ionicons
                    name="chevron-back"
                    size={21}
                    color={moodBoardColors.textSecondary}
                  />

                </TouchableOpacity>


                <Text style={[
                  styles.monthTitle,
                  { color: moodBoardColors.text },
                ]}>
                  {displayedMonth}
                </Text>


                <TouchableOpacity
                  onPress={() => changeMonth(1)}
                  style={styles.monthArrow}
                >

                  <Ionicons
                    name="chevron-forward"
                    size={21}
                    color={moodBoardColors.textSecondary}
                  />

                </TouchableOpacity>

              </View>


              <Ionicons
                name="calendar-outline"
                size={23}
                color={accent}
              />

            </View>


            {/* MONTHLY STATISTICS */}

            <View style={[
              styles.monthStats,
              { backgroundColor: accent },
            ]}>

              <View style={styles.statItem}>

                <Text style={[
                  styles.statNumber,
                  { color: moodBoardColors.primaryText },
                ]}>
                  {monthEntries.length}
                </Text>

                <Text style={[
                  styles.statLabel,
                  { color: moodBoardColors.primaryText },
                ]}>
                  Entries
                </Text>

              </View>


              <View style={styles.statItem}>

                <Text style={[
                  styles.statNumber,
                  { color: moodBoardColors.primaryText },
                ]}>
                  {moodTotal}
                </Text>

                <Text style={[
                  styles.statLabel,
                  { color: moodBoardColors.primaryText },
                ]}>
                  Moods
                </Text>

              </View>


              <View style={styles.statItem}>

                <Text style={[
                  styles.statNumber,
                  { color: moodBoardColors.primaryText },
                ]}>
                  {photoTotal}
                </Text>

                <Text style={[
                  styles.statLabel,
                  { color: moodBoardColors.primaryText },
                ]}>
                  Photos
                </Text>

              </View>

            </View>


            {/* MONTHLY MOOD BAR CHART */}

            <View style={[
              styles.moodBoard,
              {
                backgroundColor: 'transparent',
                borderColor: 'transparent',
              },
            ]}>

              <View style={styles.chartHeader}>

                <Text style={[
                  styles.sectionHeading,
                  { color: moodBoardColors.text },
                ]}>
                  All My Moods
                </Text>

                <Ionicons
                  name="bar-chart-outline"
                  size={21}
                  color={accent}
                />

              </View>


              <MoodBarChart
                data={moodDistribution}
                total={moodTotal}
                colors={moodBoardColors}
                moodStyle={moodStyle}
              />

            </View>

          </ScrollView>

        </Animated.View>

      )}


      {/* FLOATING PLUS BUTTON */}

      <Animated.View

        pointerEvents={isPanelOpen ? 'none' : 'auto'}

        style={[
          styles.plusWrap,
          { opacity: plusOpacity },
        ]}

      >

        <Animated.View
          pointerEvents="none"
          style={[
            styles.plusRipple,
            {
              borderColor: accent,
              opacity: rippleOneOpacity,
              transform: [{ scale: rippleOneScale }],
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.plusRipple,
            {
              borderColor: accent,
              opacity: rippleTwoOpacity,
              transform: [{ scale: rippleTwoScale }],
            },
          ]}
        />

        <TouchableOpacity

          style={[
            styles.plusButton,
            { backgroundColor: accent },
          ]}

          accessibilityRole="button"
          accessibilityLabel="Start a new diary entry"
          onPress={() => navigation.navigate('FreshNote', {
            writingPrompt: HOME_WRITING_PROMPTS[promptIndex],
          })}

        >

          <Ionicons
            name="add"
            size={40}
            color={colors.primaryText}
          />

        </TouchableOpacity>

      </Animated.View>


      {/* THEME SELECTOR MODAL */}

      <ThemeSelector
        visible={showThemeSelector}
        onClose={() => setShowThemeSelector(false)}
      />

      </SafeAreaView>
    </ImageBackground>

  );
}


// STYLES

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },

  imageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
  },

  screenContent: {
    flex: 1,
  },

  backgroundContainer: {
    flex: 1,
  },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },

  iconButton: {
    padding: 5,
  },

  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },

  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingBottom: 80,
  },

  promptTapTarget: {
    alignItems: 'center',
    width: '100%',
  },

  promptText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#222',
    textAlign: 'center',
    lineHeight: 42,
    marginBottom: 10,
  },

  cursorPlaceholder: {
    width: 4,
    height: 35,
    marginTop: 10,
    marginBottom: 20,
  },

  // BACKDROP

  backdrop: {
    backgroundColor: '#000',
    zIndex: 15,
  },


  // FLOATING BUTTON

  plusWrap: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    width: 70,
    height: 70,
    zIndex: 30,
    elevation: 30,
  },

  plusRipple: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2.5,
  },

  plusButton: {
    width: 70,
    height: 70,
    backgroundColor: '#222',
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },


  // SLIDE-UP PANEL

  panelContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: PANEL_HEIGHT,
    backgroundColor: '#FFF',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    borderTopWidth: 1,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -3,
    },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 20,
    zIndex: 20,
  },

  dragHandleArea: {
    paddingTop: 15,
    paddingBottom: 15,
              paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },

  dragIndicator: {
    width: 40,
    height: 5,
    backgroundColor: '#E0E0E0',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 15,
  },

  noteDate: {
    fontSize: 14,
    fontWeight: 'bold',
  },

  panelContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 15,
  },


  // MONTH HEADER

  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,

  },

  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  monthArrow: {
    padding: 5,
  },

  monthTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#333',
  },


  // MONTHLY STATISTICS

  monthStats: {
    flexDirection: 'row',
    borderRadius: 18,
    paddingVertical: 17,
    marginBottom: 20,
  },

  statItem: {
    flex: 1,
    alignItems: 'center',
  },

  statNumber: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#FFF',
  },

  statLabel: {
    fontSize: 12,
    color: '#FFF',
    marginTop: 4,
  },


  // MOOD BOARD

  moodBoard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },

  sectionHeading: {
    fontSize: 18,
    fontWeight: '700',
  },


  // MOOD BAR CHART

  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },

  emptyChartText: {
    fontSize: 13,
    color: '#999',
    marginBottom: 12,
  },

  moodBars: {
    marginTop: 12,
  },

  moodBarRow: {
    marginBottom: 14,
  },

  moodBarHeading: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },

  moodBarIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 10,
  },

  moodBarSticker: {
    width: 29,
    height: 29,
  },

  moodBarName: {
    fontSize: 13,
    fontWeight: '700',
  },

  moodBarMetric: {
    fontSize: 11,
    fontWeight: '600',
  },

  moodBarTrack: {
    height: 8,
    borderRadius: 5,
    overflow: 'hidden',
  },

  moodBarFill: {
    height: '100%',
    borderRadius: 5,
  },

});