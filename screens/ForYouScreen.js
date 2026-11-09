// ForYouScreen.js — v2, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — no behaviour changed, comments only.
// For You = personalized recipe matches, sorted best-first.
// 1. Banner image at the top (no in-screen "For You" title — the
//    nav header already says it)
// 2. BEST MATCH featured card — the top match, highlighted
// 3. "More for you" — the rest, in match order
// Same backend call as Recipes / Home (GET /api/recipes/matches),
// but view-only here: no "+ Add to Plan" — that lives on Recipes.

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

// 10.0.2.2 routes directly to the host machine's localhost from the
// Android emulator — same as every other screen that calls the backend.
const API_URL = 'http://10.0.2.2:8000/api/recipes/matches';

// Banner image for the For You tab — Unsplash stock photo, remote
// for now. Not a photo of any recipe in the list; swap later if
// you want a local asset or the featured recipe's photo.
const BANNER_IMAGE =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80';

export default function ForYouScreen() {
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
  // own featured card; the rest render in the FlatList below, so the
  // top recipe is never shown twice.
  const featured = recipes[0];
  const rest = recipes.slice(1);

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={rest}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <Image source={{ uri: BANNER_IMAGE }} style={styles.banner} resizeMode="cover" />

            <Text style={styles.subtitle}>
              Sorted by best match — {recipes.length} recipes from your pantry
            </Text>

            {featured && (
              <View style={styles.featuredCard}>
                <Text style={styles.bestLabel}>BEST MATCH</Text>
                <Text style={styles.cardTitle}>
                  {featured.title} ({featured.matchPercentage}% Match)
                </Text>
                {/* prepTime is shown as-is (e.g. "30"), with no "min"
                    label — Recipes and Home add "mins" to theirs. */}
                <Text style={styles.cardDetail}>
                  {featured.prepTime} · {featured.difficulty}
                </Text>
                <Text style={styles.cardDetail}>On Hand: {featured.onHand.join(', ')}</Text>
                {featured.missing.length > 0 && (
                  <Text style={styles.missingText}>Missing: {featured.missing.join(', ')}</Text>
                )}
              </View>
            )}

            {rest.length > 0 && <Text style={styles.sectionTitle}>More for you</Text>}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {item.title} ({item.matchPercentage}% Match)
            </Text>
            <Text style={styles.cardDetail}>
              {item.prepTime} · {item.difficulty}
            </Text>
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
});
