// screens/RecipesScreen.js — Nov 18 2026, detail view (tap a card)
// Detail view first, Try Next second (Dorian, Nov 18).
// What changed vs the Nov 8 commented version:
// - Tapping a recipe card now opens a detail modal for that recipe:
//   title, match %, prep + difficulty, On Hand list, Missing list,
//   and "+ Add to Plan" (day picker lives inside the modal now, so
//   the card tap and the Add button never fight each other).
// - Everything else is unchanged: same GET /api/recipes/matches fetch,
//   same field mapping, same meal-plan key Grocery reads, same
//   "Planned:" labels and "Added: ... -> Day" message.
// - Detail data comes only from what the backend already returns
//   (id, title, matchPercentage, onHand, missing, prepTime,
//   difficulty). No instructions, calories, or prices — the backend
//   does not send those yet, so the modal does not show them.

import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 10.0.2.2 routes directly to the host machine's localhost from the
// Android emulator — same as every other screen that calls the backend.
const API_BASE = 'http://10.0.2.2:8000';
const MATCHES_URL = `${API_BASE}/api/recipes/matches`;

// Same key GroceryScreen reads — keep this exact string in both files.
// Shape: { Mon: [recipe, ...], Tue: [], ... } where each recipe is the
// mapped match object below, saved whole so Grocery can use its
// missing / onHand lists without fetching matches again.
export const MEAL_PLAN_KEY = 'sprig_meal_plan_v1';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function RecipesScreen({ navigation }) {  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Which recipe's day picker is open (recipe id, or null if none).
  // Only one picker is open at a time.
  const [pickerFor, setPickerFor] = useState(null);
  // The saved meal plan, loaded so cards can show "Planned: Mon".
  const [plan, setPlan] = useState({});
  // Last add, for the "Added: Chicken and Rice → Mon ✓" message at the top.
  const [lastAdded, setLastAdded] = useState(null);
  // Which recipe's detail modal is open (the whole recipe object,
  // or null when no modal is open). Tapping a card sets this.
  const [selected, setSelected] = useState(null);

  // Ask the backend which recipes match the SAVED inventory.
  // Pasha's endpoint is a GET (it reads the database itself) and returns
  // a bare list using recipeID / recipeTitle, so translate those field
  // names into the id / title shape the recipe cards render.
  const fetchRecipes = async () => {
    try {
      const response = await fetch(MATCHES_URL);
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }
      const rows = await response.json();
      const mapped = rows.map((row) => ({
        id: row.recipeID,
        title: row.recipeTitle,
        matchPercentage: row.matchPercentage,
        onHand: row.onHand,
        missing: row.missing,
        requiredIngredientDetails: row.requiredIngredientDetails || [],
        instructions: row.instructions || '',
        prepTime: row.prepTime,
        difficulty: row.difficulty,
      }));
      setRecipes(mapped);
      setError(null);
    } catch (err) {
      setError(`Couldn't load recipes: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Load the saved meal plan from the phone, so "Planned:" labels
  // are correct when the tab opens.
  const loadPlan = async () => {
    try {
      const raw = await AsyncStorage.getItem(MEAL_PLAN_KEY);
      if (raw) setPlan(JSON.parse(raw));
    } catch (e) {}
  };

  // Refetch every time the tab gains focus, so matches stay fresh
  // after ingredients are added on the Inventory tab.
  useFocusEffect(
    useCallback(() => {
      fetchRecipes();
      loadPlan();
    }, [])
  );

  // Which days is this recipe already planned on?
  // Used to show "Planned: Mon, Wed" on the card.
  const plannedDaysFor = (recipeId) => {
    const days = [];
    DAYS.forEach((day) => {
      const list = plan[day] || [];
      if (list.some((r) => r.id === recipeId)) days.push(day);
    });
    return days;
  };

  // Add a recipe to one day's plan. Re-reads the plan from storage
  // first (instead of trusting state) so a change made elsewhere in
  // the same session cannot be overwritten. Does not add the same
  // recipe twice on the same day. Saves the whole recipe object,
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
        setPlan(current);
      }
      setLastAdded(`${recipe.title} → ${day}`);
      setPickerFor(null);
    } catch (e) {
      setError(`Couldn't save to plan: ${e.message}`);
    }
  };

  // Close the detail modal. Clears the open day picker too, so the
  // next recipe opened does not start with a picker already open.
  const closeDetail = () => {
    setSelected(null);
    setPickerFor(null);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#7A9A3A" />
        <Text style={styles.note}>Loading recipes...</Text>
      </SafeAreaView>
    );
  }

  // Error screen, centred like Home / For You. Retry sets loading
  // first, so the spinner shows while it tries again.
  if (error) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.title}>Recipes</Text>
        <Text style={styles.error}>{error}</Text>
        <Text style={styles.note}>Is the backend running?</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setLoading(true);
            fetchRecipes();
          }}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Recipes</Text>
      <Text style={styles.subtitle}>
        {recipes.length} recipe{recipes.length === 1 ? '' : 's'} matched to your pantry
      </Text>
      <TouchableOpacity
  style={styles.createButton}
  onPress={() => navigation.navigate('CreateRecipe')}
