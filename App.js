// App.js
// Sprig app entry point. This file only sets up the bottom tab navigation;
// each tab's content lives in its own file under screens/.
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';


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
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Inventory" component={InventoryScreen} />
        <Tab.Screen name="Recipes" component={RecipesScreen} />
        <Tab.Screen name="For You" component={ForYouScreen} />
        <Tab.Screen name="Grocery" component={GroceryScreen} />
      </Tab.Navigator>
    </NavigationContainer>
    </SafeAreaProvider>
  );
}
