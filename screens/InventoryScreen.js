// screens/InventoryScreen.js — Nov 8 2026, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — no behaviour changed, comments only.
// Inventory = the pantry: what the user has on hand.
// 1. List ingredients from GET /api/inventory (live backend data)
// 2. Add an ingredient via POST /api/test-ingredient, with an
//    optional "Expires in ___ days" — expiry is stored on the phone
//    until Shane's backend expiry field lands (see EXPIRY_KEY)
// 3. Remove an ingredient via DELETE /api/inventory/{id}
// 4. If the backend is down, show a full error screen with Retry —
//    do NOT quietly keep showing the sample pantry (that was the
//    old bug, fixed Nov 8). Pantry starts as [] on purpose.

import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 10.0.2.2 routes directly to the host machine's localhost from the
// Android emulator — same as every other screen that calls the backend.
const API_BASE = 'http://10.0.2.2:8000';
// POST /api/test-ingredient is the backend's add-ingredient route
// (the name is Pasha's — it is not a test, it really adds the item).
const TEST_INGREDIENT_URL = `${API_BASE}/api/test-ingredient`;
// GET /api/inventory lists the pantry; DELETE /api/inventory/{id}
// removes one item. The DELETE endpoint returns HTTP 500 as of
// Nov 8 — Pasha's bug, not front-end. See handleRemoveItem.
const INVENTORY_URL = `${API_BASE}/api/inventory`;
// Local expiry dates, saved on the phone. Shape: { "garlic": "2026-11-13" }
// (lowercased name -> YYYY-MM-DD). Temporary: when Shane adds an
// expiry field to the backend (due Mon/Tue Nov 9–10), fetchInventory
// already reads row.expiryDate / row.expiresOn, so the local map
// stops being needed for new items.
const EXPIRY_KEY = 'sprig_inventory_expiry_v1';

// Whole days from today until dateStr ("YYYY-MM-DD").
// Both dates are set to midnight first, so "tomorrow" is 1, not 0.9.
function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(dateStr + 'T00:00:00');
  const ms = exp - today;
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

// Human label for an expiry date, e.g. "Expires in 5 days".
function expiryLabel(dateStr) {
  const d = daysUntil(dateStr);
  if (d === null) return 'Expiry not set';
  if (d < 0) return `Expired ${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} ago`;
  if (d === 0) return 'Expires today';
  if (d === 1) return 'Expires in 1 day';
  return `Expires in ${d} days`;
}