>
  <Text style={styles.createButtonText}>+ Create Recipe</Text>
</TouchableOpacity>
      {lastAdded && <Text style={styles.addedNote}>Added: {lastAdded} ✓</Text>}
      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => {
          const plannedDays = plannedDaysFor(item.id);
          return (
            // Whole card is tappable — tap opens the detail modal.
            // Add to Plan lives inside the modal, not on the card,
            // so the two taps never fight each other.
            <TouchableOpacity style={styles.card} onPress={() => setSelected(item)}>
              <Text style={styles.cardTitle}>
                {item.title} ({item.matchPercentage}% Match)
              </Text>
              {item.prepTime != null && (
                <Text style={styles.cardDetail}>
                  Prep: {item.prepTime} min · {item.difficulty}
                </Text>
              )}
              <Text style={styles.cardDetail}>On Hand: {item.onHand.join(', ')}</Text>
              {item.missing.length > 0 && (
                <Text style={styles.missingText}>Missing: {item.missing.join(', ')}</Text>
              )}
              {plannedDays.length > 0 && (
                <Text style={styles.plannedText}>Planned: {plannedDays.join(', ')}</Text>
              )}
              <Text style={styles.detailsHint}>Tap for details →</Text>
            </TouchableOpacity>
          );
        }}
      />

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
                {selected.prepTime != null && (
                  <Text style={styles.cardDetail}>
                    Prep: {selected.prepTime} min · {selected.difficulty}
                  </Text>
                )}

                <Text style={styles.sectionLabel}>On Hand</Text>
                {selected.onHand.length > 0 ? (
                  selected.onHand.map((name) => (
                    <Text key={name} style={styles.listItem}>• {name}</Text>
                  ))
                ) : (
                  <Text style={styles.listItem}>Nothing on hand yet.</Text>
                )}

                <Text style={styles.sectionLabel}>Missing — buy these</Text>
                {selected.missing.length > 0 ? (
                  selected.missing.map((name) => (
                    <Text key={name} style={styles.missingText}>• {name}</Text>
                  ))
                ) : (
                  <Text style={styles.listItem}>Nothing missing — you have it all.</Text>
                )}

                <Text style={styles.sectionLabel}>Instructions</Text>
                <Text style={styles.listItem}>
                  {selected.instructions
                    ? selected.instructions
                    : 'No instructions provided yet.'}
                </Text>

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
    paddingHorizontal: 20,
    paddingTop: 40,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#181A0C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#F0EDD8',
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    color: '#7A9A3A',
    fontSize: 15,
    marginBottom: 16,
  },
  note: {
    color: '#7A9A3A',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 12,
  },
  error: {
    color: '#E57373',
    fontSize: 15,
    marginBottom: 8,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  createButton: {
  backgroundColor: '#7A9A3A',
  borderRadius: 8,
  paddingVertical: 12,
  alignItems: 'center',
  marginTop: 12,
  marginBottom: 12,
},
createButtonText: {
  color: '#181A0C',
  fontSize: 15,
  fontWeight: '700',
},
retryButton: {
    backgroundColor: '#7A9A3A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 12,
    alignSelf: 'center',
  },
  retryText: {
    color: '#181A0C',
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#222616',
    padding: 14,
    borderRadius: 8,
    marginBottom: 10,
  },
  cardTitle: {
    color: '#F0EDD8',
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  cardDetail: {
    color: '#F0EDD8',
    fontSize: 13,
    marginTop: 2,
  },
  missingText: {
    color: '#E57373',
    fontSize: 13,
    marginTop: 2,
  },
  plannedText: {
    color: '#A8D08D',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  detailsHint: {
    color: '#A8D08D',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },
  addedNote: {
    color: '#A8D08D',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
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
  sectionLabel: {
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
