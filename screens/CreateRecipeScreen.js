// CreateRecipeScreen.js — final release, Dec 2026
// Create Recipe mode: the user builds their own recipe and it is
// saved through the backend into the database (POST /api/recipes),
// then appears in Recipes with a pantry match percentage.
// No AI generation and no account — the Recipe shape sent here is
// the same blueprint the backend class validates:
// { title, prepTime, difficulty, instructions,
//   ingredients: [{ ingredientName, requiredQuantity, unitOfMeasure }] }

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// 10.0.2.2 routes directly to the host machine's localhost from the
// Android emulator, same as the other screens.
const API_BASE = 'http://10.0.2.2:8000';

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

export default function CreateRecipeScreen({ navigation }) {
  const [title, setTitle] = useState('');
  const [prepTime, setPrepTime] = useState('');
  const [difficulty, setDifficulty] = useState('Easy');
  const [instructions, setInstructions] = useState('');
  const [ingredients, setIngredients] = useState([
    { ingredientName: '', requiredQuantity: '', unitOfMeasure: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const updateIngredient = (index, field, value) => {
    setIngredients((current) =>
      current.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const addIngredient = () => {
    setIngredients((current) => [
      ...current,
      { ingredientName: '', requiredQuantity: '', unitOfMeasure: '' },
    ]);
  };

  const removeIngredient = (index) => {
    setIngredients((current) => current.filter((_, i) => i !== index));
  };

  const saveRecipe = async () => {
    const cleanTitle = title.trim();
    const minutes = parseInt(prepTime, 10);
    const cleanIngredients = ingredients
      .map((item) => ({
        ingredientName: item.ingredientName.trim(),
        requiredQuantity: parseFloat(item.requiredQuantity),
        unitOfMeasure: item.unitOfMeasure.trim(),
      }))
      .filter((item) => item.ingredientName !== '');

    if (!cleanTitle) {
      setError('Give your recipe a title.');
      return;
    }
    if (!minutes || minutes <= 0) {
      setError('Prep time must be a number of minutes greater than zero.');
      return;
    }
    if (cleanIngredients.length === 0) {
      setError('Add at least one ingredient.');
      return;
    }
    if (cleanIngredients.some((item) => !item.requiredQuantity || item.requiredQuantity <= 0 || !item.unitOfMeasure)) {
      setError('Every ingredient needs a quantity greater than zero and a unit.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/api/recipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          prepTime: minutes,
          difficulty,
          instructions: instructions.trim(),
          ingredients: cleanIngredients,
        }),
      });
      if (!response.ok) {
        let message = `Save failed (${response.status}).`;
        try {
          const data = await response.json();
          if (typeof data.detail === 'string') message = data.detail;
        } catch (e) {}
        throw new Error(message);
      }
      // Back to Recipes — that tab refetches on focus, so the new
      // recipe shows up with its match percentage.
      navigation.goBack();
    } catch (e) {
      setError(e.message || 'Could not save. Is the backend running?');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Create Recipe</Text>
        <Text style={styles.subtitle}>
          Build your own recipe. It saves to the database and joins your pantry matches.
        </Text>

        <Text style={styles.label}>Title</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Garlic Butter Rice"
          placeholderTextColor="#9a9a8a"
        />

        <Text style={styles.label}>Prep time (minutes)</Text>
        <TextInput
          style={styles.input}
          value={prepTime}
          onChangeText={setPrepTime}
          placeholder="20"
          placeholderTextColor="#9a9a8a"
          keyboardType="numeric"
        />

        <Text style={styles.label}>Difficulty</Text>
        <View style={styles.difficultyRow}>
          {DIFFICULTIES.map((level) => (
            <TouchableOpacity
              key={level}
              style={[styles.difficultyButton, difficulty === level && styles.difficultySelected]}
              onPress={() => setDifficulty(level)}
            >
              <Text style={[styles.difficultyText, difficulty === level && styles.difficultyTextSelected]}>
                {level}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Ingredients</Text>
        {ingredients.map((item, index) => (
          <View key={index} style={styles.ingredientRow}>
            <TextInput
              style={[styles.input, styles.ingredientName]}
              value={item.ingredientName}
              onChangeText={(value) => updateIngredient(index, 'ingredientName', value)}
              placeholder="Rice"
              placeholderTextColor="#9a9a8a"
            />
            <TextInput
              style={[styles.input, styles.ingredientQuantity]}
              value={item.requiredQuantity}
              onChangeText={(value) => updateIngredient(index, 'requiredQuantity', value)}
              placeholder="200"
              placeholderTextColor="#9a9a8a"
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, styles.ingredientUnit]}
              value={item.unitOfMeasure}
              onChangeText={(value) => updateIngredient(index, 'unitOfMeasure', value)}
              placeholder="grams"
              placeholderTextColor="#9a9a8a"
            />
            {ingredients.length > 1 && (
              <TouchableOpacity style={styles.removeButton} onPress={() => removeIngredient(index)}>
                <Text style={styles.removeText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
        <TouchableOpacity style={styles.addButton} onPress={addIngredient}>
          <Text style={styles.addText}>+ Add ingredient</Text>
        </TouchableOpacity>

        <Text style={styles.label}>Instructions</Text>
        <TextInput
          style={[styles.input, styles.instructionsInput]}
          value={instructions}
          onChangeText={setInstructions}
          placeholder="How do you make it?"
          placeholderTextColor="#9a9a8a"
          multiline
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
          onPress={saveRecipe}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#181A0C" />
          ) : (
            <Text style={styles.saveText}>Save Recipe</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#181A0C', padding: 16 },
  title: { fontSize: 24, fontWeight: '700', color: '#F0EDD8' },
  subtitle: { fontSize: 13, color: '#CFCFB0', marginTop: 4, marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '700', color: '#F0EDD8', marginTop: 14, marginBottom: 6 },
  input: {
    backgroundColor: '#222616',
    borderColor: '#3A3F22',
    borderWidth: 1,
    borderRadius: 8,
    color: '#F0EDD8',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  difficultyRow: { flexDirection: 'row', gap: 8 },
  difficultyButton: {
    flex: 1,
    backgroundColor: '#222616',
    borderColor: '#3A3F22',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  difficultySelected: { backgroundColor: '#7A9A3A', borderColor: '#7A9A3A' },
  difficultyText: { color: '#F0EDD8', fontWeight: '600' },
  difficultyTextSelected: { color: '#181A0C' },
  ingredientRow: { flexDirection: 'row', gap: 8, marginBottom: 8, alignItems: 'center' },
  ingredientName: { flex: 3 },
  ingredientQuantity: { flex: 1.2 },
  ingredientUnit: { flex: 1.6 },
  removeButton: { paddingHorizontal: 6, paddingVertical: 10 },
  removeText: { color: '#E57373', fontSize: 16, fontWeight: '700' },
  addButton: { paddingVertical: 8 },
  addText: { color: '#7A9A3A', fontSize: 15, fontWeight: '700' },
  instructionsInput: { minHeight: 90, textAlignVertical: 'top' },
  error: { color: '#E57373', fontSize: 14, marginTop: 14 },
  saveButton: {
    backgroundColor: '#7A9A3A',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 32,
  },
  saveButtonDisabled: { backgroundColor: '#3A3F22' },
  saveText: { color: '#181A0C', fontSize: 16, fontWeight: '700' },
});