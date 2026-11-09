// ProfileScreen.js — Profile / Settings, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — comments only, plus two dead styles
// removed (resetButton / resetText — leftover from the "Reset to
// Figma defaults" button, removed Nov 8; nothing uses them now).
// No behaviour changed.
// Profile = display name, avatar emoji, and daily macro goals.
// Saved on this device only (AsyncStorage) — there is no account
// or backend yet. Home reads this profile for its greeting and
// macro goals (see PROFILE_KEY, exported below).

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Shared with HomeScreen — keep this exact string in both files.
// Shape: { name, avatar, goals: { protein, carbs, fat, calories } }
export const PROFILE_KEY = 'sprig_profile_v1';

// Used when nothing is saved yet, and as the fallback for any
// field that is missing or invalid when saving.
export const DEFAULT_PROFILE = {
  name: 'Dorian',
  avatar: '🧑‍🍳',
  goals: { protein: 130, carbs: 250, fat: 65, calories: 2100 },
};

// Avatar choices — emoji only, no image upload yet.
const AVATARS = ['🧑‍🍳', '👩‍🍳', '👨‍🍳', '🧑‍🌾', '👩‍🌾', '🥑', '🌿', '🍳'];

export default function ProfileScreen({ navigation }) {
  const [name, setName] = useState(DEFAULT_PROFILE.name);
  const [avatar, setAvatar] = useState(DEFAULT_PROFILE.avatar);
  // Goal inputs are kept as strings because TextInput values are
  // strings; save() turns them into numbers (see below).
  const [protein, setProtein] = useState(String(DEFAULT_PROFILE.goals.protein));
  const [carbs, setCarbs] = useState(String(DEFAULT_PROFILE.goals.carbs));
  const [fat, setFat] = useState(String(DEFAULT_PROFILE.goals.fat));
  const [calories, setCalories] = useState(String(DEFAULT_PROFILE.goals.calories));
  const [saved, setSaved] = useState(false);
  // Gate: do not render the form until the saved profile has loaded,
  // so the defaults do not flash on screen first and then switch.
  const [loaded, setLoaded] = useState(false);

  // Load the saved profile once, when the screen mounts. Any field
  // that is missing falls back to its default (??, not ||, so a
  // saved 0 would not be replaced — 0 is not a useful goal here,
  // but the fallback is explicit either way).
  useEffect(() => {
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem(PROFILE_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p.name) setName(p.name);
          if (p.avatar) setAvatar(p.avatar);
          if (p.goals) {
            setProtein(String(p.goals.protein ?? DEFAULT_PROFILE.goals.protein));
            setCarbs(String(p.goals.carbs ?? DEFAULT_PROFILE.goals.carbs));
            setFat(String(p.goals.fat ?? DEFAULT_PROFILE.goals.fat));
            setCalories(String(p.goals.calories ?? DEFAULT_PROFILE.goals.calories));
          }
        }
      } catch (e) {
      } finally {
        setLoaded(true);
      }
    };
    load();
  }, []);

  // Save the profile to the phone, then go back. An empty or
  // non-numeric goal falls back to its default (parseInt || default).
  // A blank name falls back to the default name. Note: goBack() runs
  // right after setSaved(true), so the "Saved ✓" text below is
  // rarely seen — it only shows if this screen stays mounted.
  const save = async () => {
    const goals = {
      protein: parseInt(protein, 10) || DEFAULT_PROFILE.goals.protein,
      carbs: parseInt(carbs, 10) || DEFAULT_PROFILE.goals.carbs,
      fat: parseInt(fat, 10) || DEFAULT_PROFILE.goals.fat,
      calories: parseInt(calories, 10) || DEFAULT_PROFILE.goals.calories,
    };
    const profile = { name: name.trim() || DEFAULT_PROFILE.name, avatar, goals };
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    setSaved(true);
    navigation.goBack();
  };

  if (!loaded) return <SafeAreaView style={styles.container} />;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.heading}>Profile &amp; Settings</Text>
        <Text style={styles.note}>
          Saved on this device. When accounts arrive, these will move to your account.
        </Text>

        {/* Display name — shown in Home's greeting ("Good evening, Dorian") */}
        <Text style={styles.label}>Display name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={(t) => { setName(t); setSaved(false); }}
          placeholder="Your name"
          placeholderTextColor="#9a9a8a"
        />

        {/* Avatar — emoji picker, tap to select; also shown on Home */}
        <Text style={styles.label}>Avatar</Text>
        <View style={styles.avatarRow}>
          {AVATARS.map((a) => (
            <TouchableOpacity
              key={a}
              style={[styles.avatarOption, avatar === a && styles.avatarSelected]}
              onPress={() => { setAvatar(a); setSaved(false); }}
            >
              <Text style={styles.avatarText}>{a}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Daily macro goals — these are the goals Home's rings compare against */}
        <Text style={styles.label}>Daily macro goals</Text>
        <View style={styles.goalRow}>
          <Text style={styles.goalLabel}>Protein (g)</Text>
          <TextInput style={styles.goalInput} value={protein} onChangeText={(t) => { setProtein(t); setSaved(false); }} keyboardType="number-pad" />
        </View>
        <View style={styles.goalRow}>
          <Text style={styles.goalLabel}>Carbs (g)</Text>
          <TextInput style={styles.goalInput} value={carbs} onChangeText={(t) => { setCarbs(t); setSaved(false); }} keyboardType="number-pad" />
        </View>
        <View style={styles.goalRow}>
          <Text style={styles.goalLabel}>Fat (g)</Text>
          <TextInput style={styles.goalInput} value={fat} onChangeText={(t) => { setFat(t); setSaved(false); }} keyboardType="number-pad" />
        </View>
        <View style={styles.goalRow}>
          <Text style={styles.goalLabel}>Calories (kcal)</Text>
          <TextInput style={styles.goalInput} value={calories} onChangeText={(t) => { setCalories(t); setSaved(false); }} keyboardType="number-pad" />
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={save}>
          <Text style={styles.saveText}>Save</Text>
        </TouchableOpacity>
        {saved && <Text style={styles.savedText}>Saved ✓</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#181A0C' },
  list: { padding: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: '#F0EDD8', marginBottom: 6 },
  note: { fontSize: 13, color: '#CFCFB0', marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '700', color: '#F0EDD8', marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 8, padding: 12, color: '#F0EDD8', fontSize: 15 },
  avatarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatarOption: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#222616', borderWidth: 2, borderColor: '#3A3F22', justifyContent: 'center', alignItems: 'center' },
  avatarSelected: { borderColor: '#7A9A3A' },
  avatarText: { fontSize: 24 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#222616', borderColor: '#3A3F22', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8 },
  goalLabel: { fontSize: 14, color: '#F0EDD8' },
  goalInput: { color: '#F0EDD8', fontSize: 15, fontWeight: '700', textAlign: 'right', minWidth: 80 },
  saveButton: { backgroundColor: '#7A9A3A', borderRadius: 8, paddingVertical: 12, alignItems: 'center', marginTop: 16 },
  saveText: { color: '#181A0C', fontWeight: '700', fontSize: 15 },
  savedText: { color: '#A8D08D', textAlign: 'center', marginTop: 8 },
});
