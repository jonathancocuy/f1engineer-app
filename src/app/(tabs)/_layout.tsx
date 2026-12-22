import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FloatingTabBar } from '../../components/FloatingTabBar';

export default function TabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      tabBar={FloatingTabBar}
      screenOptions={{
        headerShown: false, // every tab renders its own large title in-page
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('nav.pitWallTab'),
          tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="live"
        options={{
          title: t('nav.live'),
          tabBarIcon: ({ color, size }) => <Ionicons name="speedometer" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t('nav.history'),
          tabBarIcon: ({ color, size }) => <Ionicons name="time" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav.settings'),
          tabBarIcon: ({ color, size }) => <Ionicons name="settings" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
