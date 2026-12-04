import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { PaletteType, Rounded, Spacing } from '@/constants/theme';
import { FormInput } from '@/components/common/FormInput';
import { Button } from '@/components/common/Button';
import { useCheckout } from '@/context/CheckoutContext';
import { useApp } from '@/context/AppContext';
import { api, ApiError, isApiConfigured } from '@/lib/api';
import { SCREEN_ASSETS } from '@/../assets/screenAssets';

const CABLE_PROVIDERS = [
  {
    id: 'dstv', code: 'DSTV', name: 'DStv', brandColor: '#0083ca', logo: SCREEN_ASSETS.dstvLogo,
    packages: [
      { id: 'DSTV-PADI', name: 'DStv Padi', price: 4400 },
      { id: 'DSTV-YANGA', name: 'DStv Yanga', price: 3600 },
      { id: 'DSTV-CONFAM', name: 'DStv Confam', price: 6000 },
      { id: 'DSTV-COMPACT', name: 'DStv Compact', price: 10500 },
    ],
  },
  {
    id: 'gotv', code: 'GOTV', name: 'GOtv', brandColor: '#009639', logo: SCREEN_ASSETS.gotvLogo,
    packages: [
      { id: 'GOTV-SMALLIE', name: 'GOtv Smallie', price: 1300 },
      { id: 'GOTV-JINJA', name: 'GOtv Jinja', price: 3900 },
      { id: 'GOTV-MAX', name: 'GOtv Max', price: 6000 },
    ],
  },
  {
    id: 'startimes', code: 'STARTIMES', name: 'StarTimes', brandColor: '#0e4b89', logo: SCREEN_ASSETS.startimesLogo,
    packages: [
      { id: 'STARTIMES-NOVA', name: 'Startimes Nova', price: 1300 },
      { id: 'STARTIMES-BASIC', name: 'Startimes Basic', price: 2250 },
      { id: 'STARTIMES-SMART', name: 'Startimes Smart', price: 5500 },
    ],
  },
] as const;
type CableProvider = (typeof CABLE_PROVIDERS)[number];
type CablePackage = { id: string; name: string; price: number; planToken: string };

