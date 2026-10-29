// RecipesScreen.js
// Sprig recipe catalog: live recipe matches from the backend.
// Fetches GET /api/recipes/matches and renders one card per recipe
// with its match percentage and on-hand / missing ingredients.
import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

// 10.0.2.2 routes directly to your host machine's localhost from the Android emulator
const API_BASE = 'http://10.0.2.2:8000';
const MATCHES_URL = `${API_BASE}/api/recipes/matches`;

export default function RecipesScreen() {
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  // Refetch every time the tab gains focus, so matches stay fresh
  // after ingredients are added on the Inventory tab.
  useFocusEffect(
    useCallback(() => {
      fetchRecipes();
    }, [])
  );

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
      <SafeAreaView style={styles.container}>
        <Text style={styles.title}>Recipes</Text>
        <Text style={styles.error}>{error}</Text>
        <Text style={styles.note}>Is the backend running?</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Recipes</Text>
      <Text style={styles.subtitle}>
        {recipes.length} recipe{recipes.length === 1 ? '' : 's'} matched to your pantry
      </Text>
      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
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
          </View>
        )}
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
});

