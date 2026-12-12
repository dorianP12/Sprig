// App.js — v3, Nov 8 2026, branch dorian-comment-pass
// COMMENT PASS ONLY (Issue #5) — no behaviour changed, comments only.
// App.js = the entry point: navigation + the first-launch disclaimer.
// 1. TabNavigator — the 5 bottom tabs (Home, Inventory, Recipes,
//    For You, Grocery), with a gear icon in the header that opens Profile
// 2. Stack.Navigator — MainTabs underneath, Profile on top of it
//    (Profile is a stack screen, not a tab, so it gets a back button)
// 3. DisclaimerModal — first-launch Health & Safety Disclaimer,
//    exact Figma wording, shown over everything until accepted

import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Modal, ScrollView, Text, View, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import HomeScreen from './screens/HomeScreen';
import InventoryScreen from './screens/InventoryScreen';
import RecipesScreen from './screens/RecipesScreen';
import ForYouScreen from './screens/ForYouScreen';
import GroceryScreen from './screens/GroceryScreen';
import ProfileScreen from './screens/ProfileScreen';
import CreateRecipeScreen from './screens/CreateRecipeScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Acceptance flag, saved on the phone. Value is the string '1'
// (AsyncStorage stores strings only). First launch only — the
// Figma preview shows the modal every launch because it does not
// persist acceptance; this app does.
const DISCLAIMER_KEY = 'sprig_disclaimer_accepted_v1';

// The 5 bottom tabs. The gear icon in every tab header opens
// Profile — it works from any tab because Profile is a stack
// screen above the tabs (see App below), not a tab itself.
function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ navigation }) => ({
        headerStyle: { backgroundColor: '#222616' },
        headerTintColor: '#F0EDD8',
        headerRight: () => (
          <TouchableOpacity
            onPress={() => navigation.navigate('Profile')}
            style={{ marginRight: 16 }}
          >
            <Ionicons name="settings-outline" size={24} color="#F0EDD8" />
          </TouchableOpacity>
        ),
        tabBarStyle: { backgroundColor: '#222616', borderTopColor: '#181A0C' },
        tabBarActiveTintColor: '#7A9A3A',
        tabBarInactiveTintColor: '#9a9a8a',
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="home" size={size} color={color} />) }} />
      <Tab.Screen name="Inventory" component={InventoryScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="list" size={size} color={color} />) }} />
      <Tab.Screen name="Recipes" component={RecipesScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="book" size={size} color={color} />) }} />
      <Tab.Screen name="For You" component={ForYouScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="star" size={size} color={color} />) }} />
      <Tab.Screen name="Grocery" component={GroceryScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="cart" size={size} color={color} />) }} />
    </Tab.Navigator>
  );
}