export const CableTvBillerCard: React.FC = () => {
  const { theme: Palette } = useApp();
  const styles = useMemo(() => getStyles(Palette), [Palette]);
  const [selectedProvider, setSelectedProvider] = useState<CableProvider>(CABLE_PROVIDERS[0]);
  const [smartcardNumber, setSmartcardNumber] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [packages, setPackages] = useState<CablePackage[]>(
    (CABLE_PROVIDERS[0]?.packages || []).map((pkg) => ({
      id: pkg.id,
      name: pkg.name,
      price: pkg.price,
      planToken: pkg.id,
    }))
  );
  const [verifiedCustomer, setVerifiedCustomer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { startCheckout, paymentSuccessCount } = useCheckout();

  const clearInputs = () => {
    setSmartcardNumber('');
    setVerifiedCustomer(null);
  };

  const prevCountRef = React.useRef(paymentSuccessCount);
  React.useEffect(() => {
    if (paymentSuccessCount > prevCountRef.current) {
      prevCountRef.current = paymentSuccessCount;
      clearInputs();
    }
  }, [paymentSuccessCount]);

  React.useEffect(() => {
    const rawCard = smartcardNumber.replace(/\D/g, '');
    if (rawCard.length !== 10) {
      setVerifiedCustomer(null);
      setPackages([]);
      setSelectedPackageId('');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    void (async () => {
      try {
        const data: { available: boolean; customerName?: string | null; message?: string } = isApiConfigured()
          ? await api.postData<{
              available: boolean;
              customerName?: string | null;
              message?: string;
            }>('/api/v1/services/verify-customer', {
              service: 'cable_tv',
              provider: selectedProvider.code,
              smartcardNumber: rawCard,
            }).catch((err: unknown) => (err instanceof ApiError ? { available: false, message: err.message } : { available: false, message: 'Network error verifying smartcard.' }))
          : { available: false, message: 'API is not configured for this build.' };

        if (cancelled) return;

        if (data?.customerName) {
          setVerifiedCustomer(data.customerName);
          // Packages come from the static catalogue; the backend computes the
          // final price at purchase time.
          const nextPackages = (selectedProvider.packages || []).map((pkg: { id: string; name: string; price: number }) => ({
            id: pkg.id,
            name: pkg.name,
            price: pkg.price,
            planToken: pkg.id,
          }));
          setPackages(nextPackages);
          setSelectedPackageId(nextPackages[0]?.id || '');
          setErrorMessage(null);
        } else {
          setVerifiedCustomer(null);
          setPackages([]);
          setSelectedPackageId('');
          setErrorMessage(data?.message || 'Could not verify this cable customer.');
        }
      } catch (err: any) {
        if (!cancelled) {
          setVerifiedCustomer(null);
          setPackages([]);
          setSelectedPackageId('');
          setErrorMessage(err?.message || 'Error verifying cable account.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [selectedProvider.code, smartcardNumber]);

  const activePackage = packages.find((p) => p.id === selectedPackageId) || packages[0];

  const handleSubscribe = () => {
    if (!activePackage || smartcardNumber.length < 10) return;

    startCheckout({
      type: 'CABLE_TV',
      title: `${selectedProvider.code} ${activePackage.name}`,
      serviceName: `${selectedProvider.name}`,
      recipient: smartcardNumber,
      planName: activePackage.name,
      amount: activePackage.price,
      fee: 100,
      billerName: selectedProvider.name,
      onSuccess: clearInputs,
    });
  };

  return (
    <View style={styles.container}>
      {/* Provider Selector Chips */}
      <Text style={styles.sectionTitle}>SELECT CABLE TV PROVIDER</Text>
      <View style={styles.providerRow}>
                {CABLE_PROVIDERS.map((prov) => {
          const isSelected = prov.id === selectedProvider.id;
          return (
            <Pressable
              key={prov.id}
              style={[
                styles.provChip,
                isSelected && {
                  borderColor: prov.brandColor || Palette.primary,
                  backgroundColor: 'rgba(37, 99, 235, 0.08)',
                },
              ]}
              onPress={() => {
                setSelectedProvider(prov);
                setPackages([]);
                setSelectedPackageId('');
                setVerifiedCustomer(null);
              }}
            >
              <View
                style={[
                  styles.provLogoCircle,
                  isSelected && {
                    borderColor: prov.brandColor || Palette.primary,
                    borderWidth: 2,
                  },
                ]}
              >
                <Image
                  source={prov.logo}
                  style={styles.provLogo}
                  resizeMode="contain"
                />
              </View>
              <Text
                style={[
                  styles.provText,
                  isSelected && {
                    color: prov.brandColor || Palette.primary,
                    fontWeight: '800',
                  },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {prov.code === 'STARTIMES' ? 'StarTimes' : prov.code}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* SmartCard / IUC Input */}
      <FormInput
        label="SmartCard / IUC Number"
        placeholder="Enter SmartCard or IUC number"
        value={smartcardNumber}
        onChangeText={setSmartcardNumber}
        keyboardType="numeric"
        maxLength={10}
        leftIcon={<Ionicons name="card-outline" size={18} color={Palette.onSurfaceMuted} />}
      />

      {/* Verified Customer preview */}
      {verifiedCustomer && (
        <View style={styles.verifiedBox}>
          <Ionicons name="checkmark-circle" size={18} color={Palette.tertiary} />
          <View>
            <Text style={styles.verifiedLabel}>Customer Verified</Text>
            <Text style={styles.verifiedName}>{verifiedCustomer}</Text>
          </View>
        </View>
      )}
      {errorMessage && <Text style={styles.verifiedName}>{errorMessage}</Text>}

      {/* Bouquets Package Selector */}
      <Text style={styles.sectionTitle}>SELECT PACKAGE / BOUQUET</Text>
      <View style={styles.packageList}>
        {packages.map((pkg) => {
          const isSelected = pkg.id === activePackage?.id;
          return (
            <Pressable
              key={pkg.id}
              style={[styles.pkgCard, isSelected && styles.pkgCardSelected]}
              onPress={() => setSelectedPackageId(pkg.id)}
            >
              <Text style={[styles.pkgName, isSelected && styles.pkgNameSelected]} numberOfLines={1} ellipsizeMode="tail">
                {pkg.name}
              </Text>
              <Text style={[styles.pkgPrice, isSelected && styles.pkgPriceSelected]} numberOfLines={1}>
                ₦{pkg.price.toLocaleString()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Button
        title={
          loading ? 'Verifying customer...' : activePackage
            ? `Pay ₦${activePackage.price.toLocaleString()} Subscription`
            : 'Select Bouquet'
        }
        onPress={handleSubscribe}
        disabled={smartcardNumber.length < 10 || !activePackage}
        variant="primary"
        style={{ marginTop: Spacing.four }}
      />
    </View>
  );
};

const getStyles = (Palette: PaletteType) => StyleSheet.create({
  container: {
    marginBottom: Spacing.four,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Palette.onSurfaceMuted,
    letterSpacing: 0.8,
    marginBottom: Spacing.two,
  },
  providerRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  provChip: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: Rounded.lg,
    backgroundColor: Palette.surface,
    borderWidth: 1.5,
    borderColor: Palette.border,
    minHeight: 84,
  },
  provChipSelected: {
    borderColor: Palette.primary,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  provLogoCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  provLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  provText: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.onSurfaceVariant,
    textAlign: 'center',
  },
  provTextSelected: {
    color: Palette.primary,
    fontWeight: '800',
  },
  verifiedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: 'rgba(0, 208, 132, 0.1)',
    borderRadius: Rounded.md,
    padding: Spacing.three,
    marginBottom: Spacing.four,
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.25)',
  },
  verifiedLabel: {
    fontSize: 10,
    color: Palette.onSurfaceMuted,
    textTransform: 'uppercase',
    fontWeight: '700',
  },
  verifiedName: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.tertiary,
    marginTop: 2,
  },
  packageList: {
    gap: Spacing.two,
  },
  pkgCard: {
    backgroundColor: Palette.surface,
    borderRadius: Rounded.lg,
    padding: Spacing.three,
    borderWidth: 1.5,
    borderColor: Palette.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pkgCardSelected: {
    borderColor: Palette.primary,
    backgroundColor: 'rgba(77, 142, 255, 0.12)',
  },
  pkgName: {
    fontSize: 14,
    fontWeight: '600',
    color: Palette.onSurface,
    flex: 1,
    marginRight: Spacing.two,
  },
  pkgNameSelected: {
    color: Palette.primary,
    fontWeight: '700',
  },
  pkgPrice: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.onSurface,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  pkgPriceSelected: {
    color: Palette.primary,
    fontWeight: '800',
  },
});
