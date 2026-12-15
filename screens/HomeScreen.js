// screens/HomeScreen.js — v2, Figma blueprint rebuild, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — no behaviour changed, comments only
// (plus tidied indentation in the profile-load block — same code).
// Home = the dashboard, 8 sections in Figma order:
// 1 Header (greeting + avatar), 2 Pantry pills, 3 Today's Macros,
// 4 What Are Macros?, 5 Best Matches for Tonight, 6 Shopping List,
// 7 Meal Prep, 8 Reduce Food Waste.
// LIVE where the backend has it, SAMPLE where it doesn't — every
// sample is marked in a comment below, so the walkthrough can say
// plainly which numbers are real and which are placeholders.

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROFILE_KEY, DEFAULT_PROFILE } from './ProfileScreen';
import { MEAL_PLAN_KEY } from './RecipesScreen';

const INVENTORY_URL = 'http://10.0.2.2:8000/api/inventory';
const MATCHES_URL = 'http://10.0.2.2:8000/api/recipes/matches';

// Time-of-day greeting: morning / afternoon / evening.
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Default daily macro goals (Profile can change these — see fetchHome).
const MACRO_GOALS = { protein: 130, carbs: 250, fat: 65, calories: 2100 };
// SAMPLE starting point for "today so far" — not live, not from the
// backend. Add to Macros (below) adds sample nutrition on top of this.
const MACRO_START = { protein: 82, carbs: 165, fat: 44, calories: 1380 };

// Static explainer content for the "What Are Macros?" accordion.
// Educational text, not user data — no backend call needed.
const MACRO_INFO = [
  {
    key: 'protein',
    emoji: '🥩',
    name: 'Protein',
    kcal: '4 kcal/g',
    color: '#7A9A3A',
    what: "Protein builds and repairs muscle, supports immune function, and keeps you full longer. It's essential for growth and recovery.",
    how: '4 calories per gram. Most adults need 1.2–2g per kg of body weight daily. Sprig targets the midpoint for your goals.',
    sources: ['Chicken breast', 'Fish', 'Eggs', 'Greek yogurt', 'Tofu'],
  },
  {
    key: 'carbs',
    emoji: '🌾',
    name: 'Carbohydrates',
    kcal: '4 kcal/g',
    color: '#E8C547',
    what: "Carbs are your body's preferred energy source. They break down into glucose, fueling your brain, muscles, and organs.",
    how: "4 calories per gram. Should make up 45–65% of total calories. On a 2,000 kcal diet that's 225–325g/day.",
    sources: ['Oats', 'Brown rice', 'Sweet potato', 'Fruit', 'Whole grain bread'],
  },
  {
    key: 'fat',
    emoji: '🥑',
    name: 'Fat',
    kcal: '9 kcal/g',
    color: '#E67E22',
    what: 'Dietary fats support hormone production, absorb fat-soluble vitamins (A, D, E, K), and protect organs. Prioritize unsaturated sources.',
    how: "9 calories per gram — the most calorie-dense macro. Target 20–35% of total calories. On 2,000 kcal that's 44–78g/day.",
    sources: ['Olive oil', 'Avocado', 'Nuts', 'Salmon', 'Chia seeds'],
  },
];

