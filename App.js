// App.js
// Sprig app entry point. This file only sets up the bottom tab navigation;
// each tab's content lives in its own file under screens/.
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from './screens/HomeScreen';
import InventoryScreen from './screens/InventoryScreen';
import RecipesScreen from './screens/RecipesScreen';
import ForYouScreen from './screens/ForYouScreen';
import GroceryScreen from './screens/GroceryScreen';

const Tab = createBottomTabNavigator();

export default function App() {
  return (
    <SafeAreaProvider>
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#222616' },
          headerTintColor: '#F0EDD8',
          tabBarStyle: { backgroundColor: '#222616', borderTopColor: '#181A0C' },
          tabBarActiveTintColor: '#7A9A3A',
          tabBarInactiveTintColor: '#9a9a8a',
        }}
      >
        <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="home" size={size} color={color} />) }} />
        <Tab.Screen name="Inventory" component={InventoryScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="list" size={size} color={color} />) }} />
        <Tab.Screen name="Recipes" component={RecipesScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="book" size={size} color={color} />) }} />
        <Tab.Screen name="For You" component={ForYouScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="star" size={size} color={color} />) }} />
      <Tab.Screen name="Grocery" component={GroceryScreen} options={{ tabBarIcon: ({ color, size }) => (<Ionicons name="cart" size={size} color={color} />) }} />

      </Tab.Navigator>
    </NavigationContainer>
    </SafeAreaProvider>
  );
}
