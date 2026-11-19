// screens/ForYouScreen.js — Nov 18 2026, detail view + Try Next
// Detail view first, Try Next second (Dorian, Nov 18).
// What changed vs the Nov 8 commented version:
// - Tapping any card (BEST MATCH or a list card) now opens a detail
//   modal: title, match %, prep + difficulty, On Hand list, Missing
//   list, and "+ Add to Plan" with the Mon-Sun day picker.
//   Adding a recipe to the plan puts its missing ingredients on the
//   Grocery shopping list, so the modal is also how you shop for it.
// - "More for you" is now split in two, both sorted best-first:
//   * "More for you" — the other recipes at 50% match or better
//     (what you can already make, or nearly make).
//   * "Try next — buy a few things" — recipes under 50% match.
//     These are the ones worth buying for. The section only shows
//     when at least one recipe is under 50% — after a full pantry
//     restore it can be empty, and that is correct.
// - Switched from FlatList to ScrollView: the list is small
//   (3 recipes today, 10 at most from Shane's table), and sections
//   with their own headings are much simpler this way.
// - Everything else is unchanged: same GET /api/recipes/matches
//   fetch, same field mapping, same best-first sort, same banner.
// - Detail data comes only from what the backend already returns
//   (id, title, matchPercentage, onHand, missing, prepTime,
//   difficulty). No instructions, calories, or prices — the backend
//   does not send those yet, so the modal does not show them.

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 10.0.2.2 routes directly to the host machine's localhost from the
// Android emulator — same as every other screen that calls the backend.
const API_URL = 'http://10.0.2.2:8000/api/recipes/matches';

// Same meal-plan key Recipes and Grocery use — keep this exact
// string in all three files. Shape: { Mon: [recipe, ...], ... }.
// Adding a recipe here is what puts its missing ingredients on the
// Grocery shopping list.
const MEAL_PLAN_KEY = 'sprig_meal_plan_v1';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Banner image for the For You tab — Unsplash stock photo, remote
// for now. Not a photo of any recipe in the list; swap later if
// you want a local asset or the featured recipe's photo.
const BANNER_IMAGE =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80';

export default function ForYouScreen() {
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Which recipe's detail modal is open (the whole recipe object,
  // or null when no modal is open). Tapping a card sets this.
  const [selected, setSelected] = useState(null);
  // Which recipe's day picker is open inside the modal (recipe id,
  // or null if none). Only one picker is open at a time.
  const [pickerFor, setPickerFor] = useState(null);
  // Last add, for the "Added: Chicken and Rice → Mon ✓" message
  // inside the modal.
  const [lastAdded, setLastAdded] = useState(null);

  // Ask the backend which recipes match the SAVED inventory.
  // Pasha's endpoint is a GET (it reads the database itself) and returns
  // a bare list using recipeID / recipeTitle, so translate those field
  // names into the id / title shape the cards render. Match % is
  // calculated server-side — this screen only sorts and displays it.
  const fetchMatches = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(API_URL);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();

      const mapped = data.map((r) => ({
        id: r.recipeID,
        title: r.recipeTitle,
        matchPercentage: r.matchPercentage,
        prepTime: r.prepTime,
        difficulty: r.difficulty,
        onHand: r.onHand || [],
        missing: r.missing || [],
      }));

      // Best match first, ties A–Z by title — same order as Home.
      mapped.sort((a, b) => {
        if (b.matchPercentage !== a.matchPercentage) {
          return b.matchPercentage - a.matchPercentage;
        }
        return a.title.localeCompare(b.title);
      });

      setRecipes(mapped);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Refetch every time the tab gains focus, so matches stay fresh
  // after ingredients are added on the Inventory tab.
  useFocusEffect(
    useCallback(() => {
      fetchMatches();
    }, [])
  );

  // Add a recipe to one day's plan. Same logic as RecipesScreen:
  // re-reads the plan from storage first, does not add the same
  // recipe twice on the same day, saves the whole recipe object
  // so Grocery can build its shopping list from the plan alone.
  const addToPlan = async (recipe, day) => {
    try {
      const raw = await AsyncStorage.getItem(MEAL_PLAN_KEY);
      const current = raw ? JSON.parse(raw) : {};
      const dayList = current[day] || [];
      if (!dayList.some((r) => r.id === recipe.id)) {
        dayList.push(recipe);
        current[day] = dayList;
        await AsyncStorage.setItem(MEAL_PLAN_KEY, JSON.stringify(current));
      }
      setLastAdded(`${recipe.title} → ${day}`);
      setPickerFor(null);
    } catch (e) {
      setError(e.message);
    }
  };

  // Close the detail modal. Clears the open day picker and the
  // "Added" note too, so the next recipe opened starts clean.
  const closeDetail = () => {
    setSelected(null);
    setPickerFor(null);
    setLastAdded(null);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#7A9A3A" />
      </SafeAreaView>
    );
  }

  // Error screen, centred, with Retry — fetchMatches sets loading
  // itself, so Retry can call it directly.
  if (error) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>Couldn't load matches: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchMatches}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // Empty state — backend returned no matches (e.g. pantry is empty
  // or nothing matches what is on hand).
  if (recipes.length === 0) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.subtitle}>No matches yet — add ingredients to your pantry.</Text>
      </SafeAreaView>
    );
  }

  // After the sort above, recipes[0] is the best match. It gets its
  // own featured card; the rest split in two, both still best-first:
  // 50% or better = "More for you", under 50% = "Try next".
  const featured = recipes[0];
  const rest = recipes.slice(1);
  const moreForYou = rest.filter((r) => r.matchPercentage >= 50);
  const tryNext = rest.filter((r) => r.matchPercentage < 50);

