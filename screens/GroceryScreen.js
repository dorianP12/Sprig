// screens/GroceryScreen.js — Nov 8 2026, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — no behaviour changed, comments only.
// Grocery = Weekly Schedule + planned meals + shopping list + stores.
// 1. Weekly Schedule header + 7-day strip (Mon–Sun, Figma layout)
// 2. "[Day]'s Meals" — planned recipes for the selected day, or empty state
// 3. Shopping List — missing items for PLANNED meals only, combined + counted
// 4. Choose a Store — beta stores, no prices yet
// 5. Allergy reminder — exact Figma wording
// The meal plan is saved on the phone (AsyncStorage), not the backend —
// Recipes writes it, Grocery reads it. See MEAL_PLAN_KEY below.

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Same key RecipesScreen writes — keep this exact string in both files.
// Shape: { Mon: [recipe, ...], Tue: [], ... } where each recipe is the
// mapped match object { id, title, matchPercentage, onHand, missing, ... }
const MEAL_PLAN_KEY = 'sprig_meal_plan_v1';
// Checked-off shopping-list items, saved on the phone so they survive
// leaving the tab. Shape: ["spinach", "garlic", ...] — lowercased names.
const CHECKED_KEY = 'sprig_grocery_checked_v1';

// Stores for the beta (Dorian, Nov 8) — replacing Figma's
// FreshMart / GreenGrocer / Whole Foods. No prices yet: Dorian is
// collecting real prices in-store at these four. No fake addresses,
// distances or ratings either — those appear when real data lands.
const STORES = [
  { name: "Tony's", badge: 'A', color: '#7A9A3A' },
  { name: 'Target', badge: 'B', color: '#E8C547' },
  { name: 'Aldi', badge: 'C', color: '#E67E22' },
  { name: "Mariano's", badge: 'D', color: '#A8D08D' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Display name for a counted shopping-list row, e.g. "2 oranges".
// Deliberate deviation from Figma (Dorian, Nov 7): one row per
// ingredient, with the count shown — not one row per recipe.
// Simple plural: "2 Rices" would be wrong, but the backend's missing
// names are mostly plural-friendly (Spinach, Garlic, Tomatoes, etc.).
function displayName(name, count) {
  if (count <= 1) return name;
  if (name.toLowerCase().endsWith('s')) return `${count} ${name}`;
  return `${count} ${name}s`;
}

export default function GroceryScreen({ navigation }) {
  const [plan, setPlan] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState('Mon');
  const [selectedStore, setSelectedStore] = useState("Tony's");
  const [checked, setChecked] = useState([]);

  // Load the plan and the check-offs together, in one go.
  // Runs on every tab focus (useFocusEffect below), so adding a recipe
  // on the Recipes tab shows up here without a reload.
  const loadAll = async () => {
    try {
      setLoading(true);
      const [planRaw, checkedRaw] = await Promise.all([
        AsyncStorage.getItem(MEAL_PLAN_KEY),
        AsyncStorage.getItem(CHECKED_KEY),
      ]);
      if (planRaw) setPlan(JSON.parse(planRaw));
      if (checkedRaw) setChecked(JSON.parse(checkedRaw));
    } catch (e) {}
    finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [])
  );

  // Remove a recipe from one day's plan. Re-reads the plan from storage
  // first (instead of trusting state) so a change made elsewhere in
  // the same session cannot be overwritten.
  const removeFromPlan = async (recipeId, day) => {
    try {
      const raw = await AsyncStorage.getItem(MEAL_PLAN_KEY);
      const current = raw ? JSON.parse(raw) : {};
      current[day] = (current[day] || []).filter((r) => r.id !== recipeId);
      await AsyncStorage.setItem(MEAL_PLAN_KEY, JSON.stringify(current));
      setPlan(current);
    } catch (e) {}
  };

  // Toggle a shopping-list check-off and save it straight away,
  // so it persists if the user leaves the tab or restarts the app.
  const toggleChecked = async (key) => {
    const next = checked.includes(key)
      ? checked.filter((k) => k !== key)
      : [...checked, key];
    setChecked(next);
    try {
      await AsyncStorage.setItem(CHECKED_KEY, JSON.stringify(next));
    } catch (e) {}
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#7A9A3A" />
      </SafeAreaView>
    );
  }

  // All planned recipes across the whole week, in day order.
  const allPlanned = DAYS.flatMap((day) => plan[day] || []);
  const dayMeals = plan[selectedDay] || [];

  // Shopping list: missing items for PLANNED meals only, combined
// across the whole week by ingredient + unit, with real amounts
// summed (200 grams + 200 grams = 400 grams). Old saved plans
// without quantity details fall back to a recipe count.
const amounts = {};
allPlanned.forEach((r) => {
  (r.missing || []).forEach((name) => {
    const detail = (r.requiredIngredientDetails || []).find(
      (d) => String(d.ingredientName).toLowerCase() === String(name).toLowerCase()
    );
    const unit = detail ? detail.unitOfMeasure : '';
    const quantity = detail ? Number(detail.requiredQuantity) || 0 : 0;
    const key = `${String(name).toLowerCase()}|${String(unit).toLowerCase()}`;
    if (!amounts[key]) amounts[key] = { name: String(name), unit, quantity: 0, count: 0 };
    amounts[key].quantity += quantity;
    amounts[key].count += 1;
  });
});
const items = Object.values(amounts).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        {/* 1. Header — Figma: "Weekly Schedule", not "Grocery" (nav header has that) */}
        <Text style={styles.heading}>Weekly Schedule</Text>
        <Text style={styles.subtitle}>Ingredients needed each day</Text>

        {/* 2. 7-day strip — number under a day = meals planned that day, "—" if none */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayStrip}>
          {DAYS.map((day) => {
            const count = (plan[day] || []).length;
            return (
              <TouchableOpacity
                key={day}
                style={[styles.dayButton, selectedDay === day && styles.dayButtonSelected]}
                onPress={() => setSelectedDay(day)}
              >
                <Text style={[styles.dayText, selectedDay === day && styles.dayTextSelected]}>{day}</Text>
                <Text style={styles.dayCount}>{count > 0 ? count : '—'}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* "[Day]'s Meals" — planned recipes for the selected day, or Figma empty state */}
        <Text style={styles.sectionTitle}>{selectedDay}'s Meals</Text>
        {dayMeals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>🗓️</Text>
            <Text style={styles.emptyTitle}>No meals planned</Text>
            <Text style={styles.cardDetail}>Add meals from the Recipes tab</Text>
          </View>
        ) : (
          dayMeals.map((meal) => (
            <View key={meal.id} style={styles.mealCard}>
              <Text style={styles.mealTitle}>
                {meal.title} ({meal.matchPercentage}% Match)
              </Text>
              {meal.prepTime != null && (
                <Text style={styles.cardDetail}>
                  Prep: {meal.prepTime} min · {meal.difficulty}
                </Text>
              )}
              <Text style={styles.cardDetail}>On Hand: {(meal.onHand || []).join(', ')}</Text>
              {(meal.missing || []).length > 0 && (
                <Text style={styles.missingText}>Missing: {meal.missing.join(', ')}</Text>
              )}
              <TouchableOpacity onPress={() => removeFromPlan(meal.id, selectedDay)}>
                <Text style={styles.removeText}>Remove from {selectedDay}</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        {/* 3. Shopping List — two different empty states on purpose:
            no plan at all vs. a plan with nothing missing. */}
        <Text style={styles.sectionTitle}>Shopping List</Text>
        {allPlanned.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              Nothing planned yet — add recipes from the Recipes tab and the missing ingredients for your planned week will show up here.
            </Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              You're all set — nothing missing for your planned meals this week.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.note}>
              For {allPlanned.length} planned meal{allPlanned.length === 1 ? '' : 's'} this week
            </Text>
            {items.map((item) => {
              const key = `${item.name.toLowerCase()}|${String(item.unit || '').toLowerCase()}`;
              const isChecked = checked.includes(key);
              return (
                <TouchableOpacity
                  key={key}
                  style={styles.itemRow}
                  onPress={() => toggleChecked(key)}
                >
                  <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                    {isChecked && <Text style={styles.checkmark}>✓</Text>}
                  </View>
                  <Text style={[styles.itemName, isChecked && styles.itemChecked]}>
                    {displayName(item.name, item.count)}
                  </Text>
                  <Text style={styles.itemCount}>
                    {item.quantity > 0
                      ? `${Number(item.quantity.toFixed(2))} ${item.unit}`
                      : `×${item.count}`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {/* 4. Choose a Store — tap a card to select it; no prices yet (see STORES above) */}
        <Text style={styles.sectionTitle}>Choose a Store</Text>
        <Text style={styles.note}>Prices coming soon — Dorian is collecting them in-store.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontal}>
          {STORES.map((store) => (
            <TouchableOpacity
              key={store.name}
              style={[styles.storeCard, selectedStore === store.name && styles.storeCardSelected]}
              onPress={() => setSelectedStore(store.name)}
            >
              <View style={[styles.storeBadge, { backgroundColor: store.color }]}>
                <Text style={styles.storeBadgeText}>{store.badge}</Text>
              </View>
              <Text style={styles.storeName}>{store.name}</Text>
              <Text style={styles.cardDetail}>Prices coming soon</Text>
              {selectedStore === store.name && <Text style={styles.selectedPill}>Selected</Text>}
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* 5. Allergy reminder — exact Figma wording, do not paraphrase */}
        <View style={styles.allergyCard}>
          <Text style={styles.allergyText}>
            ⚠️ Allergy reminder: Always verify ingredient labels at the store. Prices and availability may vary. Sprig is not liable for pricing discrepancies or allergen content in purchased items.
          </Text>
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
  heading: { fontSize: 22, fontWeight: '700', color: '#F0EDD8' },
  subtitle: { fontSize: 13, color: '#CFCFB0', marginTop: 2, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#F0EDD8', marginTop: 16, marginBottom: 8 },
  note: { fontSize: 12, color: '#9a9a8a', marginBottom: 8 },
  bodyText: { fontSize: 13, color: '#CFCFB0', lineHeight: 18 },
  cardDetail: { fontSize: 13, color: '#CFCFB0', marginTop: 2 },
  card: { backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12 },
  dayStrip: { marginBottom: 4 },
  dayButton: { width: 56, paddingVertical: 10, alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: '#3A3F22', backgroundColor: '#222616', marginRight: 8 },
  dayButtonSelected: { borderColor: '#7A9A3A' },
  dayText: { fontSize: 14, color: '#F0EDD8', fontWeight: '600' },
  dayTextSelected: { color: '#A8D08D' },
  dayCount: { fontSize: 12, color: '#9a9a8a', marginTop: 2 },
  emptyCard: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#3A3F22', borderRadius: 12, padding: 20, alignItems: 'center', marginBottom: 4 },
  emptyEmoji: { fontSize: 24 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#F0EDD8', marginTop: 8 },
  mealCard: { backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 8 },
  mealTitle: { fontSize: 15, fontWeight: '700', color: '#F0EDD8' },
  missingText: { color: '#E57373', fontSize: 13, marginTop: 2 },
  removeText: { color: '#E57373', fontSize: 13, fontWeight: '700', marginTop: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  checkbox: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#7A9A3A', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  checkboxChecked: { backgroundColor: '#7A9A3A' },
  checkmark: { color: '#181A0C', fontWeight: '700' },
  itemName: { flex: 1, fontSize: 15, color: '#F0EDD8' },
  itemChecked: { textDecorationLine: 'line-through', color: '#9a9a8a' },
  itemCount: { fontSize: 13, color: '#A8D08D', fontWeight: '700' },
  horizontal: { marginBottom: 4 },
  storeCard: { width: 160, backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 12, padding: 12, marginRight: 10 },
  storeCardSelected: { borderColor: '#7A9A3A', borderWidth: 1.5 },
  storeBadge: { width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  storeBadgeText: { fontSize: 15, fontWeight: '700', color: '#181A0C' },
  storeName: { fontSize: 15, fontWeight: '700', color: '#F0EDD8' },
  selectedPill: { fontSize: 11, fontWeight: '700', color: '#A8D08D', marginTop: 8 },
  allergyCard: { backgroundColor: '#4A3A1A', borderRadius: 12, padding: 14, marginTop: 12 },
  allergyText: { fontSize: 13, color: '#F0EDD8', lineHeight: 18 },
});