// First-launch disclaimer modal. Deliberately no close / X button
// and no Decline — the only way past it is to tick the checkbox
// and tap "I Understand". The button stays greyed out and disabled
// until the box is ticked. Text is exact Figma wording — do not
// paraphrase it. To re-test the modal: clear app storage in the
// emulator, or uninstall and reinstall the app.
function DisclaimerModal({ visible, onAccept }) {
  const [checked, setChecked] = useState(false);

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.modalTitle}>Health &amp; Safety Disclaimer</Text>
            <Text style={styles.modalSubtitle}>Please read before continuing</Text>

            <Text style={styles.sectionHeading}>🥩 RAW FOOD SAFETY</Text>
            <Text style={styles.sectionText}>
              Sprig provides recipe suggestions based on your pantry inventory. Some recipes may call for raw or undercooked ingredients including meat, poultry, seafood, shellfish, eggs, and unpasteurized products. Consuming these items carries an inherent risk of foodborne illness, especially for pregnant individuals, young children, the elderly, and those with compromised immune systems. Always handle raw foods with proper hygiene, cook to safe internal temperatures, and follow food safety guidelines from your local health authority.
            </Text>

            <Text style={styles.sectionHeading}>🚨 ALLERGY WARNING</Text>
            <Text style={styles.sectionText}>
              Sprig's ingredient matching and dietary filters are provided for convenience only and are not a substitute for professional medical or dietary advice. Allergen information may be incomplete or inaccurate. If you have a known food allergy or intolerance, always independently verify every ingredient in a recipe before preparing or consuming it. Sprig is not responsible for allergic reactions or adverse health events resulting from the use of this application.
            </Text>

            <Text style={styles.sectionHeading}>📋 LIMITATION OF LIABILITY</Text>
            <Text style={styles.sectionText}>
              Sprig Technologies, Inc. provides nutritional data, macro calculations, grocery pricing, and recipe recommendations on an "as-is" basis for informational purposes only. This information does not constitute medical, nutritional, or dietary advice. Sprig makes no warranties, express or implied, regarding the accuracy, completeness, or fitness for a particular purpose of any content within the application. By using Sprig, you agree that Sprig Technologies, Inc. shall not be liable for any direct, indirect, incidental, or consequential damages arising from your use of this application or reliance on any content herein.
            </Text>

            <View style={styles.tipBox}>
              <Text style={styles.tipText}>
                💡 Always consult a qualified healthcare professional before making significant changes to your diet, especially if you have a medical condition, are pregnant, nursing, or managing a chronic illness.
              </Text>
            </View>

            {/* Required checkbox — the Continue button below stays
                disabled until this is ticked. */}
            <TouchableOpacity
              style={styles.checkRow}
              onPress={() => setChecked(!checked)}
            >
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={styles.checkText}>
                I have read and understood the disclaimer. I acknowledge that Sprig is not liable for food safety incidents, allergic reactions, or health outcomes.
              </Text>
            </TouchableOpacity>
          </ScrollView>

          <TouchableOpacity
            style={[styles.continueButton, !checked && styles.continueButtonDisabled]}
            onPress={onAccept}
            disabled={!checked}
          >
            <Text style={[styles.continueText, !checked && styles.continueTextDisabled]}>
              I Understand — Continue to Sprig
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export default function App() {
  const [showDisclaimer, setShowDisclaimer] = useState(false);

  // On launch, check whether the disclaimer was already accepted.
  // If the storage read itself fails, show the modal — failing
  // safe (show it) rather than skipping it.
  useEffect(() => {
    const checkDisclaimer = async () => {
      try {
        const accepted = await AsyncStorage.getItem(DISCLAIMER_KEY);
        if (!accepted) setShowDisclaimer(true);
      } catch (e) {
        setShowDisclaimer(true);
      }
    };
    checkDisclaimer();
  }, []);

  // Save acceptance, then hide the modal. It will not show again
  // on the next launch (until app storage is cleared).
  const acceptDisclaimer = async () => {
    try {
      await AsyncStorage.setItem(DISCLAIMER_KEY, '1');
    } catch (e) {}
    setShowDisclaimer(false);
  };

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="MainTabs" component={TabNavigator} />
          <Stack.Screen
            name="Profile"
            component={ProfileScreen}
            options={{
              headerShown: true,
              title: 'Profile & Settings',
              headerStyle: { backgroundColor: '#222616' },
              headerTintColor: '#F0EDD8',
            }}
          />
          <Stack.Screen
            name="CreateRecipe"
            component={CreateRecipeScreen}
            options={{
              headerShown: true,
              title: 'Create Recipe',
              headerStyle: { backgroundColor: '#222616' },
              headerTintColor: '#F0EDD8',
            }}
          />
        </Stack.Navigator>
        {/* Rendered outside the Stack, inside the NavigationContainer,
            so the modal overlays every tab and the Profile screen. */}
        <DisclaimerModal visible={showDisclaimer} onAccept={acceptDisclaimer} />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#222616',
    borderColor: '#3A3F22',
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    maxHeight: '85%',
    width: '100%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F0EDD8',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#CFCFB0',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F0EDD8',
    marginTop: 12,
    marginBottom: 4,
  },
  sectionText: {
    fontSize: 13,
    color: '#CFCFB0',
    lineHeight: 18,
  },
  tipBox: {
    backgroundColor: '#4A3A1A',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  tipText: {
    fontSize: 13,
    color: '#F0EDD8',
    lineHeight: 18,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 16,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#7A9A3A',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: '#7A9A3A',
  },
  checkmark: {
    color: '#181A0C',
    fontWeight: '700',
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    color: '#F0EDD8',
    lineHeight: 18,
  },
  continueButton: {
    backgroundColor: '#7A9A3A',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  continueButtonDisabled: {
    backgroundColor: '#3A3F22',
  },
  continueText: {
    color: '#181A0C',
    fontSize: 15,
    fontWeight: '700',
  },
  continueTextDisabled: {
    color: '#9a9a8a',
  },
});
