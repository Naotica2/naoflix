import { LegendList } from '@legendapp/list';
import { memo } from 'react';
import { ImageBackground, Linking, View } from 'react-native';

import appPackage from '../../../../package.json';
import { DonasiSaweria } from '../../Loading Screen/Connect';
import DarkOverlay from '../../misc/DarkOverlay';
import { useLanguage } from '../../../misc/LanguageContext';
import { AppText, ListRow, SectionHeader, Surface, useTheme } from '../../../ui';

const tokyo = require('../../../assets/tokyo.jpg');

const allDependencies = Object.entries({
  ...appPackage.dependencies,
  ...appPackage.devDependencies,
}).sort(([a], [b]) => a.localeCompare(b));

function About() {
  const { colors, spacing } = useTheme();
  const { t } = useLanguage();

  const renderHeader = () => (
    <View>
      <View style={{ alignItems: 'center', paddingVertical: 32 }}>
        <View
          style={{
            width: 80,
            height: 80,
            borderRadius: 20,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <AppText
            style={{ fontSize: 28, lineHeight: 34, fontWeight: '700', color: colors.accentText }}>
            NF
          </AppText>
        </View>
        <AppText variant="title1" style={{ marginTop: spacing.lg }}>
          NaoFlix
        </AppText>
        <AppText variant="body" color="accentText" style={{ marginTop: 2 }}>
          {appPackage.version} • Build JS_{appPackage.OTAJSVersion}
        </AppText>
        <AppText variant="meta" color="secondary" style={{ marginTop: 2 }}>
          {t('utils.aboutDevBy')}
        </AppText>
      </View>

      <Surface radius="lg" style={{ marginHorizontal: spacing.lg, padding: spacing.lg }}>
        <AppText variant="body" color="secondary" style={{ textAlign: 'center' }}>
          {t('utils.aboutSummary')}
        </AppText>
      </Surface>

      <SectionHeader title={t('utils.aboutDisclaimerTitle')} style={{ marginTop: spacing.xxl }} />
      <Surface radius="lg" style={{ marginHorizontal: spacing.lg, padding: spacing.lg }}>
        {[
          ['utils.aboutNoHostingTitle', 'utils.aboutNoHostingDesc'],
          ['utils.aboutUserRespTitle', 'utils.aboutUserRespDesc'],
          ['utils.aboutCopyrightTitle', 'utils.aboutCopyrightDesc'],
          ['utils.aboutOfficialTitle', 'utils.aboutOfficialDesc'],
        ].map(([titleKey, descKey], idx, arr) => (
          <AppText
            key={titleKey}
            variant="meta"
            color="secondary"
            style={{ lineHeight: 19, marginBottom: idx === arr.length - 1 ? 0 : 10 }}>
            •{' '}
            <AppText variant="meta" style={{ fontWeight: '700' }}>
              {t(titleKey as any)}:
            </AppText>{' '}
            {t(descKey as any)}
          </AppText>
        ))}
      </Surface>

      <SectionHeader title={t('utils.aboutLicenseTitle')} style={{ marginTop: spacing.xxl }} />
      <Surface radius="lg" style={{ marginHorizontal: spacing.lg, overflow: 'hidden' }}>
        <ListRow
          icon="file-certificate-outline"
          title="GPL-3.0 License"
          description={t('utils.aboutGplDesc')}
          onPress={() => Linking.openURL('https://www.gnu.org/licenses/gpl-3.0.html')}
          showChevron
          style={{ borderBottomWidth: 0 }}
        />
      </Surface>

      <SectionHeader title={t('settings.donateTitle')} style={{ marginTop: spacing.xxl }} />
      <Surface
        radius="lg"
        style={{ marginHorizontal: spacing.lg, padding: spacing.lg, alignItems: 'center' }}>
        <AppText
          variant="body"
          color="secondary"
          style={{ marginBottom: spacing.md, textAlign: 'center' }}>
          {t('account.donateDesc')}
        </AppText>
        <DonasiSaweria />
      </Surface>

      <SectionHeader title={t('utils.aboutCreditsTitle')} style={{ marginTop: spacing.xxl }} />
      <Surface radius="lg" style={{ marginHorizontal: spacing.lg, overflow: 'hidden' }}>
        <ListRow
          icon="image-outline"
          title={t('utils.aboutBgImageTitle')}
          description={t('utils.aboutBgImageDesc')}
          onPress={() =>
            Linking.openURL(
              'https://www.rawpixel.com/image/13191506/tokyo-architecture-cityscape-building-generated-image-rawpixel',
            )
          }
          showChevron
        />
        <ListRow
          icon="format-quote-close"
          title={t('utils.aboutQuotesTitle')}
          description={t('utils.aboutQuotesDesc')}
          onPress={() => Linking.openURL('https://github.com/lakuapik/quotes-indonesia')}
          showChevron
          style={{ borderBottomWidth: 0 }}
        />
      </Surface>

      <SectionHeader title={t('utils.aboutLibrariesTitle')} style={{ marginTop: spacing.xxl }} />
      <AppText
        variant="meta"
        color="secondary"
        style={{ marginHorizontal: spacing.lg, marginBottom: 8 }}>
        {t('utils.aboutLibrariesThanks')}
      </AppText>
    </View>
  );

  const renderFooter = () => (
    <View style={{ padding: 24, alignItems: 'center' }}>
      <AppText variant="caption" color="muted">
        {t('utils.aboutMadeWith')}
      </AppText>
    </View>
  );

  return (
    <ImageBackground source={tokyo} resizeMode="cover" style={{ flex: 1 }}>
      <DarkOverlay transparent={0.85} />
      <LegendList
        data={allDependencies}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        renderItem={({ item }) => {
          const [key, value] = item;
          return (
            <LibraryItem name={key} version={typeof value === 'string' ? value : String(value)} />
          );
        }}
      />
    </ImageBackground>
  );
}

const LibraryItem = memo(({ name, version }: { name: string; version: string }) => {
  const { spacing } = useTheme();
  return (
    <Surface
      radius="sm"
      style={{ marginHorizontal: spacing.lg, marginBottom: 2, overflow: 'hidden' }}>
      <ListRow
        icon="npm"
        title={name}
        description={version}
        onPress={() => Linking.openURL(`https://www.npmjs.com/package/${name}`)}
        showChevron
        style={{ borderBottomWidth: 0 }}
      />
    </Surface>
  );
});

export default memo(About);
