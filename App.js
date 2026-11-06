// App.js — v2
// Stack on top of tabs: MainTabs + Profile. Gear in header opens Profile.

import React from 'react';
import { TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from './screens/HomeScreen';
import InventoryScreen from './screens/InventoryScreen';
import RecipesScreen from './screens/RecipesScreen';
import ForYouScreen from './screens/ForYouScreen';
import GroceryScreen from './screens/GroceryScreen';
import ProfileScreen from './screens/ProfileScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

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

export default function App() {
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
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
