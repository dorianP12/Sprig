// RecipesScreen.js
// Sprig recipe catalog: will hold the dashboard. Placeholder while the tab structure is built.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function RecipesScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Recipes</Text>
      <Text style={styles.note}>Recipe catalog coming soon.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#181A0C',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    color: '#F0EDD8',
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  note: {
    color: '#7A9A3A',
    fontSize: 16,
    textAlign: 'center',
  },
});
