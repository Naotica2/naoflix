import {
  BottomTabBarProps,
  BottomTabNavigationOptions,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { InteractionManager } from 'react-native';
import { AndroidSoftInputModes, KeyboardController } from 'react-native-keyboard-controller';
import { EpisodeBaruHomeContext } from '../../misc/context';
import { useLanguage } from '../../misc/LanguageContext';
import { HomeNavigator, RootStackNavigator } from '../../types/navigation';
import { BottomNav, NavItem } from '../../ui';
import HomePage from './HomePage';
import AnimePage from './AnimeScreen';
import FilmPage from './FilmPage';
import KomikPage from './KomikPage';
import AccountPage from './AccountPage';
import BrowsePage from './BrowsePage';
import MyListsPage from './MyListsPage';
import ForumPage from '../../screens/ForumPage';
import MessagesPage from './MessagesPage';

type Props = NativeStackScreenProps<RootStackNavigator, 'Home'>;
const Tab = createBottomTabNavigator<HomeNavigator>();

const TAB_SCREEN_OPTIONS: BottomTabNavigationOptions = { animation: 'fade', headerShown: false };

const VISIBLE_TAB_ROUTES: (keyof HomeNavigator)[] = [
  'HomePage',
  'BrowsePage',
  'ForumPage',
  'MyListsPage',
  'AccountPage',
];

const NaoTabBar = memo(function NaoTabBar(props: BottomTabBarProps) {
  const { state, descriptors, navigation } = props;
  const items: NavItem[] = [];
  for (const route of state.routes) {
    if (!VISIBLE_TAB_ROUTES.includes(route.name as keyof HomeNavigator)) continue;
    const { options } = descriptors[route.key];
    const label =
      typeof options.tabBarLabel === 'string'
        ? options.tabBarLabel
        : typeof options.title === 'string'
          ? options.title
          : route.name;
    items.push({
      key: route.name,
      label,
      icon: (options as any).tabBarIconName || 'home',
      iconOutline: (options as any).tabBarIconOutline || (options as any).tabBarIconName || 'home',
    });
  }
  const activeKey = state.routes[state.index]?.name;
  const onSelect = (key: string) => {
    const route = state.routes.find(r => r.name === key);
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (key !== activeKey && !event.defaultPrevented) {
      navigation.dispatch({
        ...CommonActions.navigate(route.name, route.params),
        target: state.key,
      });
    }
  };
  return <BottomNav items={items} activeKey={activeKey} onSelect={onSelect} />;
});

function BottomTabs(props: Props) {
  const { setParamsState: setAnimeData } = useContext(EpisodeBaruHomeContext);
  const { t } = useLanguage();

  useEffect(() => {
    if (props.route.params?.data) setAnimeData?.(props.route.params.data);
  }, [props.route.params?.data, setAnimeData]);

  const isHomeFocusedRef = useRef(false);
  const pendingInputModeTaskRef = useRef<{ cancel: () => void } | null>(null);
  useFocusEffect(
    useCallback(() => {
      isHomeFocusedRef.current = true;
      pendingInputModeTaskRef.current?.cancel();
      pendingInputModeTaskRef.current = InteractionManager.runAfterInteractions(() => {
        pendingInputModeTaskRef.current = null;
        if (isHomeFocusedRef.current)
          KeyboardController.setInputMode(AndroidSoftInputModes.SOFT_INPUT_ADJUST_PAN);
      });
      return () => {
        isHomeFocusedRef.current = false;
        pendingInputModeTaskRef.current?.cancel();
        pendingInputModeTaskRef.current = InteractionManager.runAfterInteractions(() => {
          pendingInputModeTaskRef.current = null;
          if (!isHomeFocusedRef.current) KeyboardController.setDefaultMode();
        });
      };
    }, []),
  );

  const dt = useMemo(
    () => ({
      home: t('tabs.home'),
      browse: t('tabs.browse'),
      forum: t('tabs.forum'),
      myLists: t('tabs.myLists'),
      account: t('tabs.account'),
    }),
    [t],
  );

  const hidden = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' } } as any;

  return (
    <Tab.Navigator
      detachInactiveScreens
      screenOptions={TAB_SCREEN_OPTIONS}
      tabBar={p => <NaoTabBar {...p} />}>
      <Tab.Screen
        name="HomePage"
        component={HomePage}
        options={
          {
            title: dt.home,
            tabBarIconName: 'home',
            tabBarIconOutline: 'home-outline',
          } as any
        }
      />
      <Tab.Screen
        name="BrowsePage"
        component={BrowsePage}
        options={
          {
            title: dt.browse,
            tabBarIconName: 'compass',
            tabBarIconOutline: 'compass-outline',
          } as any
        }
      />
      <Tab.Screen
        name="ForumPage"
        component={ForumPage}
        options={
          {
            title: dt.forum,
            tabBarIconName: 'forum',
            tabBarIconOutline: 'forum-outline',
          } as any
        }
      />
      <Tab.Screen
        name="MyListsPage"
        component={MyListsPage}
        options={
          {
            title: dt.myLists,
            tabBarIconName: 'bookmark-multiple',
            tabBarIconOutline: 'bookmark-multiple-outline',
          } as any
        }
      />
      <Tab.Screen
        name="AccountPage"
        component={AccountPage}
        options={
          {
            title: dt.account,
            tabBarIconName: 'account',
            tabBarIconOutline: 'account-outline',
          } as any
        }
      />

      {/* Dipertahankan sebagai route tersembunyi agar navigasi lama tetap berfungsi
          sampai isinya diserap ke Beranda/Jelajah pada fase berikutnya. */}
      <Tab.Screen name="AnimePage" component={AnimePage} options={hidden} />
      <Tab.Screen name="FilmPage" component={FilmPage} options={hidden} />
      <Tab.Screen name="KomikPage" component={KomikPage} options={hidden} />
      <Tab.Screen name="MessagesPage" component={MessagesPage} options={hidden} />
    </Tab.Navigator>
  );
}

export default memo(BottomTabs);
