// screens/RecipesScreen.js — Nov 8 2026, branch dorian-meal-plan
// Adds "+ Add to Plan" to each recipe card.
// Tap it, pick a day Mon–Sun, saves to AsyncStorage (sprig_meal_plan_v1).

import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE = 'http://10.0.2.2:8000';
const MATCHES_URL = `${API_BASE}/api/recipes/matches`;

export const MEAL_PLAN_KEY = 'sprig_meal_plan_v1';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function RecipesScreen() {
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pickerFor, setPickerFor] = useState(null);
  const [plan, setPlan] = useState({});
  const [lastAdded, setLastAdded] = useState(null);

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

  const loadPlan = async () => {
    try {
      const raw = await AsyncStorage.getItem(MEAL_PLAN_KEY);
      if (raw) setPlan(JSON.parse(raw));
    } catch (e) {}
  };

  useFocusEffect(
    useCallback(() => {
      fetchRecipes();
      loadPlan();
    }, [])
  );

  const plannedDaysFor = (recipeId) => {
    const days = [];
    DAYS.forEach((day) => {
      const list = plan[day] || [];
      if (list.some((r) => r.id === recipeId)) days.push(day);
    });
    return days;
  };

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

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#7A9A3A" />
        <Text style={styles.note}>Loading recipes...</Text>
      </SafeAreaView>
    );
  }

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
      {lastAdded && <Text style={styles.addedNote}>Added: {lastAdded} ✓</Text>}
      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => {
          const plannedDays = plannedDaysFor(item.id);
          return (
            <View style={styles.card}>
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
              {pickerFor === item.id ? (
                <View style={styles.dayPicker}>
                  <Text style={styles.dayPickerLabel}>Add to which day?</Text>
                  <View style={styles.dayRow}>
                    {DAYS.map((day) => (
                      <TouchableOpacity
                        key={day}
                        style={styles.dayButton}
                        onPress={() => addToPlan(item, day)}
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
                  onPress={() => setPickerFor(item.id)}
                >
                  <Text style={styles.addButtonText}>+ Add to Plan</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />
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
});
