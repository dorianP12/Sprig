import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { INITIAL_PANTRY, MOCK_RECIPES } from '../mockData';


// 10.0.2.2 routes directly to your host machine's localhost from the Android emulator
const API_BASE = 'http://10.0.2.2:8000';
const TEST_INGREDIENT_URL = `${API_BASE}/api/test-ingredient`;
const MATCHES_URL = `${API_BASE}/api/recipes/matches`;
const INVENTORY_URL = `${API_BASE}/api/inventory`;

export default function InventoryScreen() {
  const [pantry, setPantry] = useState(INITIAL_PANTRY);
  const [inputItem, setInputItem] = useState('');
  const [recommendations, setRecommendations] = useState(MOCK_RECIPES);
  const [loading, setLoading] = useState(false);
  const [backendFeedback, setBackendFeedback] = useState('Backend idle.');

  // Load the pantry from the database (Pasha's backend reads UserInventory)
  // and translate rows into the shape the pantry cards render.
  const fetchInventory = async () => {
    try {
      const response = await fetch(INVENTORY_URL);

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const rows = await response.json();

      const items = rows.map((row) => ({
        id: row.inventoryID,
        name: row.ingredientName,
        qty: String(row.quantity),
        unit: row.unitOfMeasure,
      }));

      setPantry(items);
    } catch (error) {
      setBackendFeedback(`Inventory load failed: ${error.message}`);
    }
  };

  // Ask the backend which recipes match the SAVED inventory.
  // Pasha's endpoint is a GET (it reads the database itself) and returns
  // a bare list using recipeID / recipeTitle, so translate those field
  // names into the id / title shape the recipe cards already render.
  const fetchRecommendations = async () => {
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
      }));

      setRecommendations(mapped);
    } catch (error) {
      setBackendFeedback(`Recommendations failed: ${error.message}`);
    }
  };

  // On app start, load the real pantry and matches from the backend.
  // If the backend is not up yet, the sample data stays on screen.
  useEffect(() => {
    fetchInventory();
    fetchRecommendations();
  }, []);

  const handleAddItem = async () => {
    if (!inputItem.trim()) return;

    const itemName = inputItem.trim();
    setLoading(true);
    setBackendFeedback('Sending to Python backend...');

    try {
      const response = await fetch(TEST_INGREDIENT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: itemName }),
      });

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const result = await response.json();
      setBackendFeedback(`Python: ${result.message}`);
      setInputItem('');

      // The ingredient is now saved in the database. Refresh both the
      // pantry list and the recipe matches from the backend so the
      // screen shows exactly what the database holds.
      await fetchInventory();
      await fetchRecommendations();
    } catch (error) {
      setBackendFeedback(`Connection Failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <Text style={styles.header}>Sprig: Front-End Spike</Text>

      {/* Network Status Feedback Banner */}
      <View style={styles.feedbackCard}>
        <Text style={styles.feedbackTitle}>API Integration Status:</Text>
        <Text style={styles.feedbackText}>{backendFeedback}</Text>
      </View>

      {/* Input Section */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Add an ingredient (e.g. Garlic)..."
          value={inputItem}
          onChangeText={setInputItem}
          editable={!loading}
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleAddItem} disabled={loading}>
          {loading ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={styles.btnText}>Add</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Current Pantry Display */}
      <Text style={styles.subHeader}>Current Ingredients ({pantry.length})</Text>
      <FlatList
        data={pantry}
        keyExtractor={(item) => item.id.toString()}
        style={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={styles.cardDetail}>
              {item.qty} {item.unit}
            </Text>
          </View>
        )}
      />

      {/* Matched Recipe Preview */}
      <Text style={styles.subHeader}>Matched Recipes</Text>
      <FlatList
        data={recommendations}
        keyExtractor={(item) => item.id.toString()}
        style={styles.list}
        renderItem={({ item }) => (
          <View style={styles.recipeCard}>
            <Text style={styles.recipeTitle}>
              {item.title} ({item.matchPercentage}% Match)
            </Text>
            <Text style={styles.cardDetail}>On Hand: {item.onHand.join(', ')}</Text>
            <Text style={styles.missingText}>Missing: {item.missing.join(', ')}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 20,
    paddingTop: 40,
  },
  header: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#2E3416',
  },
  feedbackCard: {
    backgroundColor: '#E8F5E9',
    borderColor: '#C8E6C9',
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  feedbackTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  feedbackText: {
    fontSize: 13,
    color: '#1B5E20',
    marginTop: 2,
  },
  subHeader: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 8,
    color: '#444',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#FFF',
  },
  addBtn: {
    backgroundColor: '#4A7C59',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderRadius: 8,
    minWidth: 70,
  },
  btnText: {
    color: '#FFF',
    fontWeight: 'bold',
  },
  list: {
    flexGrow: 0,
    marginBottom: 6,
  },
  card: {
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 6,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#EEE',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  cardDetail: {
    fontSize: 13,
    color: '#777',
  },
  recipeCard: {
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#DDD',
  },
  recipeTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  missingText: {
    fontSize: 13,
    color: '#D32F2F',
    marginTop: 2,
  },
});
