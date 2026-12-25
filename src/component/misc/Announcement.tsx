import { useEffect, useMemo, useState } from 'react';
import { InteractionManager, useWindowDimensions, View } from 'react-native';
import Markdown from 'react-native-marked';
import { useLanguage } from '../../misc/LanguageContext';
import { DatabaseManager } from '../../utils/DatabaseManager';
import { Button, Sheet, useTheme } from '../../ui';

const hashCode = (str: string) => {
  let hash = 0;
  for (let i = 0, len = str.length; i < len; i++) {
    let chr = str.charCodeAt(i);
    hash = (hash << 5) - hash + chr;
    hash |= 0;
  }
  return hash.toString();
};

function AnnouncementModal({
  announcementText,
  onClose,
  onDontShowAgain,
}: {
  announcementText: string;
  onClose: () => void;
  onDontShowAgain: () => void;
}) {
  const dimensions = useWindowDimensions();
  const { t } = useLanguage();
  const { colors, spacing } = useTheme();

  const markdownTheme = useMemo<any>(() => {
    return {
      colors: {
        text: colors.textPrimary,
        background: 'transparent',
        code: colors.danger,
        link: colors.accent,
        border: colors.hairline,
      },
    };
  }, [colors]);

  return (
    <Sheet visible onClose={onClose} title={t('utils.announcementHeader')}>
      <View style={{ maxHeight: dimensions.height * 0.55 }}>
        <Markdown
          theme={markdownTheme}
          flatListProps={{
            style: { paddingBottom: spacing.md },
            showsVerticalScrollIndicator: false,
          }}
          value={announcementText}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
        <Button
          title={t('utils.dontShowAgain')}
          variant="ghost"
          onPress={onDontShowAgain}
          style={{ flex: 1 }}
        />
        <Button title={t('utils.understood')} onPress={onClose} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

export default function Announcement() {
  const [modalVisible, setModalVisible] = useState(false);
  const [announcementText, setAnnouncementText] = useState('');
  const [currentHash, setCurrentHash] = useState('');

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      fetch('https://raw.githubusercontent.com/Naotica2/naoflix/refs/heads/main/Announcement.md')
        .then(async data => {
          if (!data.ok || cancelled) return;
          const text = await data.text();
          if (text.trim() === '' || cancelled) return;

          const newHash = hashCode(text);
          const savedHash = await DatabaseManager.get('last_announcement_hash');

          if (!cancelled && savedHash !== newHash) {
            setAnnouncementText(text);
            setCurrentHash(newHash);
            setModalVisible(true);
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, []);

  const handleDontShowAgain = async () => {
    if (currentHash) {
      await DatabaseManager.set('last_announcement_hash', currentHash);
    }
    setModalVisible(false);
  };

  if (!modalVisible) return null;

  return (
    <AnnouncementModal
      announcementText={announcementText}
      onClose={() => setModalVisible(false)}
      onDontShowAgain={handleDontShowAgain}
    />
  );
}