export default function InventoryScreen() {
  // Starts empty on purpose — no sample pantry. If the backend
  // fails, the error screen shows instead of fake data.
  const [pantry, setPantry] = useState([]);
  const [inputItem, setInputItem] = useState('');
  const [inputDays, setInputDays] = useState('');
  const [expiryMap, setExpiryMap] = useState({});
  // loading = an Add is in progress (button shows a spinner).
  const [loading, setLoading] = useState(false);
  // initialLoading = the first pantry fetch is in progress.
  // Kept separate so Retry can re-show the spinner.
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  // Last backend result, shown in the "API Integration Status" card.
  const [backendFeedback, setBackendFeedback] = useState('Backend idle.');

  // Load the local expiry map from the phone.
  const loadExpiryMap = async () => {
    try {
      const raw = await AsyncStorage.getItem(EXPIRY_KEY);
      if (raw) setExpiryMap(JSON.parse(raw));
    } catch (e) {}
  };

  // Fetch the pantry from the backend and translate the backend's
  // field names (inventoryID / ingredientName / unitOfMeasure) into
  // the id / name / unit shape this screen renders. Reads
  // row.expiryDate or row.expiresOn if the backend sends one.
  const fetchInventory = async () => {
    try {
      setLoadError(null);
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
        expiryDate: row.expiryDate || row.expiresOn || null,
      }));
      setPantry(items);
    } catch (error) {
      setLoadError(`Couldn't load inventory: ${error.message}`);
    } finally {
      setInitialLoading(false);
    }
  };

  // Refetch every time the tab gains focus, so the pantry stays fresh
  // after ingredients are added or removed.
  useFocusEffect(
    useCallback(() => {
      loadExpiryMap();
      fetchInventory();
    }, [])
  );

  // Add an ingredient: POST to the backend, then — only if the user
  // typed a number of days — save its expiry date on the phone
  // (the backend has no expiry field yet). Clears the inputs and
  // refetches the pantry so the new item shows up.
  const handleAddItem = async () => {
    if (!inputItem.trim()) return;
    const itemName = inputItem.trim();
    setLoading(true);
    setBackendFeedback('Sending to Python backend...');
    try {
      const response = await fetch(TEST_INGREDIENT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: itemName }),
      });
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }
      const result = await response.json();
      setBackendFeedback(`Python: ${result.message}`);
      const days = parseInt(inputDays, 10);
      if (!isNaN(days) && days >= 0) {
        const exp = new Date();
        exp.setDate(exp.getDate() + days);
        const iso = exp.toISOString().slice(0, 10);
        const next = { ...expiryMap, [itemName.toLowerCase()]: iso };
        setExpiryMap(next);
        await AsyncStorage.setItem(EXPIRY_KEY, JSON.stringify(next));
      }
      setInputItem('');
      setInputDays('');
      await fetchInventory();
    } catch (error) {
      setBackendFeedback(`Connection Failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Remove an ingredient: DELETE on the backend, and drop its local
  // expiry date too so a later item with the same name does not
  // inherit a stale date. If the DELETE fails, the item stays and
  // the feedback says so — as of Nov 8 it fails with HTTP 500,
  // which is Pasha's endpoint, not this screen.
  const handleRemoveItem = async (item) => {
    setBackendFeedback(`Removing ${item.name}...`);
    try {
      const response = await fetch(`${INVENTORY_URL}/${item.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }
      setBackendFeedback(`${item.name} removed.`);
      const next = { ...expiryMap };
      delete next[item.name.toLowerCase()];
      setExpiryMap(next);
      await AsyncStorage.setItem(EXPIRY_KEY, JSON.stringify(next));
      await fetchInventory();
    } catch (error) {
      setBackendFeedback(
        `Couldn't remove ${item.name}: ${error.message} — Pasha's DELETE endpoint may not be ready yet.`
      );
    }
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#7A9A3A" />
      </SafeAreaView>
    );
  }

  // Error screen, centred like Home / For You / Recipes. Retry sets
  // initialLoading first, so the spinner shows while it tries again.
  if (loadError) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>{loadError}</Text>
        <Text style={styles.note}>Is the backend running?</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => {
            setInitialLoading(true);
            fetchInventory();
          }}
        >
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Inventory</Text>
      <Text style={styles.subtitle}>
        {pantry.length} ingredient{pantry.length === 1 ? '' : 's'} in your pantry
      </Text>
      <View style={styles.feedbackCard}>
        <Text style={styles.feedbackTitle}>API Integration Status:</Text>
        <Text style={styles.feedbackText}>{backendFeedback}</Text>
      </View>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Add an ingredient (e.g. Garlic)..."
          placeholderTextColor="#9a9a8a"
          value={inputItem}
          onChangeText={setInputItem}
          editable={!loading}
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleAddItem} disabled={loading}>
          {loading ? (
            <ActivityIndicator size="small" color="#181A0C" />
          ) : (
            <Text style={styles.btnText}>Add</Text>
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Expires in ___ days (optional)"
          placeholderTextColor="#9a9a8a"
          value={inputDays}
          onChangeText={setInputDays}
          keyboardType="numeric"
          editable={!loading}
        />
      </View>
      <FlatList
        data={pantry}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => {
          // Backend expiry wins if the backend sends one; otherwise
          // use the local date saved when the item was added.
          const localDate = expiryMap[item.name.toLowerCase()];
          const dateStr = item.expiryDate || localDate || null;
          const d = daysUntil(dateStr);
          const expired = d !== null && d < 0;
          // "Soon" = 0–2 days left, shown in yellow.
          const soon = d !== null && d >= 0 && d <= 2;
          return (
            <View style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardDetail}>
                  {item.qty} {item.unit}
                </Text>
                <Text style={[styles.expiryText, expired && styles.expiredText, soon && styles.soonText]}>
                  {expiryLabel(dateStr)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => handleRemoveItem(item)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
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
  center: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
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
    marginBottom: 12,
  },
  note: {
    color: '#7A9A3A',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 12,
  },
  feedbackCard: {
    backgroundColor: '#222616',
    borderColor: '#3A3F22',
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  feedbackTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#A8D08D',
  },
  feedbackText: {
    fontSize: 13,
    color: '#CFCFB0',
    marginTop: 2,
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
    borderColor: '#3A3F22',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#222616',
    color: '#F0EDD8',
  },
  addBtn: {
    backgroundColor: '#7A9A3A',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderRadius: 8,
    minWidth: 70,
  },
  btnText: {
    color: '#181A0C',
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#222616',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#3A3F22',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F0EDD8',
  },
  cardDetail: {
    fontSize: 13,
    color: '#CFCFB0',
    marginTop: 2,
  },
  expiryText: {
    fontSize: 13,
    color: '#A8D08D',
    marginTop: 2,
  },
  soonText: {
    color: '#E8C547',
    fontWeight: '700',
  },
  expiredText: {
    color: '#E57373',
    fontWeight: '700',
  },
  removeText: {
    color: '#E57373',
    fontSize: 13,
    fontWeight: '700',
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
    marginTop: 12,
  },
  retryText: {
    color: '#181A0C',
    fontWeight: '700',
  },
});