// SAMPLE calories/macros per live recipe — the backend returns none yet
// (Shane adds calories/macros per recipe Mon/Tue Nov 9–10; swap this
// map for live data then). Images are Unsplash stock photos, not
// recipe photos from the backend.
const SAMPLE_NUTRITION = {
  'Chicken and Rice': { calories: 520, protein: 42, carbs: 55, fat: 14, image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80' },
  'Tomato Pasta': { calories: 480, protein: 16, carbs: 68, fat: 16, image: 'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=600&q=80' },
  'Vegetable Omelet': { calories: 310, protein: 22, carbs: 8, fat: 21, image: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=600&q=80' },
};
// Used for any recipe not in SAMPLE_NUTRITION above.
const FALLBACK_NUTRITION = { calories: 380, protein: 20, carbs: 30, fat: 18, image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80' };

export default function HomeScreen({ navigation }) {
  const [pantry, setPantry] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [macros, setMacros] = useState(MACRO_START);
  const [showMacroDetails, setShowMacroDetails] = useState(false);
  const [showMacrosExplainer, setShowMacrosExplainer] = useState(true);
  const [expandedMacro, setExpandedMacro] = useState(null);
  // Recipe ids already added to Today's Macros this session — guards
  // addToMacros so one recipe cannot be counted twice.
  const [addedIds, setAddedIds] = useState([]);
  // Profile name / avatar / goals, loaded from the phone (Profile tab).
  // The greeting shows the user's name, never a hardcoded one.
  const [userName, setUserName] = useState(DEFAULT_PROFILE.name);
  const [avatar, setAvatar] = useState(DEFAULT_PROFILE.avatar);
  const [macroGoals, setMacroGoals] = useState (MACRO_GOALS);
  const [mealPlan, setMealPlan] = useState({});

  // Load Home: profile first (name/avatar/goals from the phone),
  // then pantry + recipe matches from the backend in parallel.
  // Matches are sorted best-first, ties A–Z by title.
  const fetchHome = async () => {
    try {
      setLoading(true);
      setError(null);
      try {
        const raw = await AsyncStorage.getItem(PROFILE_KEY);
        if (raw) {
          const prof = JSON.parse(raw);
          if (prof.name) setUserName(prof.name);
          if (prof.avatar) setAvatar(prof.avatar);
          if (prof.goals) setMacroGoals(prof.goals);
        }
      } catch (e) {}
      try {
  const planRaw = await AsyncStorage.getItem(MEAL_PLAN_KEY);
  setMealPlan(planRaw ? JSON.parse(planRaw) : {});
} catch (e) {
  setMealPlan({});
}
const [invRes, matchRes] = await Promise.all([
        fetch(INVENTORY_URL),
        fetch(MATCHES_URL),
      ]);
      if (!invRes.ok) throw new Error(`Inventory HTTP ${invRes.status}`);
      if (!matchRes.ok) throw new Error(`Matches HTTP ${matchRes.status}`);
      const invData = await invRes.json();
      const matchData = await matchRes.json();

      setPantry(
        invData.map((item) => ({
          id: item.inventoryID,
          name: item.ingredientName,
          quantity: item.quantity,
          unit: item.unitOfMeasure,
        }))
      );

      const mapped = matchData.map((r) => ({
        id: r.recipeID,
        title: r.recipeTitle,
        matchPercentage: r.matchPercentage,
        prepTime: r.prepTime,
        difficulty: r.difficulty,
        onHand: r.onHand || [],
        missing: r.missing || [],
      }));
      mapped.sort((a, b) => {
        if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
        return a.title.localeCompare(b.title);
      });
      setRecipes(mapped);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Refetch every time Home gains focus, so the pantry count and
  // matches stay fresh after Inventory changes.
  useFocusEffect(
    useCallback(() => {
      fetchHome();
    }, [])
  );

  // "+ Add to Macros": add this recipe's SAMPLE nutrition to Today's
  // Macros, once per recipe per session (addedIds guard). Not saved
  // to the phone — leaving Home and coming back resets to MACRO_START.
  const addToMacros = (recipe) => {
    if (addedIds.includes(recipe.id)) return;
    const n = SAMPLE_NUTRITION[recipe.title] || FALLBACK_NUTRITION;
    setMacros((prev) => ({
      protein: prev.protein + n.protein,
      carbs: prev.carbs + n.carbs,
      fat: prev.fat + n.fat,
      calories: prev.calories + n.calories,
    }));
    setAddedIds((prev) => [...prev, recipe.id]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#7A9A3A" />
      </SafeAreaView>
    );
  }

  // Error screen, centred, with Retry — fetchHome sets loading itself,
  // so Retry can call it directly.
  if (error) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>Couldn't load Home: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchHome}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const macroRows = [
    { key: 'protein', emoji: '🥩', label: 'Protein', value: macros.protein, goal: macroGoals.protein, unit: 'g', color: '#7A9A3A' },
    { key: 'carbs', emoji: '🌾', label: 'Carbs', value: macros.carbs, goal: macroGoals.carbs, unit: 'g', color: '#E8C547' },
    { key: 'fat', emoji: '🥑', label: 'Fat', value: macros.fat, goal: macroGoals.fat, unit: 'g', color: '#E67E22' },
    { key: 'calories', emoji: '🔥', label: 'Calories', value: macros.calories, goal: macroGoals.calories, unit: '', color: '#A8D08D' },
  ];
  // Progress ring / bar %, capped at 100 so going over goal does not overflow.
  const pct = (row) => Math.min(100, Math.round((row.value / row.goal) * 100));
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const plannedCount = days.reduce((sum, d) => sum + (mealPlan[d] || []).length, 0);
  const shoppingCount = new Set(
    days.flatMap((d) => (mealPlan[d] || []).flatMap((r) => (r.missing || []).map((n) => n.toLowerCase())))
  ).size;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        {/* 1. Header — greeting uses the profile name; avatar opens Profile */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.logo}>🌿 Sprig</Text>
            <Text style={styles.greeting}>
              {getGreeting()}, {userName} ✦
            </Text>
          </View>
         <TouchableOpacity style={styles.avatar} onPress={() => navigation?.navigate('Profile')}>
  <Text style={styles.avatarText}>{avatar}</Text>
</TouchableOpacity>
        </View>

        {/* 2. Pantry pills — left pill is LIVE (pantry count). Right pill
            is SAMPLE: "Expiring Soon: 3" is hardcoded, not counted
            from the pantry's expiry dates yet. */}
        <View style={styles.pillRow}>
          <TouchableOpacity style={styles.pill} onPress={() => navigation?.navigate('Inventory')}>
            <Text style={styles.pillText}>🟢 Pantry: {pantry.length} items</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.pill} onPress={() => navigation?.navigate('Inventory')}>
            <Text style={styles.pillText}>🟡 Expiring Soon: 3</Text>
          </TouchableOpacity>
        </View>

        {/* 3. Today's Macros — rings, with a Details toggle for the bars.
            Values start from MACRO_START (sample) plus Add to Macros. */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardHeading}>Today's Macros</Text>
            <TouchableOpacity onPress={() => setShowMacroDetails((v) => !v)}>
              <Text style={styles.linkText}>{showMacroDetails ? 'Collapse ^' : 'Details'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.ringRow}>
            {macroRows.map((row) => (
              <View key={row.key} style={styles.ringItem}>
                <View style={[styles.ring, { borderColor: row.color }]}>
                  <Text style={styles.ringEmoji}>{row.emoji}</Text>
                  <Text style={styles.ringValue}>
                    {row.value}
                    {row.unit}
                  </Text>
                </View>
                <Text style={styles.ringLabel}>{row.label}</Text>
                <Text style={styles.ringPct}>{pct(row)}%</Text>
              </View>
            ))}
          </View>

          {showMacroDetails &&
            macroRows.map((row) => (
              <View key={row.key} style={styles.barBlock}>
                <View style={styles.rowBetween}>
                  <Text style={styles.barLabel}>{row.label}</Text>
                  <Text style={styles.barValue}>
                    {row.value} / {row.goal} {row.unit || 'kcal'}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${pct(row)}%`, backgroundColor: row.color }]} />
                </View>
                <Text style={styles.barRemaining}>
                  {Math.max(0, row.goal - row.value)} {row.unit || 'kcal'} remaining
                </Text>
              </View>
            ))}
        </View>

        {/* 4. What Are Macros? — static explainer, one accordion per macro */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>What Are Macros?</Text>
          <TouchableOpacity style={styles.learnPill} onPress={() => setShowMacrosExplainer((v) => !v)}>
            <Text style={styles.learnText}>Learn</Text>
          </TouchableOpacity>
        </View>
        {showMacrosExplainer && (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              Macronutrients are the three primary nutrients your body needs in large amounts to produce energy. Every food you eat contains some combination of protein, carbohydrates, and fat. Sprig automatically calculates your macro intake from logged meals and compares it against your personal daily targets.
            </Text>
            {MACRO_INFO.map((m) => (
              <View key={m.key}>
                <TouchableOpacity
                  style={styles.accordionHeader}
                  onPress={() => setExpandedMacro(expandedMacro === m.key ? null : m.key)}
                >
                  <Text style={styles.accordionTitle}>
                    {m.emoji} {m.name} — {m.kcal}
                  </Text>
                  <Text style={styles.accordionChevron}>{expandedMacro === m.key ? '⌃' : '⌄'}</Text>
                </TouchableOpacity>
                {expandedMacro === m.key && (
                  <View style={styles.accordionBody}>
                    <Text style={styles.accordionSub}>WHAT IT IS</Text>
                    <Text style={styles.bodyText}>{m.what}</Text>
                    <Text style={styles.accordionSub}>HOW IT'S CALCULATED</Text>
                    <Text style={styles.bodyText}>{m.how}</Text>
                    <Text style={styles.accordionSub}>GOOD SOURCES</Text>
                    <View style={styles.chipRow}>
                      {m.sources.map((s) => (
                        <View key={s} style={styles.chip}>
                          <Text style={styles.chipText}>{s}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {/* 5. Best Matches for Tonight — live matches (best first), but
            calories shown are SAMPLE_NUTRITION, not backend data. */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Best Matches for Tonight</Text>
          <TouchableOpacity onPress={() => navigation?.navigate('Recipes')}>
            <Text style={styles.linkText}>See all</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontal}>
          {recipes.map((recipe) => {
            const n = SAMPLE_NUTRITION[recipe.title] || FALLBACK_NUTRITION;
            const added = addedIds.includes(recipe.id);
            return (
              <View key={recipe.id.toString()} style={styles.mealCard}>
                <Image source={{ uri: n.image }} style={styles.mealImage} resizeMode="cover" />
                <Text style={styles.mealTitle}>{recipe.title}</Text>
                <Text style={styles.cardDetail}>⏱ {recipe.prepTime} mins</Text>
                <Text style={styles.cardDetail}>{recipe.matchPercentage}% On-Hand</Text>
                <Text style={styles.cardDetail}>{n.calories}kcal</Text>
                <TouchableOpacity
                  style={[styles.addButton, added && styles.addButtonAdded]}
                  onPress={() => addToMacros(recipe)}
                  disabled={added}
                >
                  <Text style={styles.addButtonText}>{added ? '✓ Added' : '+ Add to Macros'}</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>

        {/* 6. Shopping List — SAMPLE: "{shoppingCount} {shoppingCount === 1 ? 'ingredient to buy' : 'ingredients to buy'}"
            is hardcoded, not calculated from missing
            ingredients or real store prices. Button opens Grocery. */}
        <Text style={styles.eyebrow}>THIS WEEK</Text>
        <View style={styles.dealsCard}>
          <Text style={styles.dealsHeading}>Shopping List 🏷️</Text>
          <Text style={styles.dealsSub}>Missing ingredients for your planned meals</Text>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.dealsAmount}>{shoppingCount}</Text>
              <Text style={styles.dealsSub}>{shoppingCount === 1 ? 'ingredient to buy' : 'ingredients to buy'}</Text>
            </View>
            <TouchableOpacity style={styles.dealsButton} onPress={() => navigation?.navigate('Grocery')}>
              <Text style={styles.dealsButtonText}>View List →</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 7. This Week's Meal Prep — reads the same meal plan
    Recipes writes and Grocery reads; lists planned days,
    or the empty state when nothing is planned. */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>This Week's Meal Prep</Text>
          <TouchableOpacity onPress={() => navigation?.navigate('Grocery')}>
            <Text style={styles.linkText}>Open Planner</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.card} onPress={() => navigation?.navigate('Grocery')}>
          <View style={styles.dayStrip}>
  {days.map((d) => {
    const count = (mealPlan[d] || []).length;
    return (
      <View key={d} style={styles.dayColumn}>
        <Text style={styles.dayText}>{d}</Text>
        <Text style={[styles.dayCount, count > 0 && styles.dayCountPlanned]}>
          {count > 0 ? count : '–'}
        </Text>
      </View>
    );
  })}
</View>
<Text style={styles.emptyText}>
  {plannedCount > 0
    ? `${plannedCount} meal${plannedCount === 1 ? '' : 's'} planned — tap to open planner`
    : 'No meals planned yet — tap to start your week'}
</Text>
</TouchableOpacity>

        {/* 8. Reduce Food Waste — SAMPLE static cards (eggs / broccoli),
            not derived from the pantry or expiry dates. */}
        <Text style={styles.sectionTitle}>Reduce Food Waste</Text>
        <View style={styles.wasteRow}>
          <View style={styles.wasteCard}>
            <Text style={styles.wasteEmoji}>🥚</Text>
            <Text style={styles.wasteTitle}>Use eggs before</Text>
            <Text style={styles.cardDetail}>Expires in 2 days</Text>
          </View>
          <View style={styles.wasteCard}>
            <Text style={styles.wasteEmoji}>🥦</Text>
            <Text style={styles.wasteTitle}>Broccoli tip</Text>
            <Text style={styles.cardDetail}>Freeze to extend life</Text>
          </View>
        </View>
        <View style={{ height: 16 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#181A0C' },
  list: { padding: 16 },
  center: { justifyContent: 'center', alignItems: 'center', padding: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  logo: { fontSize: 20, fontWeight: '700', fontStyle: 'italic', color: '#A8D08D' },
  greeting: { fontSize: 18, fontWeight: '700', color: '#F0EDD8', marginTop: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#222616', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 22 },
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pill: { backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  pillText: { fontSize: 13, color: '#F0EDD8' },
  card: { backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12 },
  cardHeading: { fontSize: 16, fontWeight: '700', color: '#F0EDD8' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkText: { fontSize: 13, color: '#A8D08D', fontWeight: '600' },
  ringRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  ringItem: { alignItems: 'center', flex: 1 },
  ring: { width: 68, height: 68, borderRadius: 34, borderWidth: 5, justifyContent: 'center', alignItems: 'center' },
  ringEmoji: { fontSize: 16 },
  ringValue: { fontSize: 12, fontWeight: '700', color: '#F0EDD8' },
  ringLabel: { fontSize: 12, color: '#F0EDD8', marginTop: 6 },
  ringPct: { fontSize: 12, color: '#A8D08D' },
  barBlock: { marginTop: 12 },
  barLabel: { fontSize: 13, color: '#F0EDD8' },
  barValue: { fontSize: 13, color: '#CFCFB0' },
  barTrack: { height: 8, backgroundColor: '#3A3F22', borderRadius: 4, marginTop: 6, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  barRemaining: { fontSize: 12, color: '#9a9a8a', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#F0EDD8', marginTop: 8, marginBottom: 8 },
  learnPill: { backgroundColor: '#7A9A3A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  learnText: { fontSize: 12, fontWeight: '700', color: '#181A0C' },
  bodyText: { fontSize: 13, color: '#CFCFB0', lineHeight: 18 },
  accordionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#3A3F22', marginTop: 10 },
  accordionTitle: { fontSize: 14, fontWeight: '600', color: '#F0EDD8' },
  accordionChevron: { fontSize: 16, color: '#A8D08D' },
  accordionBody: { paddingBottom: 8 },
  accordionSub: { fontSize: 11, fontWeight: '700', color: '#A8D08D', marginTop: 10, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: '#3A3F22', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, color: '#F0EDD8' },
  horizontal: { marginBottom: 12 },
  mealCard: { width: 200, backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 10, marginRight: 10 },
  mealImage: { width: '100%', height: 110, borderRadius: 8, marginBottom: 8 },
  mealTitle: { fontSize: 15, fontWeight: '700', color: '#F0EDD8' },
  cardDetail: { fontSize: 13, color: '#CFCFB0', marginTop: 2 },
  addButton: { backgroundColor: '#7A9A3A', borderRadius: 8, paddingVertical: 8, alignItems: 'center', marginTop: 10 },
  addButtonAdded: { backgroundColor: '#3A3F22' },
  addButtonText: { color: '#181A0C', fontWeight: '700', fontSize: 13 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#A8D08D', marginTop: 4 },
  dealsCard: { backgroundColor: '#C8D6A0', borderRadius: 12, padding: 14, marginBottom: 12 },
  dealsHeading: { fontSize: 16, fontWeight: '700', color: '#181A0C' },
  dealsSub: { fontSize: 13, color: '#3A3F22', marginTop: 2 },
  dealsAmount: { fontSize: 28, fontWeight: '700', color: '#181A0C', marginTop: 8 },
  dealsButton: { backgroundColor: '#181A0C', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  dealsButtonText: { color: '#F0EDD8', fontWeight: '700', fontSize: 13 },
  dayStrip: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  dayText: { fontSize: 12, color: '#CFCFB0' },
  dayColumn: { alignItems: 'center', flex: 1 },
  dayCount: { fontSize: 14, color: '#9a9a8a', marginTop: 2 },
  dayCountPlanned: { color: '#7A9A3A', fontWeight: '700' },
  emptyText: { fontSize: 13, color: '#CFCFB0', textAlign: 'center' },
  wasteRow: { flexDirection: 'row', gap: 10 },
  wasteCard: { flex: 1, backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 12 },
  wasteEmoji: { fontSize: 22 },
  wasteTitle: { fontSize: 14, fontWeight: '700', color: '#F0EDD8', marginTop: 6 },
  errorText: { fontSize: 14, color: '#E57373', textAlign: 'center', marginBottom: 12 },
  retryButton: { backgroundColor: '#7A9A3A', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#181A0C', fontWeight: '700' },
});