// Cards show at most 3 items per list — the full list lives in
// the detail modal, so the card is not just repeating it.
const shortList = (list) => {
  if (list.length <= 3) return list.join(', ');
  return `${list.slice(0, 3).join(', ')} +${list.length - 3} more`;
};
  
  // One card renderer, used by both sections. Whole card is
  // tappable — tap opens the detail modal.
  const renderCard = (item, featuredStyle) => (
    <TouchableOpacity
      key={item.id.toString()}
      style={featuredStyle ? styles.featuredCard : styles.card}
      onPress={() => setSelected(item)}
    >
      {featuredStyle && <Text style={styles.bestLabel}>BEST MATCH</Text>}
      <Text style={styles.cardTitle}>
        {item.title} ({item.matchPercentage}% Match)
      </Text>
      {/* prepTime is shown as-is (e.g. "30"), with no "min"
          label — Recipes and Home add "mins" to theirs. */}
      <Text style={styles.cardDetail}>
        {item.prepTime} · {item.difficulty}
      </Text>
      <Text style={styles.cardDetail}>On Hand: {shortList(item.onHand)}</Text>
{item.missing.length > 0 && (
  <Text style={styles.missingText}>Missing: {shortList(item.missing)}</Text>
)}
      <Text style={styles.detailsHint}>Tap for details →</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        <Image source={{ uri: BANNER_IMAGE }} style={styles.banner} resizeMode="cover" />

        <Text style={styles.subtitle}>
          Sorted by best match — {recipes.length} recipes from your pantry
        </Text>

        {featured && renderCard(featured, true)}

        {moreForYou.length > 0 && (
          <View>
            <Text style={styles.sectionTitle}>More for you</Text>
            {moreForYou.map((item) => renderCard(item, false))}
          </View>
        )}

        {tryNext.length > 0 && (
          <View>
            <Text style={styles.sectionTitle}>Try next — buy a few things</Text>
            <Text style={styles.sectionNote}>
              These need a few ingredients you don&apos;t have yet. Tap one
              to see what&apos;s missing, then add it to your plan and the
              missing items land on your Grocery shopping list.
            </Text>
            {tryNext.map((item) => renderCard(item, false))}
          </View>
        )}
      </ScrollView>

      {/* Detail modal — opens when a card is tapped. Shows the same
          data the card already had, just bigger and complete: full
          On Hand and Missing lists, plus Add to Plan. */}
      <Modal
        visible={selected !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={closeDetail}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {selected && (
              <View>
                <Text style={styles.modalTitle}>
                  {selected.title} ({selected.matchPercentage}% Match)
                </Text>
                <Text style={styles.cardDetail}>
                  {selected.prepTime} · {selected.difficulty}
                </Text>

                <Text style={styles.modalSectionLabel}>On Hand</Text>
                {selected.onHand.length > 0 ? (
                  selected.onHand.map((name) => (
                    <Text key={name} style={styles.listItem}>• {name}</Text>
                  ))
                ) : (
                  <Text style={styles.listItem}>Nothing on hand yet.</Text>
                )}

                <Text style={styles.modalSectionLabel}>Missing — buy these</Text>
                {selected.missing.length > 0 ? (
                  selected.missing.map((name) => (
                    <Text key={name} style={styles.missingText}>• {name}</Text>
                  ))
                ) : (
                  <Text style={styles.listItem}>Nothing missing — you have it all.</Text>
                )}

                {selected.missing.length > 0 && (
                  <Text style={styles.shopNote}>
                    Add this to your plan and the missing ingredients go on
                    your Grocery shopping list.
                  </Text>
                )}

                {lastAdded && <Text style={styles.addedNote}>Added: {lastAdded} ✓</Text>}

                {/* Day picker replaces the "+ Add to Plan" button while open */}
                {pickerFor === selected.id ? (
                  <View style={styles.dayPicker}>
                    <Text style={styles.dayPickerLabel}>Add to which day?</Text>
                    <View style={styles.dayRow}>
                      {DAYS.map((day) => (
                        <TouchableOpacity
                          key={day}
                          style={styles.dayButton}
                          onPress={() => addToPlan(selected, day)}
                        >
                          <Text style={styles.dayButtonText}>{day}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity onPress={() => setPickerFor(null)}>
                      <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={() => setPickerFor(selected.id)}
                  >
                    <Text style={styles.addButtonText}>+ Add to Plan</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity style={styles.closeButton} onPress={closeDetail}>
                  <Text style={styles.closeText}>Close</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#181A0C',
  },
  list: {
    padding: 16,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  banner: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    color: '#F0EDD8',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F0EDD8',
    marginTop: 16,
    marginBottom: 8,
  },
  sectionNote: {
    fontSize: 13,
    color: '#CFCFB0',
    marginBottom: 8,
  },
  featuredCard: {
    backgroundColor: '#222616',
    borderColor: '#7A9A3A',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
  },
  card: {
    backgroundColor: '#222616',
    borderColor: '#3A3F22',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  bestLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7A9A3A',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F0EDD8',
  },
  cardDetail: {
    fontSize: 13,
    color: '#CFCFB0',
    marginTop: 2,
  },
  missingText: {
    fontSize: 13,
    color: '#E57373',
    marginTop: 2,
  },
  detailsHint: {
    fontSize: 13,
    color: '#A8D08D',
    fontWeight: '700',
    marginTop: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#E57373',
    textAlign: 'center',
    marginBottom: 12,
  },
  retryButton: {
    backgroundColor: '#7A9A3A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: '#181A0C',
    fontWeight: '700',
  },
  // Add to Plan / day picker (same as RecipesScreen)
  addButton: {
    backgroundColor: '#7A9A3A',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  addButtonText: {
    color: '#181A0C',
    fontSize: 14,
    fontWeight: '700',
  },
  dayPicker: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#3A3F22',
    paddingTop: 10,
  },
  dayPickerLabel: {
    color: '#F0EDD8',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayButton: {
    backgroundColor: '#222616',
    borderWidth: 1,
    borderColor: '#7A9A3A',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 6,
    marginBottom: 6,
  },
  dayButtonText: {
    color: '#A8D08D',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelText: {
    color: '#9a9a8a',
    fontSize: 13,
    marginTop: 4,
  },
  addedNote: {
    color: '#A8D08D',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
  },
  shopNote: {
    color: '#CFCFB0',
    fontSize: 13,
    marginTop: 10,
  },
  // Detail modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#222616',
    borderColor: '#7A9A3A',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  modalTitle: {
    color: '#F0EDD8',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  modalSectionLabel: {
    color: '#F0EDD8',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 4,
  },
  listItem: {
    color: '#F0EDD8',
    fontSize: 14,
    marginTop: 2,
  },
  closeButton: {
    borderWidth: 1,
    borderColor: '#7A9A3A',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  closeText: {
    color: '#A8D08D',
    fontSize: 14,
    fontWeight: '700',
  },
});
