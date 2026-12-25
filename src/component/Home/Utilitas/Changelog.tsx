import { memo, useMemo } from 'react';
import { ScrollView } from 'react-native';
import Markdown from 'react-native-marked';
import CHANGELOG from '../../../../CHANGELOG.md';
import { useTheme } from '../../../ui';

function Changelog() {
  const { colors } = useTheme();
  const theme = useMemo(
    () => ({
      colors: {
        text: colors.textPrimary,
        background: 'transparent',
        code: colors.danger,
        link: colors.accent,
        border: colors.hairline,
      },
    }),
    [colors],
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Markdown
        theme={theme as any}
        flatListProps={{
          style: { backgroundColor: 'transparent', paddingHorizontal: 16, paddingVertical: 12 },
          showsVerticalScrollIndicator: false,
        }}
        value={CHANGELOG}
      />
    </ScrollView>
  );
}

export default memo(Changelog);
