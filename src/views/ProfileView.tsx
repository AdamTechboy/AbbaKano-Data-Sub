import React, { useState, useMemo } from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Rounded, Spacing, Typography } from '@/constants/theme';
import { useApp, useTheme } from '@/context/AppContext';
import { ThemeSwitchModal } from '@/components/common/ThemeSwitchModal';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SignOutModal } from '@/components/common/SignOutModal';
import { LegalDocumentModal } from '@/components/modals/LegalDocumentModal';
import {
  authenticateBiometric,
  isAppLockEnabled,
  setAppLockEnabled,
  isBiometricsEnabled,
  setBiometricsEnabled,
  checkUserHasPin,
} from '@/services/biometricService';
import { useAuth } from '@/context/AuthContext';
import { checkForAppUpdates, openAppStore, CURRENT_APP_VERSION, CURRENT_VERSION_CODE } from '@/services/appUpdateService';

interface ProfileViewProps {
  onNavigateToReferEarn?: () => void;
  onNavigateToFundWallet?: () => void;
  onNavigateToSupport?: () => void;
  onNavigateToPinSetup?: (hasExistingPin: boolean) => void;
  onSignOut?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onNavigateToReferEarn,
  onNavigateToFundWallet,
  onNavigateToSupport,
  onNavigateToPinSetup,
  onSignOut,
}) => {
  const { user, mainBalance, themePreference, effectiveTheme } = useApp();
  const { deleteAccount } = useAuth();
  const T = useTheme();
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState(false);
  const [legalTab, setLegalTab] = useState<'privacy' | 'terms'>('privacy');
  const [biometrics, setBiometrics] = useState(true);
  const [appLock, setAppLock] = useState(true);
  const [hasPin, setHasPin] = useState(true);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePin, setDeletePin] = useState('');

  React.useEffect(() => {
    let mounted = true;
    void (async () => {
      const lockEnabled = await isAppLockEnabled();
      const bioEnabled = await isBiometricsEnabled();
      const pinExists = await checkUserHasPin();
      if (mounted) {
        setAppLock(lockEnabled);
        setBiometrics(bioEnabled);
        setHasPin(pinExists);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const menuItems = useMemo(() => [
    { id: 'refer', icon: 'card-giftcard', title: 'Refer & Earn', subtitle: "Earn ₦100 for each friend's first data top-up", badge: '₦100 BONUS', section: 'Referral & Rewards' },
    {
      id: 'change_pin',
      icon: 'pin',
      title: hasPin ? 'Change Transaction PIN' : 'Set Transaction PIN',
      subtitle: hasPin ? '4-digit wallet security PIN' : 'Create 4-digit security PIN to authorize transactions',
      section: 'Security & Preferences',
      badge: hasPin ? undefined : 'ACTION REQUIRED',
    },
    { id: 'biometrics', icon: 'fingerprint', title: 'Biometrics Login', subtitle: 'Face ID / Fingerprint unlock', section: 'Security & Preferences', hasToggle: true },
    { id: 'app_lock', icon: 'lock', title: 'App Lock PIN', subtitle: 'Screen lock security timeout', section: 'Security & Preferences', hasToggle: true },
    {
      id: 'theme_appearance',
      icon: themePreference === 'system' ? 'brightness-auto' : effectiveTheme === 'dark' ? 'dark-mode' : 'light-mode',
      title: 'Theme & Appearance',
      subtitle: themePreference === 'system'
        ? `Auto (System detects ${effectiveTheme === 'dark' ? 'Dark' : 'Light'})`
        : themePreference === 'dark' ? 'Obsidian Dark Mode active' : 'High-Contrast Light Mode active',
      badge: themePreference === 'system' ? 'AUTO' : effectiveTheme.toUpperCase(),
      section: 'Security & Preferences',
      hasToggle: false,
    },
    { id: 'support', icon: 'support-agent', title: 'Contact Support', subtitle: '24/7 WhatsApp & in-app chat', section: 'Help & Support' },
    { id: 'app_update', icon: 'system-update', title: 'Check for Updates', subtitle: `Current Version ${CURRENT_APP_VERSION} (Build ${CURRENT_VERSION_CODE})`, badge: `v${CURRENT_APP_VERSION}`, section: 'Help & Support' },
    { id: 'privacy', icon: 'privacy-tip', title: 'Privacy Policy', subtitle: 'How your personal information is handled', section: 'Help & Support' },
    { id: 'terms', icon: 'description', title: 'Terms and Conditions', subtitle: 'The terms for using AbbaKano', section: 'Help & Support' },
    { id: 'delete_account', icon: 'delete-outline', title: 'Delete Account', subtitle: 'Permanently delete your AbbaKano account', section: 'Account Actions', danger: true },
    { id: 'logout', icon: 'logout', title: 'Sign Out', subtitle: 'Exit your wallet session safely', section: 'Account Actions', danger: true },
  ], [themePreference, effectiveTheme]);

  const getToggleState = (id: string) => {
    if (id === 'biometrics') return biometrics;
    if (id === 'app_lock') return appLock;
    return false;
  };

  const handleToggle = async (id: string) => {
    if (id === 'biometrics') {
      const nextVal = !biometrics;
      if (nextVal) {
        try {
          await authenticateBiometric('Enable biometric security');
          setBiometrics(true);
          await setBiometricsEnabled(true);
        } catch {
          // The system biometric prompt already explains why the action was not completed.
        }
      } else {
        setBiometrics(false);
        await setBiometricsEnabled(false);
      }
    } else if (id === 'app_lock') {
      const nextVal = !appLock;
      setAppLock(nextVal);
      await setAppLockEnabled(nextVal);
    }
  };

  const handleMenuPress = (id: string) => {
    if (id === 'theme_appearance') setShowThemeModal(true);
    else if (id === 'refer') onNavigateToReferEarn?.();
    else if (id === 'change_pin') onNavigateToPinSetup?.(hasPin);
    else if (id === 'support') {
      if (onNavigateToSupport) onNavigateToSupport();
    }
    else if (id === 'app_update') {
      void (async () => {
        const info = await checkForAppUpdates();
        if (info.updateAvailable) {
          Alert.alert(
            'Update Available!',
            `Version ${info.latestVersion} is now available on Google Play with new fixes and enhancements. Would you like to update now?`,
            [
              { text: 'Later', style: 'cancel' },
              { text: 'Update on Google Play', onPress: () => void openAppStore() },
            ]
          );
        } else {
          Alert.alert(
            'Up to Date!',
            `You are using the latest version of AbbaKano DataSub (v${CURRENT_APP_VERSION}, Build ${CURRENT_VERSION_CODE}).`
          );
        }
      })();
    }
    else if (id === 'privacy') {
      setLegalTab('privacy');
      setShowLegalModal(true);
    }
    else if (id === 'terms') {
      setLegalTab('terms');
      setShowLegalModal(true);
    }
    else if (id === 'delete_account') {
      // Account deletion requires the transaction PIN (verified server-side).
      setDeletePin('');
      setShowDeleteModal(true);
    }
    else if (id === 'logout') {
      setShowSignOutModal(true);
    }
  };

  const sections = useMemo(() => {
    const map: { [key: string]: typeof menuItems } = {};
    menuItems.forEach((item) => {
      if (!map[item.section]) map[item.section] = [];
      map[item.section].push(item);
    });
    return Object.entries(map);
  }, [menuItems]);

  const formattedPhone = useMemo(() => {
    if (!user.phone) return null;
    const digits = user.phone.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) {
      return `+234 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    }
    if (digits.length === 13 && digits.startsWith('234')) {
      return `+234 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
    }
    return user.phone;
  }, [user.phone]);

  return (
    <>
      <ScreenHeader
        title="Profile"
        subtitle="Account & Security Settings"
      />
      <ScrollView
        style={[styles.container, { backgroundColor: T.canvas }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* === PROFILE HERO CARD === */}
        <View style={[styles.profileCard, { backgroundColor: T.surfaceLow, borderColor: T.border }]}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatarWrapper}>
              <View style={[styles.avatarCircle, { backgroundColor: T.primaryContainer }]}>
                <Text style={styles.avatarInitials}>
                  {(user.name || user.fullName || 'User').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                </Text>
              </View>
              </View>

            <View style={styles.profileInfo}>
              <View style={styles.nameRow}>
                <Text style={[styles.profileName, { color: T.onSurface }]} numberOfLines={1} ellipsizeMode="tail">
                  {user.name || user.fullName || 'User'}
                </Text>
              </View>
              <View style={styles.contactDetails}>
                {formattedPhone ? (
                  <View style={styles.contactItem}>
                    <MaterialIcons name="phone" size={13} color={T.primary} />
                    <Text style={[styles.profileContact, { color: T.onSurfaceVariant }]} numberOfLines={1}>
                      {formattedPhone}
                    </Text>
                  </View>
                ) : null}
                {user.email ? (
                  <View style={styles.contactItem}>
                    <MaterialIcons name="email" size={13} color={T.onSurfaceMuted} />
                    <Text style={[styles.profileContact, { color: T.onSurfaceVariant }]} numberOfLines={1} ellipsizeMode="tail">
                      {user.email}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* Balance Row */}
          <View style={[styles.profileBalanceRow, { backgroundColor: T.surface }]}>
            <View style={styles.profileBalance}>
              <View style={styles.profileBalanceIconBox}>
                <MaterialIcons name="account-balance-wallet" size={18} color={T.tertiary} />
              </View>
              <View>
                <Text style={[styles.profileBalanceLabel, { color: T.onSurfaceMuted }]} numberOfLines={1}>
                  Master Wallet Balance
                </Text>
                <Text style={[styles.profileBalanceAmount, { color: T.onSurface }]} numberOfLines={1}>
                  ₦{mainBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            </View>
            <Pressable style={[styles.fundAccountBtn, { backgroundColor: T.primaryContainer }]} onPress={onNavigateToFundWallet}>
              <MaterialIcons name="add-circle" size={16} color="#FFFFFF" />
              <Text style={styles.fundAccountBtnText}>+ Fund Account</Text>
            </Pressable>
          </View>
        </View>

        {/* === PROFILE MENU SECTIONS === */}
        {sections.map(([section, items]) => (
          <View key={section} style={styles.menuSection}>
            <Text style={[styles.menuSectionTitle, { color: T.onSurfaceMuted }]}>{section}</Text>
            <View style={[styles.menuCard, { backgroundColor: T.surface, borderColor: T.border }]}>
              {items.map((item, idx) => (
                <Pressable
                  key={item.id}
                  disabled={item.id === 'delete_account' && deletingAccount}
                  style={({ pressed }) => [
                    styles.menuItem,
                    idx < items.length - 1 && [styles.menuItemBorder, { borderBottomColor: T.border }],
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => {
                    if (item.hasToggle) handleToggle(item.id);
                    else handleMenuPress(item.id);
                  }}
                >
                  <View style={[styles.menuIconBox, item.danger && styles.menuIconDanger]}>
                    <MaterialIcons name={item.icon as any} size={20} color={item.danger ? T.error : T.primary} />
                  </View>
                  <View style={styles.menuItemInfo}>
                    <View style={styles.menuItemTitleRow}>
                      <Text
                        style={[styles.menuItemTitle, { color: item.danger ? T.error : T.onSurface }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {item.id === 'delete_account' && deletingAccount ? 'Deleting...' : item.title}
                      </Text>
                      {item.badge && (
                        <View style={styles.menuBadge}>
                          <Text style={[styles.menuBadgeText, { color: T.secondary }]} numberOfLines={1}>{item.badge}</Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[styles.menuItemSubtitle, { color: T.onSurfaceVariant }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {item.subtitle}
                    </Text>
                  </View>
                  {item.hasToggle ? (
                    <View style={[styles.toggle, { backgroundColor: getToggleState(item.id) ? T.primary : T.surfaceHigh }]}>
                      <View style={[styles.toggleThumb, {
                        backgroundColor: getToggleState(item.id) ? '#FFFFFF' : T.onSurfaceMuted,
                        alignSelf: getToggleState(item.id) ? 'flex-end' : 'flex-start',
                      }]} />
                    </View>
                  ) : !item.danger ? (
                    <MaterialIcons name="chevron-right" size={20} color={T.onSurfaceMuted} />
                  ) : null}
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        <View style={{ height: 100 }} />
      </ScrollView>

      <ThemeSwitchModal visible={showThemeModal} onClose={() => setShowThemeModal(false)} />
      <SignOutModal
        visible={showSignOutModal}
        onClose={() => setShowSignOutModal(false)}
        onConfirmSignOut={() => onSignOut?.()}
      />
      <LegalDocumentModal
        visible={showLegalModal}
        onClose={() => setShowLegalModal(false)}
        initialTab={legalTab}
      />
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={deleteStyles.backdrop}>
          <View style={deleteStyles.sheet}>
            <MaterialIcons name="warning" size={32} color="#dc2626" />
            <Text style={[deleteStyles.title, { color: T.text }]}>Delete your account?</Text>
            <Text style={[deleteStyles.body, { color: T.textSecondary }]}>
              This permanently closes your AbbaKano account and signs you out. Financial records may be
              retained for legal or accounting purposes. This action cannot be undone.
            </Text>
            <TextInput
              style={[deleteStyles.pinInput, { borderColor: T.border, color: T.text }]}
              placeholder="Transaction PIN"
              placeholderTextColor={T.textSecondary}
              secureTextEntry
              keyboardType="number-pad"
              maxLength={6}
              value={deletePin}
              onChangeText={(v) => setDeletePin(v.replace(/[^0-9]/g, ''))}
            />
            <View style={deleteStyles.actions}>
              <Pressable
                style={[deleteStyles.button, deleteStyles.cancelButton]}
                onPress={() => setShowDeleteModal(false)}
                disabled={deletingAccount}
              >
                <Text style={[deleteStyles.buttonText, { color: T.text }]}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[deleteStyles.button, deleteStyles.deleteButton]}
                disabled={deletingAccount || deletePin.length < 4}
                onPress={() => {
                  void (async () => {
                    setDeletingAccount(true);
                    try {
                      await deleteAccount(deletePin);
                    } catch (error) {
                      Alert.alert(
                        'Account deletion failed',
                        error instanceof Error ? error.message : 'Please try again or contact support.',
                      );
                      setDeletingAccount(false);
                      return;
                    }
                    setShowDeleteModal(false);
                    setDeletingAccount(false);
                  })();
                }}
              >
                <Text style={[deleteStyles.buttonText, { color: '#fff' }]}>
                  {deletingAccount ? 'Deleting…' : 'Delete Account'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const deleteStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  sheet: { width: '100%', maxWidth: 420, borderRadius: Rounded.lg, backgroundColor: '#fff', padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 13, lineHeight: 19 },
  pinInput: { borderWidth: 1, borderRadius: Rounded.md, paddingVertical: 12, paddingHorizontal: 14, fontSize: 16, letterSpacing: 6 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  button: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: Rounded.md },
  cancelButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#cbd5e1' },
  deleteButton: { backgroundColor: '#dc2626' },
  buttonText: { fontSize: 14, fontWeight: '700' },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },

  profileCard: { borderRadius: Rounded.xl, padding: Spacing.four, borderWidth: 1, gap: Spacing.four },
  profileTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  avatarWrapper: { position: 'relative' },
  avatarCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', fontFamily: Typography.family },
  onlineRing: { position: 'absolute', bottom: 2, right: 2, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  profileInfo: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  profileName: { fontSize: 18, fontWeight: '700', fontFamily: Typography.family },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(238,152,0,0.12)', borderRadius: Rounded.full, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  tierBadgeText: { fontSize: 11, fontWeight: '700', fontFamily: Typography.family },
  profileContact: { fontSize: 12, fontFamily: Typography.family, lineHeight: 16, flexShrink: 1 },
  contactDetails: { marginTop: 4, gap: 4 },
  contactItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },

  profileBalanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: Rounded.xl, padding: Spacing.three },
  profileBalance: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  profileBalanceIconBox: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,208,132,0.12)', alignItems: 'center', justifyContent: 'center' },
  profileBalanceLabel: { fontSize: 11, fontFamily: Typography.family },
  profileBalanceAmount: { fontSize: 16, fontWeight: '800', fontFamily: Typography.family },
  fundAccountBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Rounded.xl, paddingHorizontal: 14, paddingVertical: 8 },
  fundAccountBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', fontFamily: Typography.family },

  menuSection: { gap: Spacing.two },
  menuSectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, fontFamily: Typography.family, paddingHorizontal: 4 },
  menuCard: { borderRadius: Rounded.xl, borderWidth: 1, overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.four },
  menuItemBorder: { borderBottomWidth: 1 },
  menuIconBox: { width: 40, height: 40, borderRadius: Rounded.xl, backgroundColor: 'rgba(37,99,235,0.12)', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  menuIconDanger: { backgroundColor: 'rgba(239,68,68,0.10)' },
  menuItemInfo: { flex: 1, gap: 2 },
  menuItemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuItemTitle: { fontSize: 14, fontWeight: '700', fontFamily: Typography.family },
  menuBadge: { backgroundColor: 'rgba(238,152,0,0.15)', borderRadius: Rounded.full, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: 'rgba(238,152,0,0.3)', flexShrink: 0, maxWidth: 110, overflow: 'hidden' },
  menuBadgeText: { fontSize: 10, fontWeight: '800', fontFamily: Typography.family },
  menuItemSubtitle: { fontSize: 12, fontFamily: Typography.family, lineHeight: 16 },

  toggle: { width: 44, height: 26, borderRadius: 13, flexShrink: 0, padding: 2, justifyContent: 'center' },
  toggleThumb: { width: 22, height: 22, borderRadius: 11 },
});
