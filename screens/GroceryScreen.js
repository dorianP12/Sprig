// screens/GroceryScreen.js — Nov 8 2026, branch dorian-grocery
// Figma structure + live shopping list on top.
// NO placeholder prices — Dorian is collecting real prices in-store.
// Check-offs PERSIST via AsyncStorage.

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

const MATCHES_URL = 'http://10.0.2.2:8000/api/recipes/matches';
const CHECKED_KEY = 'sprig_grocery_checked_v1';

const STORES = [
  { name: "Tony's", badge: 'A', color: '#7A9A3A' },
  { name: 'Target', badge: 'B', color: '#E8C547' },
  { name: 'Aldi', badge: 'C', color: '#E67E22' },
  { name: "Mariano's", badge: 'D', color: '#A8D08D' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function displayName(name, count) {
  if (count <= 1) return name;
  if (name.toLowerCase().endsWith('s')) return `${count} ${name}`;
  return `${count} ${name}s`;
}

export default function GroceryScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [recipeTitles, setRecipeTitles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDay, setSelectedDay] = useState('Mon');
  const [selectedStore, setSelectedStore] = useState("Tony's");
  const [checked, setChecked] = useState([]);

  const loadChecked = async () => {
    try {
      const raw = await AsyncStorage.getItem(CHECKED_KEY);
      if (raw) setChecked(JSON.parse(raw));
    } catch (e) {}
  };

  const fetchGrocery = async () => {
    try {
      setLoading(true);
      setError(null);
      await loadChecked();

      const response = await fetch(MATCHES_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();

      setRecipeTitles(data.map((r) => r.recipeTitle));

      const counts = {};
      data.forEach((r) => {
        (r.missing || []).forEach((name) => {
          const key = String(name).toLowerCase();
          if (!counts[key]) counts[key] = { name: String(name), count: 0 };
          counts[key].count += 1;
        });
      });
      const combined = Object.values(counts).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setItems(combined);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchGrocery();
    }, [])
  );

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

  if (error) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>Couldn't load Grocery: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchGrocery}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.heading}>Weekly Schedule</Text>
        <Text style={styles.subtitle}>Ingredients needed each day</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayStrip}>
          {DAYS.map((day) => (
            <TouchableOpacity
              key={day}
              style={[styles.dayButton, selectedDay === day && styles.dayButtonSelected]}
              onPress={() => setSelectedDay(day)}
            >
              <Text style={[styles.dayText, selectedDay === day && styles.dayTextSelected]}>{day}</Text>
              <Text style={styles.dayCount}>—</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.sectionTitle}>{selectedDay}'s Meals</Text>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>🗓️</Text>
          <Text style={styles.emptyTitle}>No meals planned</Text>
          <Text style={styles.cardDetail}>Add meals in the Meal Prep planner</Text>
        </View>

        <Text style={styles.sectionTitle}>Shopping List</Text>
        <Text style={styles.note}>
          From {recipeTitles.length} recipe{recipeTitles.length === 1 ? '' : 's'}: {recipeTitles.join(', ') || 'none yet'}
        </Text>
        {items.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              You're all set — nothing missing. You can make all {recipeTitles.length} recipes with what's in your pantry.
            </Text>
            <Text style={[styles.bodyText, { marginTop: 8 }]}>
              Tip for the demo: reset the pantry to the 8-item starter copy and missing items will show up here.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const key = item.name.toLowerCase();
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
                <Text style={styles.itemCount}>×{item.count}</Text>
              </TouchableOpacity>
            );
          })
        )}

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
  errorText: { fontSize: 14, color: '#E57373', textAlign: 'center', marginBottom: 12 },
  retryButton: { backgroundColor: '#7A9A3A', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#181A0C', fontWeight: '700' },
});
